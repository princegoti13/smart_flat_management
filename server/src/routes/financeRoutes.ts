import { Router } from 'express';
import { z } from 'zod';
import { withOptionalTransaction } from '../config/database.js';
import { assertFlatAccess, assertSocietyAccess, assertWingAccess, authenticate, requireRoles } from '../middleware/auth.js';
import { computeFileHash, secureUpload } from '../middleware/upload.js';
import { validateBody } from '../middleware/validate.js';
import { Budget } from '../models/Budget.js';
import { Expense } from '../models/Expense.js';
import { FinancialAccount } from '../models/FinancialAccount.js';
import { Flat } from '../models/Flat.js';
import { IncomeRecord } from '../models/IncomeRecord.js';
import { LedgerEntry } from '../models/LedgerEntry.js';
import { MaintenanceInvoice } from '../models/MaintenanceInvoice.js';
import { MaintenanceRule } from '../models/MaintenanceRule.js';
import { Payment } from '../models/Payment.js';
import { Society } from '../models/Society.js';
import { recordAuditLog } from '../services/auditService.js';
import { notifyUsers } from '../services/notificationService.js';
import { buildReceiptPdfBuffer } from '../services/pdfService.js';
import { getRazorpayClient, isRazorpayConfigured, verifyRazorpayPaymentSignature, verifyRazorpayWebhookSignature } from '../services/razorpayService.js';
import { emitToRoom } from '../sockets/socketServer.js';
import { EXPENSE_CATEGORIES, ROLES } from '../utils/constants.js';
import { AppError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { parsePagination, sendSuccess } from '../utils/response.js';

export const maintenanceRouter = Router();
export const invoiceRouter = Router();
export const paymentRouter = Router();
export const receiptRouter = Router();
export const financeRouter = Router();
export const incomeRouter = Router();
export const expenseRouter = Router();
export const budgetRouter = Router();
export const approvalRouter = Router();

// Webhook endpoint does NOT use JWT auth (uses Razorpay signature)
paymentRouter.post('/razorpay/webhook', async (req, res, next) => {
  try {
    const signature = (req.headers['x-razorpay-signature'] as string) || '';
    const rawBody = JSON.stringify(req.body);
    if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
      throw new AppError('Invalid Razorpay webhook signature', 400, 'INVALID_WEBHOOK_SIGNATURE');
    }
    const eventId = (req.headers['x-razorpay-event-id'] as string) || req.body?.payload?.payment?.entity?.id;
    if (!eventId) {
      return sendSuccess(res, { ignored: true });
    }

    // Idempotent webhook check
    const alreadyProcessed = await Payment.findOne({ webhookEventId: eventId });
    if (alreadyProcessed) {
      return sendSuccess(res, { duplicateWebhook: true, paymentId: alreadyProcessed._id });
    }

    const rzpPayment = req.body?.payload?.payment?.entity;
    if (req.body?.event === 'payment.captured' && rzpPayment?.order_id) {
      const payment = await Payment.findOne({ razorpayOrderId: rzpPayment.order_id });
      if (payment && payment.status !== 'VERIFIED') {
        if (payment.amountPaise !== rzpPayment.amount) {
          payment.status = 'FAILED';
          payment.rejectionReason = 'Webhook amount mismatch';
          payment.webhookEventId = eventId;
          await payment.save();
          return sendSuccess(res, { mismatch: true });
        }
        payment.status = 'VERIFIED';
        payment.razorpayPaymentId = rzpPayment.id;
        payment.webhookEventId = eventId;
        payment.paidAt = new Date();
        payment.receiptNumber = payment.receiptNumber || `RCPT-${Date.now()}`;
        await payment.save();
        await applyPaymentAllocations(payment._id.toString());
      }
    }

    sendSuccess(res, { received: true });
  } catch (err) {
    next(err);
  }
});

