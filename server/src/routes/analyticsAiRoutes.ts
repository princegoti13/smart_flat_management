import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { computeFileHash, secureUpload } from '../middleware/upload.js';
import { validateBody } from '../middleware/validate.js';
import { AiAnalysisLog, AiConversation } from '../models/AiLog.js';
import { AmenityBooking } from '../models/Amenity.js';
import { Announcement } from '../models/Announcement.js';
import { Asset } from '../models/Asset.js';
import { AuditLog } from '../models/AuditLog.js';
import { Complaint } from '../models/Complaint.js';
import { Event } from '../models/Event.js';
import { Expense } from '../models/Expense.js';
import { FamilyMember } from '../models/FamilyMember.js';
import { FinancialAccount } from '../models/FinancialAccount.js';
import { Flat } from '../models/Flat.js';
import { Floor } from '../models/Floor.js';
import { IncomeRecord } from '../models/IncomeRecord.js';
import { MaintenanceInvoice } from '../models/MaintenanceInvoice.js';
import { Meeting } from '../models/Meeting.js';
import { Membership } from '../models/Membership.js';
import { ParkingSlot } from '../models/Parking.js';
import { Society } from '../models/Society.js';
import { Task } from '../models/Task.js';
import { Vehicle } from '../models/Vehicle.js';
import { Wing } from '../models/Wing.js';
import { WorkOrder } from '../models/WorkOrder.js';
import {
  analyzeExpenses,
  answerSocietyQuestion,
  classifyComplaint,
  forecastBudget,
  generateEventPlan,
  generateMultilingualNotice,
  recommendWorkers,
  scanBillWithOcr,
  smartSearch,
  summarizeMeeting,
} from '../services/aiService.js';
import { buildCsvString, buildExcelBuffer } from '../services/exportService.js';
import { buildReportPdfBuffer } from '../services/pdfService.js';
import { MEMBERSHIP_TYPES, ROLES } from '../utils/constants.js';
import { fromPaise } from '../utils/money.js';
import { sendSuccess } from '../utils/response.js';

export const analyticsRouter = Router();
export const reportRouter = Router();
export const aiRouter = Router();
export const auditLogRouter = Router();
export const healthRouter = Router();

// Public health check
healthRouter.get('/', (_req, res) => {
  sendSuccess(res, {
    status: 'OK',
    mongoState: mongoose.connection.readyState === 1 ? 'CONNECTED' : 'DISCONNECTED',
    timestamp: new Date().toISOString(),
  });
});

analyticsRouter.use(authenticate);
reportRouter.use(authenticate);
aiRouter.use(authenticate);
auditLogRouter.use(authenticate);

