import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { env } from '../config/env.js';
import { Amenity } from '../models/Amenity.js';
import { Complaint } from '../models/Complaint.js';
import { DocumentFile } from '../models/DocumentFile.js';
import { Expense } from '../models/Expense.js';
import { FinancialAccount } from '../models/FinancialAccount.js';
import { Flat } from '../models/Flat.js';
import { Floor } from '../models/Floor.js';
import { MaintenanceInvoice } from '../models/MaintenanceInvoice.js';
import { Membership } from '../models/Membership.js';
import { ParkingSlot } from '../models/Parking.js';
import { Payment } from '../models/Payment.js';
import { Society } from '../models/Society.js';
import { User } from '../models/User.js';
import { Wing } from '../models/Wing.js';
import { Worker } from '../models/Worker.js';
import { MEMBERSHIP_TYPES, ROLES } from '../utils/constants.js';

const app = createApp();

describe('Finance, Payments, Operations, Smart Features & AI', () => {
  it('covers maintenance duplicates, partial payment, webhooks, expense reversal, private complaints, voting, double booking, QR expiry, and AI fallbacks', async () => {
    const passHash = await bcrypt.hash('Pass1234!', 10);

    const soc = await Society.create({
      name: 'Ops Society',
      code: 'OPS-SOC',
      registrationNumber: 'REG-OPS',
      establishmentYear: 2022,
      address: { line1: 'Main Rd', city: 'Ahmedabad', state: 'GJ', pincode: '380001' },
      contact: { email: 'ops@soc.com', phone: '9000000099' },
      maintenancePolicy: { dueDayOfMonth: 10, gracePeriodDays: 5, lateFeePaise: 10000, allowPartialPayment: true, highValueExpenseApprovalLimitPaise: 1000000 },
    });
    const wing = await Wing.create({ societyId: soc._id, name: 'Wing A', code: 'A', totalFloors: 2, totalFlats: 2 });
    const floor = await Floor.create({ societyId: soc._id, wingId: wing._id, floorNumber: 1, label: 'Floor 1' });
    const flat1 = await Flat.create({ societyId: soc._id, wingId: wing._id, floorId: floor._id, floorNumber: 1, flatNumber: 'A-101', flatType: '2 BHK', carpetAreaSqFt: 1100 });
    const flat2 = await Flat.create({ societyId: soc._id, wingId: wing._id, floorId: floor._id, floorNumber: 1, flatNumber: 'A-102', flatType: '2 BHK', carpetAreaSqFt: 1100 });

    await FinancialAccount.create({ societyId: soc._id, name: 'Society Main', accountType: 'SOCIETY_MAIN', openingBalancePaise: 1000000, currentBalancePaise: 1000000 });
    await FinancialAccount.create({ societyId: soc._id, wingId: wing._id, name: 'Wing A Acc', accountType: 'WING_OPERATING', openingBalancePaise: 500000, currentBalancePaise: 500000 });

    const mp = await User.create({ fullName: 'Main Pres', email: 'mp.ops@test.com', phone: '9111100001', passwordHash: passHash });
    await Membership.create({ userId: mp._id, societyId: soc._id, role: ROLES.MAIN_PRESIDENT, status: 'ACTIVE' });

    const wp = await User.create({ fullName: 'Wing Pres', email: 'wp.ops@test.com', phone: '9111100002', passwordHash: passHash });
    await Membership.create({ userId: wp._id, societyId: soc._id, wingId: wing._id, role: ROLES.WING_PRESIDENT, status: 'ACTIVE' });

    const m1 = await User.create({ fullName: 'Member 1', email: 'm1.ops@test.com', phone: '9111100003', passwordHash: passHash });
    await Membership.create({ userId: m1._id, societyId: soc._id, wingId: wing._id, flatId: flat1._id, role: ROLES.FLAT_MEMBER, membershipType: MEMBERSHIP_TYPES.OWNER, status: 'ACTIVE' });

    const m2 = await User.create({ fullName: 'Member 2', email: 'm2.ops@test.com', phone: '9111100004', passwordHash: passHash });
    await Membership.create({ userId: m2._id, societyId: soc._id, wingId: wing._id, flatId: flat2._id, role: ROLES.FLAT_MEMBER, membershipType: MEMBERSHIP_TYPES.OWNER, status: 'ACTIVE' });

    const mpToken = (await request(app).post('/api/auth/login').send({ email: 'mp.ops@test.com', password: 'Pass1234!' })).body.data.accessToken;
    const wpToken = (await request(app).post('/api/auth/login').send({ email: 'wp.ops@test.com', password: 'Pass1234!' })).body.data.accessToken;
    const m1Token = (await request(app).post('/api/auth/login').send({ email: 'm1.ops@test.com', password: 'Pass1234!' })).body.data.accessToken;
    const m2Token = (await request(app).post('/api/auth/login').send({ email: 'm2.ops@test.com', password: 'Pass1234!' })).body.data.accessToken;

    // 1. Duplicate maintenance invoice prevention
    const gen1 = await request(app).post('/api/invoices/generate').set('Authorization', `Bearer ${mpToken}`).send({ billingPeriod: '2026-12', invoiceType: 'MONTHLY' });
    expect(gen1.status).toBe(201);
    expect(gen1.body.data.createdCount).toBe(2);

    const gen2 = await request(app).post('/api/invoices/generate').set('Authorization', `Bearer ${mpToken}`).send({ billingPeriod: '2026-12', invoiceType: 'MONTHLY' });
    expect(gen2.body.data.createdCount).toBe(0);
    expect(gen2.body.data.skippedDuplicates).toBe(2);

    // 2. Partial maintenance payment
    const inv = await MaintenanceInvoice.findOne({ flatId: flat1._id });
    const partPay = await request(app)
      .post('/api/payments/offline')
      .set('Authorization', `Bearer ${wpToken}`)
      .send({ invoiceId: inv!._id.toString(), amountPaise: 100000, paymentMethod: 'CASH' });
    expect(partPay.status).toBe(201);
    const updatedInv = await MaintenanceInvoice.findById(inv!._id);
    expect(updatedInv!.status).toBe('Partially Paid');

    // 3. Razorpay signature verification failure + duplicate webhook idempotency
    const fakePay = await Payment.create({
      societyId: soc._id,
      wingId: wing._id,
      flatId: flat1._id,
      userId: m1._id,
      purpose: 'MAINTENANCE',
      amountPaise: 150000,
      paymentMethod: 'RAZORPAY_ONLINE',
      provider: 'RAZORPAY',
      razorpayOrderId: 'order_test_123',
      status: 'CREATED',
    });
    const badVerify = await request(app)
      .post('/api/payments/razorpay/verify')
      .set('Authorization', `Bearer ${m1Token}`)
      .send({ paymentId: fakePay._id.toString(), razorpayOrderId: 'order_test_123', razorpayPaymentId: 'pay_1', razorpaySignature: 'invalid' });
    expect(badVerify.status).toBe(400);

    // Webhook signature & idempotency
    env.RAZORPAY_WEBHOOK_SECRET = 'whsec_test_secret';
    const whPayload = { event: 'payment.captured', payload: { payment: { entity: { id: 'pay_wh_1', order_id: 'order_test_123', amount: 150000 } } } };
    const whSig = crypto.createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET).update(JSON.stringify(whPayload)).digest('hex');
    const wh1 = await request(app).post('/api/payments/razorpay/webhook').set('x-razorpay-signature', whSig).set('x-razorpay-event-id', 'evt_1').send(whPayload);
    expect(wh1.status).toBe(200);
    const wh2 = await request(app).post('/api/payments/razorpay/webhook').set('x-razorpay-signature', whSig).set('x-razorpay-event-id', 'evt_1').send(whPayload);
    expect(wh2.body.data.duplicateWebhook).toBe(true);

    // 4. High-value expense independent approval + reversal
    const highExp = await request(app)
      .post('/api/expenses')
      .set('Authorization', `Bearer ${mpToken}`)
      .send({ title: 'Major Lift Overhaul', category: 'Lift Maintenance', amountPaise: 2500000, description: 'Motor replacement' });
    expect(highExp.status).toBe(201);
    expect(highExp.body.data.approvalStatus).toBe('PENDING_APPROVAL');

    // Creator cannot approve their own high-value expense
    const selfApprove = await request(app)
      .post(`/api/approvals/expenses/${highExp.body.data._id}`)
      .set('Authorization', `Bearer ${mpToken}`)
      .send({ decision: 'APPROVED' });
    expect(selfApprove.status).toBe(403);

    // Wing President creates expense -> Main President approves -> pays -> reverses
    const wpExp = await request(app)
      .post('/api/expenses')
      .set('Authorization', `Bearer ${wpToken}`)
      .send({ title: 'Wing A Painting', category: 'Painting', amountPaise: 200000, description: 'Lobby repaint' });
    const approveRes = await request(app)
      .post(`/api/approvals/expenses/${wpExp.body.data._id}`)
      .set('Authorization', `Bearer ${mpToken}`)
      .send({ decision: 'PAID' });
    expect(approveRes.status).toBe(200);

    const revRes = await request(app)
      .post(`/api/expenses/${wpExp.body.data._id}/reverse`)
      .set('Authorization', `Bearer ${mpToken}`)
      .send({ reason: 'Entered twice by mistake' });
    expect(revRes.status).toBe(201);
    const origCheck = await Expense.findById(wpExp.body.data._id);
    expect(origCheck!.approvalStatus).toBe('REVERSED');

    // 5. Private complaint access & escalation & worker assignment
    const privCmp = await request(app)
      .post('/api/complaints')
      .set('Authorization', `Bearer ${m1Token}`)
      .send({ title: 'Private Noise Issue', description: 'Private dispute', visibility: 'PRIVATE', scopeLevel: 'WING' });
    expect(privCmp.status).toBe(201);

    const m2ReadPriv = await request(app)
      .get(`/api/complaints/${privCmp.body.data._id}`)
      .set('Authorization', `Bearer ${m2Token}`);
    expect(m2ReadPriv.status).toBe(403);

    const escRes = await request(app)
      .patch(`/api/complaints/${privCmp.body.data._id}/status`)
      .set('Authorization', `Bearer ${wpToken}`)
      .send({ status: 'In Progress', message: 'Escalating to Main President', escalateToMainPresident: true });
    expect(escRes.body.data.escalatedToMainPresident).toBe(true);

    const worker = await Worker.create({ societyId: soc._id, fullName: 'Test Tech', serviceCategory: 'Electrician', phone: '9888888888' });
    const woRes = await request(app)
      .post('/api/work-orders')
      .set('Authorization', `Bearer ${wpToken}`)
      .send({ complaintId: privCmp.body.data._id, workerId: worker._id.toString(), title: 'Fix wiring', description: 'Inspect switchboard' });
    expect(woRes.status).toBe(201);
    const cmpAfterWo = await Complaint.findById(privCmp.body.data._id);
    expect(cmpAfterWo!.status).toBe('Assigned');

    // 6. Duplicate voting prevented
    const pollRes = await request(app)
      .post('/api/polls')
      .set('Authorization', `Bearer ${mpToken}`)
      .send({ title: 'Solar Vote', description: 'Install solar?', options: ['Yes', 'No'], eligibleVoterRule: 'ONE_PER_FLAT', endDate: '2027-12-31' });
    const pollId = pollRes.body.data._id;
    const v1 = await request(app).post(`/api/polls/${pollId}/vote`).set('Authorization', `Bearer ${m1Token}`).send({ optionId: 'opt_1' });
    expect(v1.status).toBe(201);
    const v2 = await request(app).post(`/api/polls/${pollId}/vote`).set('Authorization', `Bearer ${m1Token}`).send({ optionId: 'opt_2' });
    expect(v2.status).toBe(409);

    // 7. Unauthorized document download & invalid file upload
    const badUpload = await request(app)
      .post('/api/documents')
      .set('Authorization', `Bearer ${mpToken}`)
      .field('title', 'Bad Script')
      .field('category', 'Other')
      .attach('file', Buffer.from('console.log(1)'), 'malware.js');
    expect(badUpload.status).toBe(400);

    await DocumentFile.create({
      societyId: soc._id,
      title: 'Secret Audit',
      category: 'Audit Report',
      storageFileName: 'secret.txt',
      originalFileName: 'secret.txt',
      mimeType: 'text/plain',
      sizeBytes: 10,
      accessScope: 'PRESIDENTS_ONLY',
      createdBy: mp._id,
    });
    const m1Docs = await request(app).get('/api/documents').set('Authorization', `Bearer ${m1Token}`);
    expect(m1Docs.body.data.some((d: any) => d.title === 'Secret Audit')).toBe(false);

    // 8. Double parking reservation & double amenity booking
    const pSlot = await ParkingSlot.create({ societyId: soc._id, slotNumber: 'V-01', slotType: 'VISITOR' });
    const pk1 = await request(app)
      .post('/api/parking/reservations')
      .set('Authorization', `Bearer ${m1Token}`)
      .send({ slotId: pSlot._id.toString(), guestName: 'Guest 1', vehicleNumber: 'GJ01AA1111', startTime: '2026-12-20T10:00:00Z', endTime: '2026-12-20T14:00:00Z' });
    expect(pk1.status).toBe(201);
    const pk2 = await request(app)
      .post('/api/parking/reservations')
      .set('Authorization', `Bearer ${m2Token}`)
      .send({ slotId: pSlot._id.toString(), guestName: 'Guest 2', vehicleNumber: 'GJ01BB2222', startTime: '2026-12-20T12:00:00Z', endTime: '2026-12-20T15:00:00Z' });
    expect(pk2.status).toBe(409);

    const amenity = await Amenity.create({ societyId: soc._id, name: 'Party Hall', category: 'Party Hall', capacity: 50 });
    const bk1 = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${m1Token}`)
      .send({ amenityId: amenity._id.toString(), bookingDate: '2026-12-25', slotKey: '18:00-20:00', guestsCount: 20 });
    expect(bk1.status).toBe(201);
    const bk2 = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${m2Token}`)
      .send({ amenityId: amenity._id.toString(), bookingDate: '2026-12-25', slotKey: '18:00-20:00', guestsCount: 15 });
    expect(bk2.status).toBe(409);

    // 9. Expired visitor QR pass rejected
    const vis = await request(app)
      .post('/api/visitors')
      .set('Authorization', `Bearer ${m1Token}`)
      .send({ visitorName: 'Past Guest', purpose: 'Delivery', expectedArrival: '2020-01-01T10:00:00Z', validHours: 1 });
    expect(vis.status).toBe(201);
    const visVerify = await request(app)
      .post('/api/visitors/verify-qr')
      .set('Authorization', `Bearer ${wpToken}`)
      .send({ qrToken: vis.body.data.visitor.qrToken, action: 'CHECK_IN' });
    expect(visVerify.status).toBe(410);

    // 10. AI Gujarati classification & Rule-based Assistant & Insufficient-data Forecast
    const gujClassify = await request(app)
      .post('/api/ai/classify-complaint')
      .set('Authorization', `Bearer ${m1Token}`)
      .send({ text: 'અમારી A Wing ની લિફ્ટ સવારથી બંધ છે.' });
    expect(gujClassify.status).toBe(200);
    expect(gujClassify.body.data.data.suggestedCategory).toBe('Lift Problem');
    expect(gujClassify.body.data.data.suggestedWingCode).toBe('A');

    const aiAsk = await request(app)
      .post('/api/ai/assistant')
      .set('Authorization', `Bearer ${m1Token}`)
      .send({ question: 'How much maintenance is pending for my flat?', language: 'en' });
    expect(aiAsk.status).toBe(200);
    expect(aiAsk.body.data.provider).toBe('RULE_BASED');

    const forecastRes = await request(app)
      .get('/api/ai/budget-forecast')
      .set('Authorization', `Bearer ${mpToken}`);
    expect(forecastRes.status).toBe(200);
    expect(forecastRes.body.data.insufficientData).toBe(true);
  });
});