async function applyPaymentAllocations(paymentId: string) {
  await withOptionalTransaction(async (session) => {
    const payment = await Payment.findById(paymentId).session(session);
    if (!payment) return;

    for (const alloc of payment.allocations) {
      const invoice = await MaintenanceInvoice.findById(alloc.invoiceId).session(session);
      if (!invoice) continue;
      invoice.paidAmountPaise += alloc.amountPaise;
      if (invoice.paidAmountPaise >= invoice.totalAmountPaise) {
        invoice.status = 'Paid';
      } else if (invoice.paidAmountPaise > 0) {
        invoice.status = 'Partially Paid';
      }
      await invoice.save({ session });
    }

    // Record received income & ledger entry
    const account = await FinancialAccount.findOne({
      societyId: payment.societyId,
      ...(payment.wingId ? { wingId: payment.wingId } : { accountType: 'SOCIETY_MAIN' }),
    }).session(session);

    if (account) {
      account.currentBalancePaise += payment.amountPaise;
      await account.save({ session });

      await LedgerEntry.create(
        [
          {
            societyId: payment.societyId,
            wingId: payment.wingId,
            accountId: account._id,
            entryType: 'CREDIT',
            postingStage: 'RECEIVED',
            category: payment.purpose,
            amountPaise: payment.amountPaise,
            transactionDate: payment.paidAt || new Date(),
            description: `Verified payment ${payment.receiptNumber || payment._id}`,
            referenceModel: 'Payment',
            referenceId: payment._id,
            isInternalTransfer: false,
            createdBy: payment.userId,
          },
        ],
        { session: session || undefined }
      );
    }

    await IncomeRecord.create(
      [
        {
          societyId: payment.societyId,
          wingId: payment.wingId,
          accountId: account?._id,
          title: `Maintenance Payment ${payment.receiptNumber || ''}`,
          category: 'Maintenance',
          amountPaise: payment.amountPaise,
          receivedDate: payment.paidAt || new Date(),
          paymentMethod: payment.paymentMethod,
          referenceNumber: payment.razorpayPaymentId || payment.offlineReferenceNumber,
          status: 'RECEIVED',
          createdBy: payment.userId,
        },
      ],
      { session: session || undefined }
    );
  });
}

// Protect all other finance routes
maintenanceRouter.use(authenticate);
invoiceRouter.use(authenticate);
paymentRouter.use(authenticate);
receiptRouter.use(authenticate);
financeRouter.use(authenticate);
incomeRouter.use(authenticate);
expenseRouter.use(authenticate);
budgetRouter.use(authenticate);
approvalRouter.use(authenticate);

// --- MAINTENANCE RULES ---
maintenanceRouter.get('/rules', async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = { societyId: req.auth!.societyId, isActive: true };
    if (req.auth!.role !== ROLES.MAIN_PRESIDENT && req.auth!.wingId) {
      filter.$or = [{ wingId: req.auth!.wingId }, { wingId: null }, { wingId: { $exists: false } }];
    }
    const rules = await MaintenanceRule.find(filter).populate('wingId', 'name code').lean();
    sendSuccess(res, rules);
  } catch (err) {
    next(err);
  }
});

maintenanceRouter.post(
  '/rules',
  requireRoles(ROLES.MAIN_PRESIDENT),
  validateBody(
    z.object({
      wingId: z.string().optional(),
      name: z.string().min(2),
      ruleType: z.enum(['FIXED', 'AREA_BASED', 'FLAT_TYPE_BASED', 'WING_SPECIFIC']),
      fixedAmountPaise: z.number().int().min(0).default(0),
      ratePerSqFtPaise: z.number().int().min(0).default(0),
      flatTypeRatesPaise: z.record(z.number().int().min(0)).optional(),
      dueDayOfMonth: z.number().int().min(1).max(28).default(10),
      lateFeePaise: z.number().int().min(0).default(10000),
      discountPercent: z.number().min(0).max(100).default(0),
    })
  ),
  async (req, res, next) => {
    try {
      const rule = await MaintenanceRule.create({
        ...req.body,
        societyId: req.auth!.societyId,
        createdBy: req.auth!.userId,
      });
      sendSuccess(res, rule, 'Maintenance rule created', 201);
    } catch (err) {
      next(err);
    }
  }
);

// --- INVOICES ---
invoiceRouter.get('/', async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>);
    const filter: Record<string, unknown> = { societyId: req.auth!.societyId };
    if (req.auth!.role === ROLES.WING_PRESIDENT && req.auth!.wingId) filter.wingId = req.auth!.wingId;
    if (req.auth!.role === ROLES.FLAT_MEMBER) filter.flatId = req.auth!.flatId;
    if (req.query.wingId && req.auth!.role === ROLES.MAIN_PRESIDENT) filter.wingId = req.query.wingId;
    if (req.query.status) filter.status = req.query.status;
    if (req.query.billingPeriod) filter.billingPeriod = req.query.billingPeriod;

    const [items, total] = await Promise.all([
      MaintenanceInvoice.find(filter)
        .populate('wingId', 'name code')
        .populate('flatId', 'flatNumber floorNumber flatType')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      MaintenanceInvoice.countDocuments(filter),
    ]);
    sendSuccess(res, items, 'Invoices fetched', 200, { page, limit, total, totalPages: Math.ceil(total / limit) });
  } catch (err) {
    next(err);
  }
});