// --- DASHBOARD ANALYTICS (REAL MONGODB AGGREGATIONS) ---
analyticsRouter.get('/dashboard', async (req, res, next) => {
  try {
    const societyObjId = new mongoose.Types.ObjectId(req.auth!.societyId);
    const wingObjId = req.auth!.wingId ? new mongoose.Types.ObjectId(req.auth!.wingId) : undefined;
    const isMain = req.auth!.role === ROLES.MAIN_PRESIDENT;
    const isWing = req.auth!.role === ROLES.WING_PRESIDENT;

    const wingScope = isWing && wingObjId ? { wingId: wingObjId } : {};

    const [
      society,
      totalWings,
      totalFloors,
      flats,
      activeMemberships,
      totalFamilyMembers,
      totalVehicles,
      accounts,
      incomeRecords,
      expenses,
      invoices,
      complaints,
      pendingWorkOrders,
      upcomingEvents,
      upcomingMeetings,
      availableParkingSlots,
      amenitiesBookingsCount,
      recentAnnouncements,
      assignedTasks,
    ] = await Promise.all([
      Society.findById(societyObjId).lean(),
      Wing.countDocuments({ societyId: societyObjId, isActive: true }),
      Floor.countDocuments({ societyId: societyObjId, ...wingScope, isActive: true }),
      Flat.find({ societyId: societyObjId, ...wingScope, isActive: true }).lean(),
      Membership.find({ societyId: societyObjId, ...wingScope, status: 'ACTIVE' }).lean(),
      FamilyMember.countDocuments({ societyId: societyObjId, ...wingScope, isActive: true }),
      Vehicle.countDocuments({ societyId: societyObjId, ...wingScope, isActive: true }),
      FinancialAccount.find({ societyId: societyObjId, ...wingScope, isActive: true }).lean(),
      IncomeRecord.find({ societyId: societyObjId, ...wingScope, status: 'RECEIVED' }).lean(),
      Expense.find({ societyId: societyObjId, ...wingScope, approvalStatus: { $in: ['APPROVED', 'PAID'] } }).lean(),
      MaintenanceInvoice.find({
        societyId: societyObjId,
        ...(req.auth!.role === ROLES.FLAT_MEMBER && req.auth!.flatId ? { flatId: req.auth!.flatId } : wingScope),
      }).lean(),
      Complaint.find({
        societyId: societyObjId,
        ...(req.auth!.role === ROLES.FLAT_MEMBER ? { reportedBy: req.auth!.userId } : wingScope),
      }).lean(),
      WorkOrder.countDocuments({ societyId: societyObjId, ...wingScope, status: { $in: ['Requested', 'Assigned', 'Scheduled', 'In Progress'] } }),
      Event.find({ societyId: societyObjId, startDate: { $gte: new Date() }, status: 'UPCOMING' }).sort({ startDate: 1 }).limit(5).lean(),
      Meeting.find({ societyId: societyObjId, scheduledAt: { $gte: new Date() }, status: 'SCHEDULED' }).sort({ scheduledAt: 1 }).limit(5).lean(),
      ParkingSlot.countDocuments({ societyId: societyObjId, status: 'AVAILABLE', isActive: true }),
      AmenityBooking.countDocuments({ societyId: societyObjId, status: { $in: ['CONFIRMED', 'PENDING_APPROVAL'] } }),
      Announcement.find({ societyId: societyObjId, isPublished: true }).sort({ createdAt: -1 }).limit(5).lean(),
      Task.find({ societyId: societyObjId, ...wingScope, status: { $ne: 'COMPLETED' } }).sort({ createdAt: -1 }).limit(5).lean(),
    ]);

    const occupiedFlats = flats.filter((f) => f.occupancyStatus !== 'Vacant').length;
    const vacantFlats = flats.filter((f) => f.occupancyStatus === 'Vacant').length;
    const ownerOccupiedFlats = flats.filter((f) => f.occupancyStatus === 'Owner Occupied').length;
    const rentedFlats = flats.filter((f) => f.occupancyStatus === 'Tenant Occupied').length;

    const totalOwners = activeMemberships.filter((m) => m.membershipType === MEMBERSHIP_TYPES.OWNER).length;
    const totalTenants = activeMemberships.filter((m) => m.membershipType === MEMBERSHIP_TYPES.TENANT).length;
    const totalWingPresidents = activeMemberships.filter((m) => m.role === ROLES.WING_PRESIDENT).length;

    const totalBalancePaise = accounts.reduce((a, acc) => a + acc.currentBalancePaise, 0);
    const totalIncomePaise = incomeRecords.reduce((a, i) => a + i.amountPaise, 0);
    const totalExpensePaise = expenses.reduce((a, e) => a + e.amountPaise, 0);

    const currentMonthKey = new Date().toISOString().slice(0, 7);
    const monthlyInvoices = invoices.filter((i) => i.billingPeriod === currentMonthKey);
    const monthlyCollectedPaise = monthlyInvoices.reduce((a, i) => a + i.paidAmountPaise, 0);
    const monthlyExpectedPaise = monthlyInvoices.reduce((a, i) => a + i.totalAmountPaise, 0);

    const pendingMaintenancePaise = invoices
      .filter((i) => ['Unpaid', 'Partially Paid', 'Overdue', 'Pending Verification'].includes(i.status))
      .reduce((a, i) => a + (i.totalAmountPaise - i.paidAmountPaise), 0);
    const overdueMaintenancePaise = invoices
      .filter((i) => i.status === 'Overdue')
      .reduce((a, i) => a + (i.totalAmountPaise - i.paidAmountPaise), 0);

    const activeComplaints = complaints.filter((c) => !['Resolved', 'Closed'].includes(c.status)).length;
    const resolvedComplaints = complaints.filter((c) => ['Resolved', 'Closed'].includes(c.status)).length;

    // Charts data (monthly income vs expenses)
    const monthMap = new Map<string, { month: string; income: number; expense: number }>();
    for (const inc of incomeRecords) {
      const m = new Date(inc.receivedDate).toISOString().slice(0, 7);
      const entry = monthMap.get(m) || { month: m, income: 0, expense: 0 };
      entry.income += fromPaise(inc.amountPaise);
      monthMap.set(m, entry);
    }
    for (const exp of expenses) {
      const m = new Date(exp.expenseDate).toISOString().slice(0, 7);
      const entry = monthMap.get(m) || { month: m, income: 0, expense: 0 };
      entry.expense += fromPaise(exp.amountPaise);
      monthMap.set(m, entry);
    }
    const monthlyFinancialSeries = [...monthMap.values()].sort((a, b) => a.month.localeCompare(b.month)).slice(-12);

    // Category distribution
    const catMap = new Map<string, number>();
    for (const exp of expenses) {
      catMap.set(exp.category, (catMap.get(exp.category) || 0) + fromPaise(exp.amountPaise));
    }
    const expenseCategorySeries = [...catMap.entries()].map(([name, value]) => ({ name, value: Number(value.toFixed(2)) }));

    // Wing-wise comparison (for Main President)
    let wingExpenseSeries: Array<{ wing: string; expense: number }> = [];
    if (isMain) {
      const wings = await Wing.find({ societyId: societyObjId, isActive: true }).lean();
      const wingNameMap = new Map(wings.map((w) => [w._id.toString(), w.name]));
      const wMap = new Map<string, number>();
      for (const exp of expenses) {
        const wName = exp.wingId ? wingNameMap.get(exp.wingId.toString()) || 'Wing' : 'Common Society';
        wMap.set(wName, (wMap.get(wName) || 0) + fromPaise(exp.amountPaise));
      }
      wingExpenseSeries = [...wMap.entries()].map(([wing, expense]) => ({ wing, expense: Number(expense.toFixed(2)) }));
    }

    // Complaint category distribution
    const cmpCatMap = new Map<string, number>();
    for (const c of complaints) {
      cmpCatMap.set(c.category, (cmpCatMap.get(c.category) || 0) + 1);
    }
    const complaintCategorySeries = [...cmpCatMap.entries()].map(([category, count]) => ({ category, count }));

    sendSuccess(res, {
      society,
      kpis: {
        totalWings,
        totalFloors,
        totalFlats: flats.length,
        occupiedFlats,
        vacantFlats,
        ownerOccupiedFlats,
        rentedFlats,
        totalOwners,
        totalTenants,
        totalFamilyMembers,
        totalResidents: totalOwners + totalTenants + totalFamilyMembers,
        totalVehicles,
        totalWingPresidents,
        bankBalancePaise: totalBalancePaise,
        totalIncomePaise,
        totalExpensePaise,
        monthlyCollectedPaise,
        monthlyExpectedPaise,
        maintenanceCollectionPercent:
          monthlyExpectedPaise > 0 ? Number(((monthlyCollectedPaise / monthlyExpectedPaise) * 100).toFixed(1)) : 0,
        pendingMaintenancePaise,
        overdueMaintenancePaise,
        activeComplaints,
        resolvedComplaints,
        pendingWorkOrders,
        upcomingEventsCount: upcomingEvents.length,
        upcomingMeetingsCount: upcomingMeetings.length,
        availableParkingSlots,
        amenitiesBookingsCount,
      },
      charts: {
        monthlyFinancialSeries,
        expenseCategorySeries,
        wingExpenseSeries,
        complaintCategorySeries,
        occupancySeries: [
          { name: 'Owner Occupied', value: ownerOccupiedFlats },
          { name: 'Tenant Occupied', value: rentedFlats },
          { name: 'Vacant', value: vacantFlats },
        ],
      },
      feeds: {
        upcomingEvents,
        upcomingMeetings,
        recentAnnouncements,
        assignedTasks,
      },
    });
  } catch (err) {
    next(err);
  }
});

