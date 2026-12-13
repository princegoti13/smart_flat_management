import bcrypt from 'bcryptjs';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { Flat } from '../models/Flat.js';
import { Floor } from '../models/Floor.js';
import { Membership } from '../models/Membership.js';
import { OwnershipRecord } from '../models/OwnershipRecord.js';
import { Society } from '../models/Society.js';
import { User } from '../models/User.js';
import { Wing } from '../models/Wing.js';
import { MEMBERSHIP_TYPES, ROLES } from '../utils/constants.js';

const app = createApp();

describe('Authentication, Isolation, Residents & Flats', () => {
  it('blocks unauthorized public president/admin registration and invalid login', async () => {
    const regRes = await request(app).post('/api/auth/register').send({ email: 'hacker@test.com', password: 'Password1' });
    expect(regRes.status).toBe(403);

    const badLogin = await request(app).post('/api/auth/login').send({ email: 'nobody@test.com', password: 'Password1' });
    expect(badLogin.status).toBe(401);
  });

  it('rejects expired invitations and prevents duplicate registration', async () => {
    const society = await Society.create({
      name: 'Auth Test Society',
      code: 'AUTH-TEST-1',
      registrationNumber: 'REG-001',
      establishmentYear: 2021,
      address: { line1: '1 Road', city: 'Ahmedabad', state: 'GJ', pincode: '380001' },
      contact: { email: 'soc@test.com', phone: '9999999999' },
    });

    await Membership.create({
      societyId: society._id,
      role: ROLES.FLAT_MEMBER,
      membershipType: MEMBERSHIP_TYPES.OWNER,
      status: 'PENDING',
      invitationEmail: 'expired@test.com',
      invitationToken: 'expired-token-123',
      invitationExpiresAt: new Date(Date.now() - 3600000),
    });

    const expRes = await request(app).post('/api/auth/register-invite').send({
      invitationToken: 'expired-token-123',
      fullName: 'Expired User',
      phone: '9876543210',
      password: 'Password1',
    });
    expect(expRes.status).toBe(410);

    await Membership.create({
      societyId: society._id,
      role: ROLES.FLAT_MEMBER,
      membershipType: MEMBERSHIP_TYPES.OWNER,
      status: 'PENDING',
      invitationEmail: 'valid@test.com',
      invitationToken: 'valid-token-123',
      invitationExpiresAt: new Date(Date.now() + 86400000),
    });

    const okRes = await request(app).post('/api/auth/register-invite').send({
      invitationToken: 'valid-token-123',
      fullName: 'Valid User',
      phone: '9876543211',
      password: 'Password1',
    });
    expect(okRes.status).toBe(201);

    await Membership.create({
      societyId: society._id,
      role: ROLES.FLAT_MEMBER,
      membershipType: MEMBERSHIP_TYPES.OWNER,
      status: 'PENDING',
      invitationEmail: 'valid@test.com',
      invitationToken: 'dup-token-123',
      invitationExpiresAt: new Date(Date.now() + 86400000),
    });

    const dupRes = await request(app).post('/api/auth/register-invite').send({
      invitationToken: 'dup-token-123',
      fullName: 'Dup User',
      phone: '9876543211',
      password: 'Password1',
    });
    expect(dupRes.status).toBe(409);
  });

  it('enforces society isolation, wing isolation, flat privacy, duplicate flat rejection, ownership history, and tenant revocation', async () => {
    const passHash = await bcrypt.hash('TestPass123!', 10);

    const socA = await Society.create({
      name: 'Society A',
      code: 'SOC-A',
      registrationNumber: 'REG-A',
      establishmentYear: 2020,
      address: { line1: 'A St', city: 'Ahmedabad', state: 'GJ', pincode: '380001' },
      contact: { email: 'a@soc.com', phone: '9000000001' },
    });
    const socB = await Society.create({
      name: 'Society B',
      code: 'SOC-B',
      registrationNumber: 'REG-B',
      establishmentYear: 2020,
      address: { line1: 'B St', city: 'Surat', state: 'GJ', pincode: '395001' },
      contact: { email: 'b@soc.com', phone: '9000000002' },
    });

    const wingA = await Wing.create({ societyId: socA._id, name: 'Wing A', code: 'A', totalFloors: 2, totalFlats: 4 });
    const wingB = await Wing.create({ societyId: socA._id, name: 'Wing B', code: 'B', totalFloors: 2, totalFlats: 4 });
    const floorA1 = await Floor.create({ societyId: socA._id, wingId: wingA._id, floorNumber: 1, label: 'Floor 1' });
    const floorB1 = await Floor.create({ societyId: socA._id, wingId: wingB._id, floorNumber: 1, label: 'Floor 1' });

    const flatA101 = await Flat.create({
      societyId: socA._id,
      wingId: wingA._id,
      floorId: floorA1._id,
      floorNumber: 1,
      flatNumber: 'A-101',
      flatType: '2 BHK',
      carpetAreaSqFt: 1100,
    });
    const flatB101 = await Flat.create({
      societyId: socA._id,
      wingId: wingB._id,
      floorId: floorB1._id,
      floorNumber: 1,
      flatNumber: 'B-101',
      flatType: '2 BHK',
      carpetAreaSqFt: 1100,
    });

    const wpAUser = await User.create({ fullName: 'WP A', email: 'wpa@test.com', phone: '9111111111', passwordHash: passHash });
    await Membership.create({ userId: wpAUser._id, societyId: socA._id, wingId: wingA._id, role: ROLES.WING_PRESIDENT, status: 'ACTIVE' });

    const memAUser = await User.create({ fullName: 'Mem A', email: 'mema@test.com', phone: '9222222222', passwordHash: passHash });
    await Membership.create({ userId: memAUser._id, societyId: socA._id, wingId: wingA._id, flatId: flatA101._id, role: ROLES.FLAT_MEMBER, membershipType: MEMBERSHIP_TYPES.OWNER, status: 'ACTIVE' });

    const userSocB = await User.create({ fullName: 'User B', email: 'userb@test.com', phone: '9333333333', passwordHash: passHash });
    await Membership.create({ userId: userSocB._id, societyId: socB._id, role: ROLES.MAIN_PRESIDENT, status: 'ACTIVE' });

    // Logins
    const wpLogin = await request(app).post('/api/auth/login').send({ email: 'wpa@test.com', password: 'TestPass123!' });
    const wpToken = wpLogin.body.data.accessToken;

    const memLogin = await request(app).post('/api/auth/login').send({ email: 'mema@test.com', password: 'TestPass123!' });
    const memToken = memLogin.body.data.accessToken;

    const bLogin = await request(app).post('/api/auth/login').send({ email: 'userb@test.com', password: 'TestPass123!' });
    const bToken = bLogin.body.data.accessToken;

    // 1. User from Society B accessing Society A via header -> 403
    const crossSoc = await request(app)
      .get('/api/flats')
      .set('Authorization', `Bearer ${bToken}`)
      .set('x-society-id', socA._id.toString());
    expect(crossSoc.status).toBe(403);

    // 2. Wing President A accessing Wing B flat -> 403
    const crossWing = await request(app)
      .get(`/api/flats/${flatB101._id}`)
      .set('Authorization', `Bearer ${wpToken}`);
    expect(crossWing.status).toBe(403);

    // 3. Flat Member A accessing B-101 -> 403
    const crossFlat = await request(app)
      .get(`/api/flats/${flatB101._id}`)
      .set('Authorization', `Bearer ${memToken}`);
    expect(crossFlat.status).toBe(403);

    // 4. Duplicate flat creation -> 409
    const dupFlat = await request(app)
      .post('/api/flats')
      .set('Authorization', `Bearer ${wpToken}`)
      .send({
        wingId: wingA._id.toString(),
        floorId: floorA1._id.toString(),
        floorNumber: 1,
        flatNumber: 'A-101',
        flatType: '2 BHK',
        carpetAreaSqFt: 1100,
      });
    expect(dupFlat.status).toBe(409);

    // 5. Ownership transfer keeps history
    await request(app)
      .post('/api/owners/register-or-transfer')
      .set('Authorization', `Bearer ${wpToken}`)
      .send({ flatId: flatA101._id.toString(), fullName: 'Owner 1', email: 'owner1@test.com', phone: '9444444441' });
    await request(app)
      .post('/api/owners/register-or-transfer')
      .set('Authorization', `Bearer ${wpToken}`)
      .send({ flatId: flatA101._id.toString(), fullName: 'Owner 2', email: 'owner2@test.com', phone: '9444444442' });

    const hist = await OwnershipRecord.find({ flatId: flatA101._id }).lean();
    expect(hist.length).toBe(2);
    expect(hist.filter((h) => h.isCurrent).length).toBe(1);

    // 6. Tenant registration + move-out revokes access
    const tenRes = await request(app)
      .post('/api/tenants')
      .set('Authorization', `Bearer ${wpToken}`)
      .send({
        flatId: flatA101._id.toString(),
        fullName: 'Tenant One',
        email: 'tenant1@test.com',
        phone: '9555555551',
        password: 'TenantPass1!',
        moveInDate: '2026-01-01',
        agreementStartDate: '2026-01-01',
        agreementEndDate: '2027-01-01',
      });
    expect(tenRes.status).toBe(201);

    const tLogin1 = await request(app).post('/api/auth/login').send({ email: 'tenant1@test.com', password: 'TenantPass1!' });
    expect(tLogin1.status).toBe(200);

    const moveOut = await request(app)
      .post(`/api/tenants/${tenRes.body.data._id}/move-out`)
      .set('Authorization', `Bearer ${wpToken}`);
    expect(moveOut.status).toBe(200);

    const tLogin2 = await request(app).post('/api/auth/login').send({ email: 'tenant1@test.com', password: 'TenantPass1!' });
    expect(tLogin2.status).toBe(403);
  });
});