invoiceRouter.post(
  '/generate',
  requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT),
  validateBody(
    z.object({
      billingPeriod: z.string().regex(/^\d{4}-\d{2}$/, 'Use YYYY-MM format'),
      wingId: z.string().optional(),
      ruleId: z.string().optional(),
      invoiceType: z.enum(['MONTHLY', 'SPECIAL']).default('MONTHLY'),
      title: z.string().optional(),
      specialAmountPaise: z.number().int().min(100).optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const targetWingId = req.auth!.role === ROLES.WING_PRESIDENT ? req.auth!.wingId : req.body.wingId;
      if (targetWingId) assertWingAccess(req, targetWingId);

      const society = await Society.findById(req.auth!.societyId).lean();
      const rule = req.body.ruleId
        ? await MaintenanceRule.findById(req.body.ruleId)
        : await MaintenanceRule.findOne({ societyId: req.auth!.societyId, isActive: true });

      const flats = await Flat.find({
        societyId: req.auth!.societyId,
        isActive: true,
        ...(targetWingId ? { wingId: targetWingId } : {}),
      }).lean();

      const dueDay = rule?.dueDayOfMonth || society?.maintenancePolicy?.dueDayOfMonth || 10;
      const [yr, mo] = req.body.billingPeriod.split('-').map(Number);
      const dueDate = new Date(Date.UTC(yr, mo - 1, dueDay, 18, 29, 59));

      const created: unknown[] = [];
      let skippedDuplicates = 0;

      for (const flat of flats) {
        if (req.body.invoiceType === 'MONTHLY') {
          const dup = await MaintenanceInvoice.findOne({
            flatId: flat._id,
            billingPeriod: req.body.billingPeriod,
            invoiceType: 'MONTHLY',
            status: { $ne: 'Cancelled' },
          });
          if (dup) {
            skippedDuplicates++;
            continue;
          }
        }

        let baseAmount = 250000; // default Rs 2,500 if no rule
        if (req.body.invoiceType === 'SPECIAL' && req.body.specialAmountPaise) {
          baseAmount = req.body.specialAmountPaise;
        } else if (flat.monthlyMaintenanceOverridePaise !== undefined && flat.monthlyMaintenanceOverridePaise !== null) {
          baseAmount = flat.monthlyMaintenanceOverridePaise;
        } else if (rule) {
          if (rule.ruleType === 'AREA_BASED') baseAmount = flat.carpetAreaSqFt * rule.ratePerSqFtPaise;
          else if (rule.ruleType === 'FLAT_TYPE_BASED') baseAmount = rule.flatTypeRatesPaise.get(flat.flatType) || rule.fixedAmountPaise || 250000;
          else baseAmount = rule.fixedAmountPaise || 250000;
        }

        const discountPaise = rule?.discountPercent ? Math.round((baseAmount * rule.discountPercent) / 100) : 0;
        const totalAmountPaise = Math.max(0, baseAmount - discountPaise);
        const invNum = `INV-${req.body.billingPeriod.replace('-', '')}-${flat.flatNumber}-${Math.floor(1000 + Math.random() * 9000)}`;

        const inv = await MaintenanceInvoice.create({
          societyId: flat.societyId,
          wingId: flat.wingId,
          flatId: flat._id,
          ruleId: rule?._id,
          invoiceNumber: invNum,
          invoiceType: req.body.invoiceType,
          billingPeriod:
            req.body.invoiceType === 'MONTHLY'
              ? req.body.billingPeriod
              : `${req.body.billingPeriod}-SPEC-${Date.now()}`,
          title: req.body.title || `Monthly Maintenance (${req.body.billingPeriod})`,
          breakdown: [{ label: 'Maintenance Charge', amountPaise: baseAmount }],
          subtotalPaise: baseAmount,
          discountPaise,
          lateFeePaise: 0,
          totalAmountPaise,
          paidAmountPaise: 0,
          dueDate,
          status: 'Unpaid',
          createdBy: req.auth!.userId,
        });
        created.push(inv);
      }

      sendSuccess(res, { createdCount: created.length, skippedDuplicates }, 'Invoice generation complete', 201);
    } catch (err) {
      next(err);
    }
  }
);

// --- PAYMENTS ---
paymentRouter.get('/config', (_req, res) => {
  sendSuccess(res, {
    razorpayEnabled: isRazorpayConfigured(),
    razorpayKeyId: isRazorpayConfigured() ? process.env.RAZORPAY_KEY_ID : null,
    offlineMethods: ['CASH', 'BANK_TRANSFER', 'UPI'],
  });
});

paymentRouter.get('/', async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = { societyId: req.auth!.societyId };
    if (req.auth!.role === ROLES.WING_PRESIDENT && req.auth!.wingId) filter.wingId = req.auth!.wingId;
    if (req.auth!.role === ROLES.FLAT_MEMBER) filter.flatId = req.auth!.flatId;
    const items = await Payment.find(filter)
      .populate('userId', 'fullName email')
      .populate('flatId', 'flatNumber')
      .populate('wingId', 'name code')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    sendSuccess(res, items);
  } catch (err) {
    next(err);
  }
});