// --- REPORTS & EXPORTS (CSV, EXCEL, PDF) ---
reportRouter.get('/export', requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT), async (req, res, next) => {
  try {
    const type = String(req.query.type || 'expenses');
    const format = String(req.query.format || 'csv');
    const wingScope = req.auth!.role === ROLES.WING_PRESIDENT && req.auth!.wingId ? { wingId: req.auth!.wingId } : {};

    let headers: string[] = [];
    let rows: Array<Array<string | number>> = [];
    let title = 'Society Report';

    if (type === 'maintenance') {
      title = 'Maintenance Collection Report';
      headers = ['Invoice #', 'Period', 'Status', 'Total (INR)', 'Paid (INR)', 'Due Date'];
      const list = await MaintenanceInvoice.find({ societyId: req.auth!.societyId, ...wingScope }).sort({ createdAt: -1 }).limit(500).lean();
      rows = list.map((i) => [
        i.invoiceNumber,
        i.billingPeriod,
        i.status,
        fromPaise(i.totalAmountPaise),
        fromPaise(i.paidAmountPaise),
        new Date(i.dueDate).toISOString().slice(0, 10),
      ]);
    } else if (type === 'complaints') {
      title = 'Complaints Report';
      headers = ['Ticket #', 'Title', 'Category', 'Priority', 'Status', 'Created'];
      const list = await Complaint.find({ societyId: req.auth!.societyId, ...wingScope }).sort({ createdAt: -1 }).limit(500).lean();
      rows = list.map((c: any) => [
        c.ticketNumber,
        c.title,
        c.category,
        c.priority,
        c.status,
        new Date(c.createdAt).toISOString().slice(0, 10),
      ]);
    } else {
      title = 'Approved Expenses Report';
      headers = ['Code', 'Title', 'Category', 'Amount (INR)', 'Status', 'Vendor', 'Date'];
      const list = await Expense.find({ societyId: req.auth!.societyId, ...wingScope }).sort({ expenseDate: -1 }).limit(500).lean();
      rows = list.map((e) => [
        e.transactionCode,
        e.title,
        e.category,
        fromPaise(e.amountPaise),
        e.approvalStatus,
        e.vendorName || '-',
        new Date(e.expenseDate).toISOString().slice(0, 10),
      ]);
    }

    if (format === 'xlsx') {
      const buf = await buildExcelBuffer(title, headers, rows);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${type}-report.xlsx"`);
      return res.send(buf);
    }

    if (format === 'pdf') {
      const buf = await buildReportPdfBuffer(title, 'Smart Flat Management Export', headers, rows);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${type}-report.pdf"`);
      return res.send(buf);
    }

    const csv = buildCsvString(headers, rows);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${type}-report.csv"`);
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

// --- AI ENDPOINTS ---
aiRouter.post('/assistant', validateBody(z.object({ question: z.string().min(2), language: z.enum(['en', 'gu', 'hi']).default('en') })), async (req, res, next) => {
  try {
    const result = await answerSocietyQuestion(req.auth!, req.body.question, req.body.language);
    await AiConversation.findOneAndUpdate(
      { societyId: req.auth!.societyId, userId: req.auth!.userId },
      {
        $set: { language: req.body.language, wingId: req.auth!.wingId },
        $push: {
          messages: {
            $each: [
              { role: 'user', content: req.body.question, provider: result.provider, at: new Date() },
              { role: 'assistant', content: result.data.answer, provider: result.provider, dataRefs: result.data.dataRefs, at: new Date() },
            ],
          },
        },
      },
      { upsert: true }
    );
    await AiAnalysisLog.create({
      societyId: req.auth!.societyId,
      wingId: req.auth!.wingId,
      userId: req.auth!.userId,
      feature: 'ASSISTANT',
      provider: result.provider,
      inputSummary: req.body.question.slice(0, 120),
      outputSummary: result.data.answer.slice(0, 160),
      fallbackUsed: result.fallbackUsed,
    });
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
});

aiRouter.post('/classify-complaint', validateBody(z.object({ text: z.string().min(3) })), async (req, res, next) => {
  try {
    const result = await classifyComplaint(req.auth!.societyId, req.body.text, req.auth!.wingId);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
});

aiRouter.post('/scan-bill', requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT), secureUpload.single('bill'), async (req, res, next) => {
  try {
    if (!req.file) return sendSuccess(res, null, 'Bill file is required', 400);
    const fileHash = computeFileHash(req.file.path);
    const result = await scanBillWithOcr(req.auth!.societyId, req.file.path, fileHash);
    sendSuccess(res, { ...result, uploadedBillUrl: `/api/documents/file/${req.file.filename}`, fileHash });
  } catch (err) {
    next(err);
  }
});

aiRouter.get('/expense-analysis', requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT), async (req, res, next) => {
  try {
    const wingId = req.auth!.role === ROLES.WING_PRESIDENT ? req.auth!.wingId : (req.query.wingId as string | undefined);
    const data = await analyzeExpenses(req.auth!.societyId, wingId);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});

aiRouter.get('/budget-forecast', requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT), async (req, res, next) => {
  try {
    const wingId = req.auth!.role === ROLES.WING_PRESIDENT ? req.auth!.wingId : (req.query.wingId as string | undefined);
    const data = await forecastBudget(req.auth!.societyId, wingId);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});

aiRouter.get('/predictive-maintenance', requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT), async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = { societyId: req.auth!.societyId, isActive: true };
    if (req.auth!.role === ROLES.WING_PRESIDENT && req.auth!.wingId) filter.wingId = req.auth!.wingId;
    const assets = await Asset.find(filter).lean();
    const soon = new Date(Date.now() + 30 * 86400000);

    const recommendations = assets.map((a) => {
      const reasons: string[] = [];
      if (a.condition === 'NEEDS_SERVICE' || a.condition === 'OUT_OF_ORDER') reasons.push(`Condition marked ${a.condition}`);
      if (a.nextServiceDate && new Date(a.nextServiceDate) <= soon) reasons.push(`Service due/overdue (${new Date(a.nextServiceDate).toISOString().slice(0, 10)})`);
      if (a.amcExpirationDate && new Date(a.amcExpirationDate) <= soon) reasons.push('AMC expiring within 30 days');
      if (a.warrantyExpirationDate && new Date(a.warrantyExpirationDate) <= soon) reasons.push('Warranty expiring within 30 days');
      return {
        assetId: a._id,
        assetName: a.name,
        assetType: a.assetType,
        location: a.location,
        urgency: reasons.length >= 2 || a.condition === 'OUT_OF_ORDER' ? 'HIGH' : reasons.length === 1 ? 'MEDIUM' : 'LOW',
        recommendations: reasons.length ? reasons : ['Scheduled maintenance is up to date (rule-based check).'],
      };
    });

    sendSuccess(res, {
      mode: 'RULE_BASED_AND_HISTORY',
      recommendations,
      note: 'Preventive recommendations are derived from service dates, AMC/warranty timelines, and recorded condition.',
    });
  } catch (err) {
    next(err);
  }
});

