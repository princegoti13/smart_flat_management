import fs from 'fs';
import mongoose from 'mongoose';
import { createWorker } from 'tesseract.js';
import { env } from '../config/env.js';
import { AuthContext } from '../middleware/auth.js';
import { Asset } from '../models/Asset.js';
import { Complaint } from '../models/Complaint.js';
import { Event } from '../models/Event.js';
import { Expense } from '../models/Expense.js';
import { Flat } from '../models/Flat.js';
import { MaintenanceInvoice } from '../models/MaintenanceInvoice.js';
import { Meeting } from '../models/Meeting.js';
import { ParkingSlot } from '../models/Parking.js';
import { Payment } from '../models/Payment.js';
import { Society } from '../models/Society.js';
import { Wing } from '../models/Wing.js';
import { Worker } from '../models/Worker.js';
import { AmenityBooking } from '../models/Amenity.js';
import { Announcement } from '../models/Announcement.js';
import { ROLES, SupportedLanguage } from '../utils/constants.js';
import { formatINR } from '../utils/money.js';

interface AiResult<T> {
  provider: 'OPENAI' | 'GEMINI' | 'FASTAPI' | 'RULE_BASED';
  fallbackUsed: boolean;
  data: T;
}

async function callOptionalLlm(systemPrompt: string, userPrompt: string): Promise<{ text: string; provider: 'OPENAI' | 'GEMINI' | 'FASTAPI' } | null> {
  // 1. Optional FastAPI AI Microservice
  if (env.AI_SERVICE_URL) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(`${env.AI_SERVICE_URL}/api/ai/synthesize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ system_prompt: systemPrompt, user_prompt: userPrompt }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const json = (await res.json()) as { text?: string };
        if (json.text) return { text: json.text, provider: 'FASTAPI' };
      }
    } catch {
      // Fallback gracefully
    }
  }

  // 2. Optional Gemini API
  if (env.GEMINI_API_KEY) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${env.GEMINI_API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }],
          }),
        }
      );
      if (res.ok) {
        const json = (await res.json()) as any;
        const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) return { text, provider: 'GEMINI' };
      }
    } catch {
      // Fallback gracefully
    }
  }

  // 3. Optional OpenAI API
  if (env.OPENAI_API_KEY) {
    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.OPENAI_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          temperature: 0.2,
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as any;
        const text = json?.choices?.[0]?.message?.content;
        if (text) return { text, provider: 'OPENAI' };
      }
    } catch {
      // Fallback gracefully
    }
  }

  return null;
}

/**
 * Permission-scoped AI Society Assistant.
 * Only executes predefined validated Mongoose queries scoped to auth.societyId / auth.wingId / auth.flatId.
 */
export async function answerSocietyQuestion(
  auth: AuthContext,
  question: string,
  language: SupportedLanguage = 'en'
): Promise<AiResult<{ answer: string; facts: Record<string, unknown>; dataRefs: string[] }>> {
  const q = question.toLowerCase();
  const societyObjId = new mongoose.Types.ObjectId(auth.societyId);
  const facts: Record<string, unknown> = {};
  const dataRefs: string[] = [];

  // 1. Maintenance & Payments
  if (q.includes('maintenance') || q.includes('pending') || q.includes('due') || q.includes('payment') || q.includes('મેન્ટેનન્સ') || q.includes('मेंटेनेंस')) {
    if (auth.role === ROLES.FLAT_MEMBER && auth.flatId) {
      const pendingInvoices = await MaintenanceInvoice.find({
        societyId: societyObjId,
        flatId: auth.flatId,
        status: { $in: ['Unpaid', 'Partially Paid', 'Overdue', 'Pending Verification'] },
      }).lean();
      const pendingPaise = pendingInvoices.reduce((acc, inv) => acc + (inv.totalAmountPaise - inv.paidAmountPaise), 0);
      const lastPayment = await Payment.findOne({
        societyId: societyObjId,
        flatId: auth.flatId,
        status: 'VERIFIED',
      })
        .sort({ paidAt: -1 })
        .lean();
      facts.pendingMaintenanceINR = formatINR(pendingPaise);
      facts.pendingInvoiceCount = pendingInvoices.length;
      facts.lastPayment = lastPayment
        ? { amount: formatINR(lastPayment.amountPaise), paidAt: lastPayment.paidAt, receiptNumber: lastPayment.receiptNumber }
        : null;
      dataRefs.push('maintenance_invoices', 'payments');
    } else if (auth.role === ROLES.WING_PRESIDENT && auth.wingId) {
      const pendingInvoices = await MaintenanceInvoice.find({
        societyId: societyObjId,
        wingId: auth.wingId,
        status: { $in: ['Unpaid', 'Partially Paid', 'Overdue'] },
      })
        .populate('flatId', 'flatNumber')
        .lean();
      const pendingPaise = pendingInvoices.reduce((acc, inv) => acc + (inv.totalAmountPaise - inv.paidAmountPaise), 0);
      facts.wingPendingMaintenanceINR = formatINR(pendingPaise);
      facts.flatsWithPending = [...new Set(pendingInvoices.map((i: any) => i.flatId?.flatNumber).filter(Boolean))];
      dataRefs.push('maintenance_invoices');
    } else {
      const allPending = await MaintenanceInvoice.find({
        societyId: societyObjId,
        status: { $in: ['Unpaid', 'Partially Paid', 'Overdue'] },
      }).lean();
      const allPaid = await MaintenanceInvoice.find({
        societyId: societyObjId,
        status: 'Paid',
      }).lean();
      facts.societyPendingINR = formatINR(allPending.reduce((a, i) => a + (i.totalAmountPaise - i.paidAmountPaise), 0));
      facts.societyCollectedINR = formatINR(allPaid.reduce((a, i) => a + i.paidAmountPaise, 0));
      dataRefs.push('maintenance_invoices');
    }
  }

  // 2. Expenses
  if (q.includes('expense') || q.includes('spend') || q.includes('spent') || q.includes('lift') || q.includes('ખર્ચ') || q.includes('खर्च')) {
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const filter: Record<string, unknown> = {
      societyId: societyObjId,
      approvalStatus: { $in: ['APPROVED', 'PAID'] },
    };
    if (auth.role !== ROLES.MAIN_PRESIDENT && auth.wingId) {
      filter.$or = [{ wingId: new mongoose.Types.ObjectId(auth.wingId) }, { wingId: { $exists: false } }, { wingId: null }];
    }
    if (q.includes('month')) {
      filter.expenseDate = { $gte: startOfMonth };
    }
    if (q.includes('lift')) {
      filter.category = 'Lift Maintenance';
    }
    const expenses = await Expense.find(filter).lean();
    const totalPaise = expenses.reduce((a, e) => a + e.amountPaise, 0);
    facts.expenseCount = expenses.length;
    facts.totalExpenseINR = formatINR(totalPaise);

    if (auth.role === ROLES.MAIN_PRESIDENT) {
      const byWing = await Expense.aggregate([
        { $match: { societyId: societyObjId, approvalStatus: { $in: ['APPROVED', 'PAID'] }, wingId: { $ne: null } } },
        { $group: { _id: '$wingId', totalPaise: { $sum: '$amountPaise' } } },
        { $sort: { totalPaise: -1 } },
      ]);
      const wings = await Wing.find({ societyId: societyObjId }).lean();
      const wingNameMap = new Map(wings.map((w) => [w._id.toString(), w.name]));
      facts.wingComparison = byWing.map((b) => ({
        wing: wingNameMap.get(b._id.toString()) || 'Unknown',
        totalINR: formatINR(b.totalPaise),
      }));
    }
    dataRefs.push('expenses');
  }

  // 3. Complaints
  if (q.includes('complaint') || q.includes('issue') || q.includes('unresolved') || q.includes('ફરિયાદ') || q.includes('शिकायत')) {
    const compFilter: Record<string, unknown> = { societyId: societyObjId };
    if (auth.role === ROLES.FLAT_MEMBER) {
      compFilter.reportedBy = auth.userId;
    } else if (auth.role === ROLES.WING_PRESIDENT && auth.wingId) {
      compFilter.wingId = auth.wingId;
    }
    const complaints = await Complaint.find(compFilter).sort({ createdAt: -1 }).limit(10).lean();
    facts.complaints = complaints.map((c) => ({
      ticketNumber: c.ticketNumber,
      title: c.title,
      category: c.category,
      status: c.status,
      priority: c.priority,
    }));
    dataRefs.push('complaints');
  }

  // 4. Meetings & Events & Rules
  if (q.includes('meeting') || q.includes('event') || q.includes('rule') || q.includes('parking') || q.includes('clubhouse') || q.includes('amenity')) {
    const now = new Date();
    const nextMeeting = await Meeting.findOne({ societyId: societyObjId, scheduledAt: { $gte: now }, status: 'SCHEDULED' })
      .sort({ scheduledAt: 1 })
      .lean();
    const nextEvent = await Event.findOne({ societyId: societyObjId, startDate: { $gte: now }, status: 'UPCOMING' })
      .sort({ startDate: 1 })
      .lean();
    if (nextMeeting) facts.nextMeeting = { title: nextMeeting.title, scheduledAt: nextMeeting.scheduledAt, location: nextMeeting.location };
    if (nextEvent) facts.nextEvent = { title: nextEvent.title, startDate: nextEvent.startDate, venue: nextEvent.venue };
    if (q.includes('rule')) {
      const society = await Society.findById(auth.societyId).select('rules name').lean();
      facts.societyRules = society?.rules || [];
    }
    if (q.includes('parking') && auth.flatId) {
      const slots = await ParkingSlot.find({ societyId: societyObjId, assignedFlatId: auth.flatId }).lean();
      facts.assignedParkingSlots = slots.map((s) => `${s.slotNumber} (${s.zone}, ${s.slotType})`);
    }
    if (q.includes('clubhouse') || q.includes('amenity')) {
      const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
      const bookings = await AmenityBooking.find({ societyId: societyObjId, bookingDate: tomorrow, status: 'CONFIRMED' }).lean();
      facts.tomorrowBookedSlots = bookings.map((b) => b.slotKey);
    }
    dataRefs.push('meetings', 'events', 'parking_slots');
  }

  // 5. Workers & Assets
  if (q.includes('technician') || q.includes('worker') || q.includes('plumber') || q.includes('electrician') || q.includes('asset') || q.includes('service')) {
    const workers = await Worker.find({ societyId: societyObjId, isActive: true, availability: 'AVAILABLE' })
      .sort({ ratingAverage: -1 })
      .limit(5)
      .lean();
    facts.availableWorkers = workers.map((w) => `${w.fullName} (${w.serviceCategory}, Rating: ${w.ratingAverage}, Phone: ${w.phone})`);
    const assetsNeedingService = await Asset.find({
      societyId: societyObjId,
      $or: [{ condition: 'NEEDS_SERVICE' }, { nextServiceDate: { $lte: new Date(Date.now() + 14 * 86400000) } }],
    }).lean();
    facts.assetsNeedingService = assetsNeedingService.map((a) => `${a.name} (${a.location}, Condition: ${a.condition})`);
    dataRefs.push('workers', 'assets');
  }

  // If nothing specific matched, provide role-scoped society summary
  if (Object.keys(facts).length === 0) {
    const flatCount = await Flat.countDocuments(
      auth.role === ROLES.WING_PRESIDENT && auth.wingId
        ? { societyId: societyObjId, wingId: auth.wingId }
        : { societyId: societyObjId }
    );
    facts.scopedFlatCount = flatCount;
    facts.role = auth.role;
    dataRefs.push('flats');
  }

  const systemPrompt = `You are a helpful, accurate AI Society Assistant for Smart Flat Management. Respond in language code "${language}" (en=English, gu=Gujarati, hi=Hindi). Use ONLY the verified database facts provided in JSON. Do not invent numbers.`;
  const llm = await callOptionalLlm(systemPrompt, `User Question: ${question}\nVerified Database Facts: ${JSON.stringify(facts)}`);

  if (llm) {
    return {
      provider: llm.provider,
      fallbackUsed: false,
      data: { answer: llm.text, facts, dataRefs },
    };
  }

  // Deterministic multilingual rule-based response
  const summaryLines = Object.entries(facts).map(([k, v]) => `- ${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`);
  const prefix =
    language === 'gu'
      ? 'તમારી અધિકૃત સોસાયટી માહિતી મુજબ:\n'
      : language === 'hi'
        ? 'आपकी अधिकृत सोसायटी जानकारी के अनुसार:\n'
        : 'Based on your authorized society records:\n';

  return {
    provider: 'RULE_BASED',
    fallbackUsed: true,
    data: {
      answer: `${prefix}${summaryLines.join('\n')}`,
      facts,
      dataRefs,
    },
  };
}

export async function classifyComplaint(
  societyId: string,
  text: string,
  wingId?: string
): Promise<
  AiResult<{
    suggestedCategory: string;
    suggestedPriority: 'LOW' | 'MEDIUM' | 'HIGH' | 'EMERGENCY';
    suggestedWorkerCategory: string;
    suggestedWingCode?: string;
    isEmergencyRuleTriggered: boolean;
    possibleDuplicateTicket?: string;
    suggestedAction: string;
  }>
> {
  const lower = text.toLowerCase();

  // Deterministic safety escalation rules
  const emergencyKeywords = [
    'fire',
    'smoke',
    'gas leak',
    'short circuit',
    'spark',
    'shock',
    'trapped',
    'stuck in lift',
    'flooding',
    'આગ',
    'ફસાયેલા',
    'શોર્ટ સર્કિટ',
    'आग',
    'फंसा',
    'शॉर्ट सर्किट',
  ];
  const isEmergency = emergencyKeywords.some((kw) => lower.includes(kw));

  let suggestedCategory = 'Other';
  let suggestedWorkerCategory = 'Other';
  let suggestedPriority: 'LOW' | 'MEDIUM' | 'HIGH' | 'EMERGENCY' = isEmergency ? 'EMERGENCY' : 'MEDIUM';

  if (lower.includes('lift') || lower.includes('elevator') || lower.includes('લિફ્ટ') || lower.includes('लिफ्ट')) {
    suggestedCategory = 'Lift Problem';
    suggestedWorkerCategory = 'Lift Technician';
    if (!isEmergency) suggestedPriority = 'HIGH';
  } else if (lower.includes('water') || lower.includes('tank') || lower.includes('પાણી') || lower.includes('पानी')) {
    suggestedCategory = 'Water Supply Problem';
    suggestedWorkerCategory = 'Plumber';
    if (!isEmergency) suggestedPriority = 'HIGH';
  } else if (lower.includes('pipe') || lower.includes('leak') || lower.includes('plumb') || lower.includes('નળ') || lower.includes('पाइप')) {
    suggestedCategory = 'Plumbing Problem';
    suggestedWorkerCategory = 'Plumber';
  } else if (lower.includes('electric') || lower.includes('light') || lower.includes('power') || lower.includes('વીજળી') || lower.includes('बिजली')) {
    suggestedCategory = 'Electricity Problem';
    suggestedWorkerCategory = 'Electrician';
    if (!isEmergency) suggestedPriority = 'HIGH';
  } else if (lower.includes('clean') || lower.includes('garbage') || lower.includes('સફાઈ') || lower.includes('सफाई')) {
    suggestedCategory = 'Cleaning Problem';
    suggestedWorkerCategory = 'Cleaning Worker';
  } else if (lower.includes('parking') || lower.includes('car') || lower.includes('પાર્કિંગ') || lower.includes('पार्किंग')) {
    suggestedCategory = 'Parking Problem';
    suggestedWorkerCategory = 'Security Agency';
  } else if (lower.includes('cctv') || lower.includes('camera')) {
    suggestedCategory = 'CCTV Problem';
    suggestedWorkerCategory = 'CCTV Technician';
  } else if (lower.includes('security') || lower.includes('gate') || lower.includes('સુરક્ષા') || lower.includes('सुरक्षा')) {
    suggestedCategory = 'Security Problem';
    suggestedWorkerCategory = 'Security Agency';
  }

  const wingMatch = text.match(/\b([A-Z])\s*wing\b/i) || text.match(/\bwing\s*([A-Z])\b/i);
  const suggestedWingCode = wingMatch ? wingMatch[1].toUpperCase() : undefined;

  const sevenDaysAgo = new Date(Date.now() - 7 * 86400000);
  const recentDup = await Complaint.findOne({
    societyId,
    ...(wingId ? { wingId } : {}),
    category: suggestedCategory,
    status: { $in: ['Open', 'Assigned', 'In Progress'] },
    createdAt: { $gte: sevenDaysAgo },
  }).lean();

  const suggestedAction = isEmergency
    ? 'EMERGENCY ESCALATION: Notify Main President, Wing President, and Security immediately; trigger safety protocol.'
    : `Notify Wing President and assign a verified ${suggestedWorkerCategory}.`;

  return {
    provider: 'RULE_BASED',
    fallbackUsed: false,
    data: {
      suggestedCategory,
      suggestedPriority,
      suggestedWorkerCategory,
      suggestedWingCode,
      isEmergencyRuleTriggered: isEmergency,
      possibleDuplicateTicket: recentDup?.ticketNumber,
      suggestedAction,
    },
  };
}

export async function scanBillWithOcr(
  societyId: string,
  filePath: string,
  fileHash: string
): Promise<
  AiResult<{
    rawText: string;
    extracted: {
      vendorName: string;
      invoiceNumber: string;
      invoiceDate: string;
      taxAmountPaise: number;
      totalAmountPaise: number;
      suggestedCategory: string;
    };
    potentialDuplicate: { isDuplicate: boolean; existingTransactionCode?: string; reason?: string };
    requiresHumanConfirmation: true;
  }>
> {
  let rawText = '';
  const ext = filePath.toLowerCase();

  if (ext.endsWith('.txt') || ext.endsWith('.csv')) {
    rawText = fs.readFileSync(filePath, 'utf8');
  } else if (ext.endsWith('.png') || ext.endsWith('.jpg') || ext.endsWith('.jpeg') || ext.endsWith('.webp')) {
    try {
      const worker = await createWorker('eng');
      const ret = await worker.recognize(filePath);
      rawText = ret.data.text || '';
      await worker.terminate();
    } catch {
      rawText = '';
    }
  }

  // Parse invoice fields via regex heuristics
  const invMatch = rawText.match(/(?:invoice|inv|bill)\s*(?:no|#|number)?[:.\s-]*([A-Z0-9-]{3,20})/i);
  const dateMatch = rawText.match(/(\d{4}-\d{2}-\d{2}|\d{2}[/-]\d{2}[/-]\d{4})/);
  const totalMatch = rawText.match(/(?:total|grand total|amount payable|net amount)[:.\s₹RsINR]*([\d,]+(?:\.\d{1,2})?)/i);
  const taxMatch = rawText.match(/(?:gst|tax|cgst|sgst)[:.\s₹RsINR]*([\d,]+(?:\.\d{1,2})?)/i);
  const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  const vendorName = lines[0]?.slice(0, 60) || 'Unknown Vendor (Review Required)';
  const invoiceNumber = invMatch?.[1] || '';
  const totalRupees = totalMatch ? Number(totalMatch[1].replace(/,/g, '')) : 0;
  const taxRupees = taxMatch ? Number(taxMatch[1].replace(/,/g, '')) : 0;
  const totalAmountPaise = Number.isFinite(totalRupees) ? Math.round(totalRupees * 100) : 0;
  const taxAmountPaise = Number.isFinite(taxRupees) ? Math.round(taxRupees * 100) : 0;

  const lower = rawText.toLowerCase();
  let suggestedCategory = 'Other Expenses';
  if (lower.includes('lift') || lower.includes('elevator')) suggestedCategory = 'Lift Maintenance';
  else if (lower.includes('electric') || lower.includes('torrent') || lower.includes('dgvcl') || lower.includes('kwh')) suggestedCategory = 'Electricity';
  else if (lower.includes('water') || lower.includes('tanker')) suggestedCategory = 'Water Supply';
  else if (lower.includes('plumb')) suggestedCategory = 'Plumbing';
  else if (lower.includes('clean')) suggestedCategory = 'Cleaning';
  else if (lower.includes('security')) suggestedCategory = 'Security';

  const duplicateByHashOrInv = await Expense.findOne({
    societyId,
    $or: [
      ...(fileHash ? [{ fileHash }] : []),
      ...(invoiceNumber ? [{ invoiceNumber }] : []),
    ],
  }).lean();

  return {
    provider: 'RULE_BASED',
    fallbackUsed: !rawText,
    data: {
      rawText: rawText.slice(0, 2000),
      extracted: {
        vendorName,
        invoiceNumber,
        invoiceDate: dateMatch?.[1] || new Date().toISOString().slice(0, 10),
        taxAmountPaise,
        totalAmountPaise,
        suggestedCategory,
      },
      potentialDuplicate: duplicateByHashOrInv
        ? {
            isDuplicate: true,
            existingTransactionCode: duplicateByHashOrInv.transactionCode,
            reason: duplicateByHashOrInv.fileHash === fileHash ? 'Exact bill file hash already uploaded' : 'Matching invoice number already recorded',
          }
        : { isDuplicate: false },
      requiresHumanConfirmation: true,
    },
  };
}

export async function analyzeExpenses(societyId: string, wingId?: string) {
  const societyObjId = new mongoose.Types.ObjectId(societyId);
  const match: Record<string, unknown> = {
    societyId: societyObjId,
    approvalStatus: { $in: ['APPROVED', 'PAID'] },
  };
  if (wingId) match.wingId = new mongoose.Types.ObjectId(wingId);

  const now = new Date();
  const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const prevMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);

  const [thisMonthExpenses, prevMonthExpenses, categoryTotals] = await Promise.all([
    Expense.find({ ...match, expenseDate: { $gte: thisMonthStart } }).lean(),
    Expense.find({ ...match, expenseDate: { $gte: prevMonthStart, $lt: thisMonthStart } }).lean(),
    Expense.aggregate([
      { $match: match },
      {
        $group: {
          _id: { category: '$category', month: { $dateToString: { format: '%Y-%m', date: '$expenseDate' } } },
          totalPaise: { $sum: '$amountPaise' },
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const thisTotal = thisMonthExpenses.reduce((a, e) => a + e.amountPaise, 0);
  const prevTotal = prevMonthExpenses.reduce((a, e) => a + e.amountPaise, 0);
  const changePercent = prevTotal > 0 ? Number((((thisTotal - prevTotal) / prevTotal) * 100).toFixed(1)) : null;

  const observations: string[] = [];
  if (changePercent !== null) {
    observations.push(
      changePercent >= 0
        ? `Total approved expenses increased by ${changePercent}% compared with the previous month (${formatINR(prevTotal)} -> ${formatINR(thisTotal)}).`
        : `Total approved expenses decreased by ${Math.abs(changePercent)}% compared with the previous month (${formatINR(prevTotal)} -> ${formatINR(thisTotal)}).`
    );
  }

  // Category-level spike check
  const thisCatMap = new Map<string, number>();
  const prevCatMap = new Map<string, number>();
  for (const e of thisMonthExpenses) thisCatMap.set(e.category, (thisCatMap.get(e.category) || 0) + e.amountPaise);
  for (const e of prevMonthExpenses) prevCatMap.set(e.category, (prevCatMap.get(e.category) || 0) + e.amountPaise);

  for (const [cat, curVal] of thisCatMap.entries()) {
    const prevVal = prevCatMap.get(cat) || 0;
    if (prevVal > 0 && curVal > prevVal * 1.15) {
      const pct = (((curVal - prevVal) / prevVal) * 100).toFixed(1);
      observations.push(`${cat} expenses increased by ${pct}% compared with the previous month.`);
    }
  }

  return {
    factualMetrics: {
      currentMonthTotalPaise: thisTotal,
      previousMonthTotalPaise: prevTotal,
      monthOverMonthChangePercent: changePercent,
      monthlyCategoryBreakdown: categoryTotals,
    },
    interpretations: observations.length ? observations : ['Insufficient prior-month contrast or expenses are within normal historical variance.'],
    disclaimer: 'Factual calculations are derived from verified MongoDB expense records; interpretations are statistical observations, not allegations.',
  };
}

export async function forecastBudget(societyId: string, wingId?: string) {
  const societyObjId = new mongoose.Types.ObjectId(societyId);
  const match: Record<string, unknown> = {
    societyId: societyObjId,
    approvalStatus: { $in: ['APPROVED', 'PAID'] },
  };
  if (wingId) match.wingId = new mongoose.Types.ObjectId(wingId);

  const monthlyTotals = await Expense.aggregate([
    { $match: match },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m', date: '$expenseDate' } },
        totalPaise: { $sum: '$amountPaise' },
      },
    },
    { $sort: { _id: 1 } },
  ]);

  if (monthlyTotals.length < 3) {
    return {
      insufficientData: true,
      monthsAvailable: monthlyTotals.length,
      message: `At least 3 months of historical expense records are required for statistical forecasting (currently ${monthlyTotals.length} month(s) found).`,
      historicalMonths: monthlyTotals,
    };
  }

  const values = monthlyTotals.map((m) => m.totalPaise as number);
  const avg = Math.round(values.reduce((a, b) => a + b, 0) / values.length);
  const recent3 = values.slice(-3);
  const weightedAvg = Math.round((recent3[0] * 1 + recent3[1] * 2 + recent3[2] * 3) / 6);
  const variance = values.reduce((acc, v) => acc + Math.pow(v - avg, 2), 0) / values.length;
  const stdDev = Math.round(Math.sqrt(variance));

  return {
    insufficientData: false,
    monthsAnalyzed: values.length,
    historicalMonths: monthlyTotals,
    nextMonthForecastPaise: weightedAvg,
    confidenceBandPaise: {
      low: Math.max(0, weightedAvg - stdDev),
      high: weightedAvg + stdDev,
    },
    projectedAnnualPaise: weightedAvg * 12,
    assumptions: [
      'Weighted moving average over recent 3 months combined with overall historical standard deviation.',
      'Does not account for unscheduled capital projects or sudden utility tariff changes.',
    ],
  };
}

export async function generateMultilingualNotice(instruction: string, noticeType: string) {
  const llm = await callOptionalLlm(
    'Generate a formal residential society notice in JSON with keys en, gu, hi, each having title and body. Keep it polite, clear, and accurate.',
    `Notice Type: ${noticeType}\nInstruction: ${instruction}`
  );
  if (llm) {
    try {
      const cleaned = llm.text.replace(/```json|```/g, '').trim();
      const parsed = JSON.parse(cleaned);
      if (parsed.en && parsed.gu && parsed.hi) {
        return { provider: llm.provider, fallbackUsed: false, translations: parsed, requiresApprovalBeforePublish: true };
      }
    } catch {
      // fallback
    }
  }

  return {
    provider: 'RULE_BASED',
    fallbackUsed: true,
    requiresApprovalBeforePublish: true,
    translations: {
      en: {
        title: `${noticeType} Notice`,
        body: `Dear Residents,\n\nPlease be informed: ${instruction}\n\nThank you for your cooperation.\n- Society Management Committee`,
      },
      gu: {
        title: `${noticeType} સૂચના`,
        body: `પ્રિય રહેવાસીઓ,\n\nજણાવવાનું કે: ${instruction}\n\nસહકાર બદલ આભાર.\n- સોસાયટી મેનેજમેન્ટ કમિટી`,
      },
      hi: {
        title: `${noticeType} सूचना`,
        body: `प्रिय निवासियों,\n\nसूचित किया जाता है कि: ${instruction}\n\nसहयोग के लिए धन्यवाद।\n- सोसायटी प्रबंधन समिति`,
      },
    },
  };
}

export async function summarizeMeeting(notesText: string) {
  const llm = await callOptionalLlm(
    'Summarize the meeting notes into JSON with keys: summary (string), decisions (string[]), actionItems (array of {title, assigneeHint, deadlineHint}).',
    notesText
  );
  if (llm) {
    try {
      const parsed = JSON.parse(llm.text.replace(/```json|```/g, '').trim());
      return { provider: llm.provider, fallbackUsed: false, ...parsed, requiresApprovalBeforePublish: true };
    } catch {
      // fallback
    }
  }

  const lines = notesText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const decisions = lines.filter((l) => /decid|approv|resolv|agree/i.test(l));
  const actionItems = lines
    .filter((l) => /action|todo|assign|by\s+\w+|follow/i.test(l))
    .map((l) => ({ title: l, assigneeHint: 'Wing/Committee Member', deadlineHint: 'Next 7 days' }));

  return {
    provider: 'RULE_BASED',
    fallbackUsed: true,
    requiresApprovalBeforePublish: true,
    summary: lines.slice(0, 4).join(' '),
    decisions: decisions.length ? decisions : ['Reviewed agenda items and noted member feedback.'],
    actionItems: actionItems.length ? actionItems : [{ title: 'Circulate draft minutes to committee', assigneeHint: 'Secretary / President', deadlineHint: '3 days' }],
  };
}

export async function recommendWorkers(societyId: string, serviceCategory: string, wingCode?: string) {
  const workers = await Worker.find({
    societyId,
    isActive: true,
    ...(serviceCategory ? { serviceCategory } : {}),
  })
    .sort({ ratingAverage: -1, baseServiceChargePaise: 1 })
    .limit(5)
    .lean();

  return workers.map((w) => {
    const reasons: string[] = [];
    if (w.availability === 'AVAILABLE') reasons.push('Currently available');
    if (w.ratingAverage >= 4.5) reasons.push(`High service rating (${w.ratingAverage}/5)`);
    if (wingCode && w.serviceAreas.includes(wingCode)) reasons.push(`Covers ${wingCode}`);
    if (w.amcExpirationDate && new Date(w.amcExpirationDate) > new Date()) reasons.push('Active AMC contract');
    return {
      worker: w,
      explanation: reasons.length ? reasons.join(' • ') : 'Matches requested service category',
      requiresHumanConfirmation: true,
    };
  });
}

export async function generateEventPlan(title: string, estimatedGuests: number, budgetINR: number) {
  return {
    eventTitle: title,
    estimatedGuests,
    budgetINR,
    schedule: [
      { time: '05:00 PM', activity: 'Venue setup, sound check, and volunteer briefing' },
      { time: '06:30 PM', activity: 'Resident arrival and welcome' },
      { time: '07:00 PM', activity: `Main program: ${title}` },
      { time: '09:00 PM', activity: 'Refreshments and community dinner' },
      { time: '10:00 PM', activity: 'Clean-up and facility handover' },
    ],
    budgetBreakdown: [
      { item: 'Decoration & Lighting', percent: 25, amountINR: Math.round(budgetINR * 0.25) },
      { item: 'Sound & Stage', percent: 20, amountINR: Math.round(budgetINR * 0.2) },
      { item: 'Refreshments / Catering', percent: 40, amountINR: Math.round(budgetINR * 0.4) },
      { item: 'Contingency & Cleaning', percent: 15, amountINR: Math.round(budgetINR * 0.15) },
    ],
    checklist: ['Confirm venue booking', 'Publish multilingual notice', 'Assign Wing volunteers', 'Arrange security & parking marshals'],
  };
}

export async function smartSearch(auth: AuthContext, query: string) {
  const q = query.trim();
  const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const societyObjId = new mongoose.Types.ObjectId(auth.societyId);

  const wingScope = auth.role !== ROLES.MAIN_PRESIDENT && auth.wingId ? { wingId: auth.wingId } : {};

  const [expenses, complaints, meetings, announcements, assets] = await Promise.all([
    Expense.find({ societyId: societyObjId, ...wingScope, $or: [{ title: regex }, { category: regex }, { description: regex }] })
      .limit(5)
      .lean(),
    Complaint.find({
      societyId: societyObjId,
      ...(auth.role === ROLES.FLAT_MEMBER ? { reportedBy: auth.userId } : wingScope),
      $or: [{ title: regex }, { category: regex }, { description: regex }],
    })
      .limit(5)
      .lean(),
    Meeting.find({ societyId: societyObjId, $or: [{ title: regex }, { minutesText: regex }] }).limit(5).lean(),
    Announcement.find({ societyId: societyObjId, $or: [{ title: regex }, { body: regex }] }).limit(5).lean(),
    Asset.find({ societyId: societyObjId, ...wingScope, $or: [{ name: regex }, { assetType: regex }] }).limit(5).lean(),
  ]);

  return { expenses, complaints, meetings, announcements, assets };
}