paymentRouter.post(
  '/razorpay/order',
  validateBody(
    z.object({
      invoiceIds: z.array(z.string()).min(1),
      amountPaise: z.number().int().min(100).optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const razorpay = getRazorpayClient();
      const invoices = await MaintenanceInvoice.find({
        _id: { $in: req.body.invoiceIds },
        societyId: req.auth!.societyId,
      });
      if (!invoices.length) throw new NotFoundError('Invoices');
      for (const inv of invoices) assertFlatAccess(req, inv.flatId);

      const outstandingPaise = invoices.reduce((a, i) => a + (i.totalAmountPaise - i.paidAmountPaise), 0);
      const amountToPay = req.body.amountPaise ? Math.min(req.body.amountPaise, outstandingPaise) : outstandingPaise;
      if (amountToPay <= 0) throw new AppError('No outstanding balance on selected invoices', 400, 'NO_BALANCE');

      const order = await razorpay.orders.create({
        amount: amountToPay,
        currency: 'INR',
        receipt: `rcpt_${Date.now()}`,
      });

      const allocations = [];
      let remaining = amountToPay;
      for (const inv of invoices) {
        if (remaining <= 0) break;
        const due = inv.totalAmountPaise - inv.paidAmountPaise;
        if (due <= 0) continue;
        const allocAmt = Math.min(due, remaining);
        allocations.push({ invoiceId: inv._id, amountPaise: allocAmt });
        remaining -= allocAmt;
      }

      const payment = await Payment.create({
        societyId: req.auth!.societyId,
        wingId: invoices[0].wingId,
        flatId: invoices[0].flatId,
        userId: req.auth!.userId,
        purpose: 'MAINTENANCE',
        allocations,
        amountPaise: amountToPay,
        paymentMethod: 'RAZORPAY_ONLINE',
        provider: 'RAZORPAY',
        razorpayOrderId: order.id,
        status: 'CREATED',
        createdBy: req.auth!.userId,
      });

      sendSuccess(res, { order, paymentId: payment._id }, 'Razorpay order created', 201);
    } catch (err) {
      next(err);
    }
  }
);

paymentRouter.post(
  '/razorpay/verify',
  validateBody(
    z.object({
      paymentId: z.string(),
      razorpayOrderId: z.string(),
      razorpayPaymentId: z.string(),
      razorpaySignature: z.string(),
    })
  ),
  async (req, res, next) => {
    try {
      const payment = await Payment.findById(req.body.paymentId);
      if (!payment) throw new NotFoundError('Payment');
      assertSocietyAccess(req, payment.societyId);

      if (payment.razorpayOrderId !== req.body.razorpayOrderId) {
        throw new AppError('Order ID mismatch', 400, 'ORDER_MISMATCH');
      }

      const valid = verifyRazorpayPaymentSignature({
        orderId: req.body.razorpayOrderId,
        paymentId: req.body.razorpayPaymentId,
        signature: req.body.razorpaySignature,
      });

      if (!valid) {
        payment.status = 'FAILED';
        payment.rejectionReason = 'Invalid Razorpay signature';
        await payment.save();
        throw new AppError('Payment signature verification failed', 400, 'INVALID_SIGNATURE');
      }

      payment.razorpayPaymentId = req.body.razorpayPaymentId;
      payment.razorpaySignature = req.body.razorpaySignature;
      payment.status = 'VERIFIED';
      payment.paidAt = new Date();
      payment.receiptNumber = `RCPT-${Date.now()}`;
      await payment.save();

      await applyPaymentAllocations(payment._id.toString());
      emitToRoom(`society:${payment.societyId}`, 'payment:verified', { paymentId: payment._id });
      sendSuccess(res, payment, 'Payment verified and applied');
    } catch (err) {
      next(err);
    }
  }
);

paymentRouter.post(
  '/offline',
  secureUpload.single('proof'),
  validateBody(
    z.object({
      invoiceId: z.string(),
      amountPaise: z.coerce.number().int().min(100),
      paymentMethod: z.enum(['CASH', 'BANK_TRANSFER', 'UPI']),
      offlineReferenceNumber: z.string().optional(),
      notes: z.string().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const invoice = await MaintenanceInvoice.findById(req.body.invoiceId);
      if (!invoice) throw new NotFoundError('Maintenance invoice');
      assertSocietyAccess(req, invoice.societyId);
      assertWingAccess(req, invoice.wingId);
      assertFlatAccess(req, invoice.flatId);

      const isAdminRecording = req.auth!.role === ROLES.MAIN_PRESIDENT || req.auth!.role === ROLES.WING_PRESIDENT;
      const due = invoice.totalAmountPaise - invoice.paidAmountPaise;
      if (req.body.amountPaise > due) {
        throw new AppError('Payment amount exceeds remaining invoice balance', 400, 'OVERPAYMENT');
      }

      const payment = await Payment.create({
        societyId: invoice.societyId,
        wingId: invoice.wingId,
        flatId: invoice.flatId,
        userId: req.auth!.userId,
        purpose: 'MAINTENANCE',
        allocations: [{ invoiceId: invoice._id, amountPaise: req.body.amountPaise }],
        amountPaise: req.body.amountPaise,
        paymentMethod: req.body.paymentMethod,
        provider: 'OFFLINE',
        offlineReferenceNumber: req.body.offlineReferenceNumber,
        proofDocumentUrl: req.file ? `/api/documents/file/${req.file.filename}` : undefined,
        status: isAdminRecording ? 'VERIFIED' : 'PENDING_VERIFICATION',
        verifiedBy: isAdminRecording ? (req.auth!.userId as any) : undefined,
        verifiedAt: isAdminRecording ? new Date() : undefined,
        paidAt: isAdminRecording ? new Date() : undefined,
        receiptNumber: isAdminRecording ? `RCPT-${Date.now()}` : undefined,
        notes: req.body.notes,
        createdBy: req.auth!.userId,
      });

      if (isAdminRecording) {
        await applyPaymentAllocations(payment._id.toString());
      } else {
        invoice.status = 'Pending Verification';
        await invoice.save();
      }

      sendSuccess(res, payment, isAdminRecording ? 'Offline payment recorded & verified' : 'Offline payment proof submitted for verification', 201);
    } catch (err) {
      next(err);
    }
  }
);

paymentRouter.post(
  '/:id/verify',
  requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT),
  validateBody(z.object({ approve: z.boolean(), rejectionReason: z.string().optional() })),
  async (req, res, next) => {
    try {
      const payment = await Payment.findById(req.params.id);
      if (!payment) throw new NotFoundError('Payment');
      assertSocietyAccess(req, payment.societyId);
      assertWingAccess(req, payment.wingId);

      if (payment.status === 'VERIFIED') {
        throw new ConflictError('Payment is already verified');
      }

      if (req.body.approve) {
        payment.status = 'VERIFIED';
        payment.verifiedBy = req.auth!.userId as any;
        payment.verifiedAt = new Date();
        payment.paidAt = new Date();
        payment.receiptNumber = `RCPT-${Date.now()}`;
        await payment.save();
        await applyPaymentAllocations(payment._id.toString());
      } else {
        payment.status = 'FAILED';
        payment.rejectionReason = req.body.rejectionReason || 'Rejected by administrator';
        await payment.save();
        for (const a of payment.allocations) {
          await MaintenanceInvoice.updateOne({ _id: a.invoiceId, status: 'Pending Verification' }, { $set: { status: 'Unpaid' } });
        }
      }

      sendSuccess(res, payment, req.body.approve ? 'Payment verified' : 'Payment rejected');
    } catch (err) {
      next(err);
    }
  }
);

// --- RECEIPTS ---
receiptRouter.get('/:paymentId/pdf', async (req, res, next) => {
  try {
    const payment = await Payment.findById(req.params.paymentId)
      .populate('userId', 'fullName')
      .populate('wingId', 'name')
      .populate('flatId', 'flatNumber')
      .populate('allocations.invoiceId', 'invoiceNumber title')
      .lean();
    if (!payment) throw new NotFoundError('Payment');
    assertSocietyAccess(req, payment.societyId);
    assertWingAccess(req, payment.wingId?._id || payment.wingId);
    assertFlatAccess(req, payment.flatId?._id || payment.flatId);
    if (payment.status !== 'VERIFIED') {
      throw new AppError('Receipt is only available for verified payments', 400, 'NOT_VERIFIED');
    }

    const society = await Society.findById(payment.societyId).lean();
    const pdf = await buildReceiptPdfBuffer({
      societyName: society?.name || 'Smart Society',
      societyAddress: society ? `${society.address.line1}, ${society.address.city}` : '',
      receiptNumber: payment.receiptNumber || payment._id.toString(),
      paidAt: payment.paidAt || new Date(),
      memberName: (payment.userId as any)?.fullName || 'Member',
      wingName: (payment.wingId as any)?.name,
      flatNumber: (payment.flatId as any)?.flatNumber,
      paymentMethod: payment.paymentMethod,
      purpose: payment.purpose,
      amountPaise: payment.amountPaise,
      referenceNumber: payment.razorpayPaymentId || payment.offlineReferenceNumber,
      invoices: payment.allocations.map((a: any) => ({
        invoiceNumber: a.invoiceId?.invoiceNumber || 'N/A',
        title: a.invoiceId?.title || 'Maintenance',
        amountPaise: a.amountPaise,
      })),
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="receipt-${payment.receiptNumber || payment._id}.pdf"`);
    res.send(pdf);
  } catch (err) {
    next(err);
  }
});

// --- FINANCIAL ACCOUNTS & LEDGER ---
financeRouter.get('/accounts', async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = { societyId: req.auth!.societyId, isActive: true };
    if (req.auth!.role === ROLES.WING_PRESIDENT && req.auth!.wingId) filter.wingId = req.auth!.wingId;
    const accounts = await FinancialAccount.find(filter).populate('wingId', 'name code').lean();
    sendSuccess(res, accounts);
  } catch (err) {
    next(err);
  }
});

financeRouter.get('/ledger', requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT), async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = { societyId: req.auth!.societyId };
    if (req.auth!.role === ROLES.WING_PRESIDENT && req.auth!.wingId) filter.wingId = req.auth!.wingId;
    const entries = await LedgerEntry.find(filter).sort({ transactionDate: -1 }).limit(200).lean();
    sendSuccess(res, entries);
  } catch (err) {
    next(err);
  }
});

// --- INCOME ---
incomeRouter.get('/', async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = { societyId: req.auth!.societyId, status: { $ne: 'REVERSED' } };
    if (req.auth!.role !== ROLES.MAIN_PRESIDENT && req.auth!.wingId) {
      filter.$or = [{ wingId: req.auth!.wingId }, { wingId: null }, { wingId: { $exists: false } }];
    }
    const items = await IncomeRecord.find(filter).populate('wingId', 'name code').sort({ receivedDate: -1 }).limit(150).lean();
    sendSuccess(res, items);
  } catch (err) {
    next(err);
  }
});

incomeRouter.post(
  '/',
  requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT),
  validateBody(
    z.object({
      wingId: z.string().optional(),
      title: z.string().min(2),
      category: z.enum(['Maintenance', 'Donation', 'Special Contribution', 'Event Contribution', 'Amenity Fee', 'Interest', 'Other']),
      amountPaise: z.number().int().min(1),
      receivedDate: z.string().optional(),
      paymentMethod: z.string().default('BANK_TRANSFER'),
      payerName: z.string().optional(),
      referenceNumber: z.string().optional(),
      description: z.string().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const wingId = req.auth!.role === ROLES.WING_PRESIDENT ? req.auth!.wingId : req.body.wingId;
      if (wingId) assertWingAccess(req, wingId);

      const account = await FinancialAccount.findOne({
        societyId: req.auth!.societyId,
        ...(wingId ? { wingId } : { accountType: 'SOCIETY_MAIN' }),
      });

      const income = await IncomeRecord.create({
        ...req.body,
        societyId: req.auth!.societyId,
        wingId: wingId || undefined,
        accountId: account?._id,
        receivedDate: req.body.receivedDate ? new Date(req.body.receivedDate) : new Date(),
        status: 'RECEIVED',
        createdBy: req.auth!.userId,
      });

      if (account) {
        account.currentBalancePaise += income.amountPaise;
        await account.save();
        await LedgerEntry.create({
          societyId: req.auth!.societyId,
          wingId: wingId || undefined,
          accountId: account._id,
          entryType: 'CREDIT',
          postingStage: 'RECEIVED',
          category: income.category,
          amountPaise: income.amountPaise,
          transactionDate: income.receivedDate,
          description: income.title,
          referenceModel: 'IncomeRecord',
          referenceId: income._id,
          isInternalTransfer: false,
          createdBy: req.auth!.userId,
        });
      }

      sendSuccess(res, income, 'Income recorded', 201);
    } catch (err) {
      next(err);
    }
  }
);

// --- EXPENSES & APPROVALS ---
expenseRouter.get('/', async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = { societyId: req.auth!.societyId };
    if (req.auth!.role === ROLES.FLAT_MEMBER) {
      filter.approvalStatus = { $in: ['APPROVED', 'PAID'] };
      filter.isPublishedToMembers = true;
      if (req.auth!.wingId) {
        filter.$or = [{ wingId: req.auth!.wingId }, { wingId: null }, { wingId: { $exists: false } }];
      }
    } else if (req.auth!.role === ROLES.WING_PRESIDENT && req.auth!.wingId) {
      filter.$or = [{ wingId: req.auth!.wingId }, { wingId: null }, { wingId: { $exists: false } }];
    } else if (req.query.wingId) {
      filter.wingId = req.query.wingId;
    }
    if (req.query.category) filter.category = req.query.category;
    if (req.query.approvalStatus) filter.approvalStatus = req.query.approvalStatus;

    const items = await Expense.find(filter)
      .populate('wingId', 'name code')
      .populate('createdBy', 'fullName')
      .populate('approvedBy', 'fullName')
      .sort({ expenseDate: -1 })
      .limit(200)
      .lean();
    sendSuccess(res, items);
  } catch (err) {
    next(err);
  }
});

expenseRouter.post(
  '/',
  requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT),
  secureUpload.single('bill'),
  validateBody(
    z.object({
      wingId: z.string().optional(),
      title: z.string().min(2),
      category: z.enum(EXPENSE_CATEGORIES),
      amountPaise: z.coerce.number().int().min(1),
      expenseDate: z.string().optional(),
      description: z.string().min(3),
      paymentMethod: z.enum(['CASH', 'BANK_TRANSFER', 'UPI', 'CHEQUE', 'ONLINE']).default('BANK_TRANSFER'),
      vendorName: z.string().optional(),
      invoiceNumber: z.string().optional(),
      submitAsDraft: z.coerce.boolean().optional().default(false),
    })
  ),
  async (req, res, next) => {
    try {
      const wingId = req.auth!.role === ROLES.WING_PRESIDENT ? req.auth!.wingId : req.body.wingId;
      if (wingId) assertWingAccess(req, wingId);

      const society = await Society.findById(req.auth!.societyId).lean();
      const highValueLimit = society?.maintenancePolicy?.highValueExpenseApprovalLimitPaise ?? 1000000;
      const requiresIndependentApproval = req.body.amountPaise >= highValueLimit;

      const fileHash = req.file ? computeFileHash(req.file.path) : undefined;
      const billAttachmentUrl = req.file ? `/api/documents/file/${req.file.filename}` : undefined;

      const approvalStatus = req.body.submitAsDraft
        ? 'DRAFT'
        : req.auth!.role === ROLES.MAIN_PRESIDENT && !requiresIndependentApproval
          ? 'APPROVED'
          : 'PENDING_APPROVAL';

      const expense = await Expense.create({
        societyId: req.auth!.societyId,
        wingId: wingId || undefined,
        transactionCode: `EXP-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
        title: req.body.title,
        category: req.body.category,
        amountPaise: req.body.amountPaise,
        expenseDate: req.body.expenseDate ? new Date(req.body.expenseDate) : new Date(),
        description: req.body.description,
        paymentMethod: req.body.paymentMethod,
        vendorName: req.body.vendorName,
        invoiceNumber: req.body.invoiceNumber,
        billAttachmentUrl,
        redactedBillUrl: billAttachmentUrl,
        fileHash,
        approvalStatus,
        requiresIndependentApproval,
        approvedBy: approvalStatus === 'APPROVED' ? (req.auth!.userId as any) : undefined,
        approvedAt: approvalStatus === 'APPROVED' ? new Date() : undefined,
        modificationHistory: [{ action: 'CREATED', by: req.auth!.userId as any, at: new Date() }],
        createdBy: req.auth!.userId,
      });

      await recordAuditLog({
        societyId: req.auth!.societyId,
        wingId: wingId || undefined,
        userId: req.auth!.userId,
        action: 'EXPENSE_CREATED',
        resourceType: 'Expense',
        resourceId: expense._id.toString(),
        details: { amountPaise: expense.amountPaise, status: expense.approvalStatus },
      });

      sendSuccess(res, expense, 'Expense recorded', 201);
    } catch (err) {
      next(err);
    }
  }
);

approvalRouter.post(
  '/expenses/:id',
  requireRoles(ROLES.MAIN_PRESIDENT),
  validateBody(
    z.object({
      decision: z.enum(['APPROVED', 'REJECTED', 'CLARIFICATION_REQUESTED', 'PAID']),
      note: z.string().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const expense = await Expense.findById(req.params.id);
      if (!expense) throw new NotFoundError('Expense');
      assertSocietyAccess(req, expense.societyId);

      // Prevent users from approving their own high-value expenses when independent approval is required
      if (
        req.body.decision === 'APPROVED' &&
        expense.requiresIndependentApproval &&
        expense.createdBy.toString() === req.auth!.userId
      ) {
        throw new ForbiddenError('High-value expenses require independent approval from another authorized administrator');
      }

      expense.approvalStatus = req.body.decision;
      if (req.body.decision === 'APPROVED') {
        expense.approvedBy = req.auth!.userId as any;
        expense.approvedAt = new Date();
      } else if (req.body.decision === 'REJECTED') {
        expense.rejectionReason = req.body.note;
      } else if (req.body.decision === 'CLARIFICATION_REQUESTED') {
        expense.clarificationNote = req.body.note;
      } else if (req.body.decision === 'PAID') {
        expense.paidAt = new Date();
        const account = await FinancialAccount.findOne({
          societyId: expense.societyId,
          ...(expense.wingId ? { wingId: expense.wingId } : { accountType: 'SOCIETY_MAIN' }),
        });
        if (account) {
          account.currentBalancePaise -= expense.amountPaise;
          await account.save();
          await LedgerEntry.create({
            societyId: expense.societyId,
            wingId: expense.wingId,
            accountId: account._id,
            entryType: 'DEBIT',
            postingStage: 'PAID',
            category: expense.category,
            amountPaise: expense.amountPaise,
            transactionDate: new Date(),
            description: expense.title,
            referenceModel: 'Expense',
            referenceId: expense._id,
            isInternalTransfer: false,
            createdBy: req.auth!.userId,
          });
        }
      }

      expense.modificationHistory.push({
        action: req.body.decision,
        note: req.body.note,
        by: req.auth!.userId as any,
        at: new Date(),
      });
      expense.updatedBy = req.auth!.userId as any;
      await expense.save();

      await notifyUsers({
        societyId: expense.societyId.toString(),
        wingId: expense.wingId?.toString(),
        recipientUserIds: [expense.createdBy.toString()],
        title: `Expense ${req.body.decision}`,
        message: `Expense "${expense.title}" was marked ${req.body.decision}.`,
        type: 'EXPENSE',
      });

      await recordAuditLog({
        societyId: expense.societyId.toString(),
        wingId: expense.wingId?.toString(),
        userId: req.auth!.userId,
        action: `EXPENSE_${req.body.decision}`,
        resourceType: 'Expense',
        resourceId: expense._id.toString(),
      });

      sendSuccess(res, expense, `Expense ${req.body.decision.toLowerCase()}`);
    } catch (err) {
      next(err);
    }
  }
);

// Financial correction via Reversal record (never silently delete approved expenses)
expenseRouter.post(
  '/:id/reverse',
  requireRoles(ROLES.MAIN_PRESIDENT),
  validateBody(z.object({ reason: z.string().min(3) })),
  async (req, res, next) => {
    try {
      const original = await Expense.findById(req.params.id);
      if (!original) throw new NotFoundError('Expense');
      assertSocietyAccess(req, original.societyId);
      if (original.approvalStatus === 'REVERSED') {
        throw new ConflictError('Expense is already reversed');
      }

      const reversal = await Expense.create({
        societyId: original.societyId,
        wingId: original.wingId,
        accountId: original.accountId,
        transactionCode: `REV-${original.transactionCode}`,
        title: `REVERSAL: ${original.title}`,
        category: original.category,
        amountPaise: -Math.abs(original.amountPaise),
        expenseDate: new Date(),
        description: `Reversal of ${original.transactionCode}: ${req.body.reason}`,
        paymentMethod: original.paymentMethod,
        approvalStatus: 'APPROVED',
        reversalOfExpenseId: original._id,
        approvedBy: req.auth!.userId,
        approvedAt: new Date(),
        modificationHistory: [{ action: 'REVERSAL_CREATED', note: req.body.reason, by: req.auth!.userId as any, at: new Date() }],
        createdBy: req.auth!.userId,
      });

      if (original.approvalStatus === 'PAID') {
        const account = await FinancialAccount.findOne({
          societyId: original.societyId,
          ...(original.wingId ? { wingId: original.wingId } : { accountType: 'SOCIETY_MAIN' }),
        });
        if (account) {
          account.currentBalancePaise += Math.abs(original.amountPaise);
          await account.save();
          await LedgerEntry.create({
            societyId: original.societyId,
            wingId: original.wingId,
            accountId: account._id,
            entryType: 'CREDIT',
            postingStage: 'REVERSAL',
            category: original.category,
            amountPaise: Math.abs(original.amountPaise),
            transactionDate: new Date(),
            description: `Reversal of ${original.transactionCode}`,
            referenceModel: 'Expense',
            referenceId: reversal._id,
            isInternalTransfer: false,
            createdBy: req.auth!.userId,
          });
        }
      }

      original.approvalStatus = 'REVERSED';
      original.modificationHistory.push({
        action: 'REVERSED',
        note: req.body.reason,
        by: req.auth!.userId as any,
        at: new Date(),
      });
      await original.save();

      await recordAuditLog({
        societyId: original.societyId.toString(),
        userId: req.auth!.userId,
        action: 'EXPENSE_REVERSED',
        resourceType: 'Expense',
        resourceId: original._id.toString(),
        details: { reversalId: reversal._id, reason: req.body.reason },
      });

      sendSuccess(res, { original, reversal }, 'Expense reversed via adjustment record', 201);
    } catch (err) {
      next(err);
    }
  }
);

// --- BUDGETS ---
budgetRouter.get('/', async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = { societyId: req.auth!.societyId };
    if (req.auth!.role === ROLES.WING_PRESIDENT && req.auth!.wingId) filter.wingId = req.auth!.wingId;
    const budgets = await Budget.find(filter).populate('wingId', 'name code').lean();
    sendSuccess(res, budgets);
  } catch (err) {
    next(err);
  }
});

budgetRouter.post(
  '/',
  requireRoles(ROLES.MAIN_PRESIDENT),
  validateBody(
    z.object({
      wingId: z.string().optional(),
      financialYear: z.string().min(4),
      category: z.enum(EXPENSE_CATEGORIES),
      allocatedAmountPaise: z.number().int().min(0),
      notes: z.string().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const budget = await Budget.findOneAndUpdate(
        {
          societyId: req.auth!.societyId,
          wingId: req.body.wingId || null,
          financialYear: req.body.financialYear,
          category: req.body.category,
        },
        {
          $set: {
            allocatedAmountPaise: req.body.allocatedAmountPaise,
            notes: req.body.notes,
            updatedBy: req.auth!.userId,
          },
          $setOnInsert: { createdBy: req.auth!.userId },
        },
        { upsert: true, new: true }
      );
      sendSuccess(res, budget, 'Budget saved', 201);
    } catch (err) {
      next(err);
    }
  }
);