aiRouter.post(
  '/notice-generator',
  requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT),
  validateBody(z.object({ instruction: z.string().min(4), noticeType: z.string().default('General') })),
  async (req, res, next) => {
    try {
      const data = await generateMultilingualNotice(req.body.instruction, req.body.noticeType);
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  }
);

aiRouter.post(
  '/meeting-summary',
  requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT),
  validateBody(z.object({ notesText: z.string().min(10) })),
  async (req, res, next) => {
    try {
      const data = await summarizeMeeting(req.body.notesText);
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  }
);

aiRouter.get('/worker-recommendations', requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT), async (req, res, next) => {
  try {
    const data = await recommendWorkers(
      req.auth!.societyId,
      String(req.query.serviceCategory || ''),
      req.query.wingCode ? String(req.query.wingCode) : undefined
    );
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});

aiRouter.post(
  '/event-planner',
  requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT),
  validateBody(z.object({ title: z.string().min(2), estimatedGuests: z.number().int().min(10), budgetINR: z.number().min(500) })),
  async (req, res, next) => {
    try {
      const data = await generateEventPlan(req.body.title, req.body.estimatedGuests, req.body.budgetINR);
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  }
);

aiRouter.get('/smart-search', async (req, res, next) => {
  try {
    const q = String(req.query.q || '');
    if (!q.trim()) return sendSuccess(res, { expenses: [], complaints: [], meetings: [], announcements: [], assets: [] });
    const data = await smartSearch(req.auth!, q);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});

// --- AUDIT LOGS ---
auditLogRouter.get('/', requireRoles(ROLES.MAIN_PRESIDENT), async (req, res, next) => {
  try {
    const logs = await AuditLog.find({ societyId: req.auth!.societyId })
      .populate('userId', 'fullName email')
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();
    sendSuccess(res, logs);
  } catch (err) {
    next(err);
  }
});
