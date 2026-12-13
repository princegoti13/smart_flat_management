import crypto from 'crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { assertFlatAccess, assertSocietyAccess, assertWingAccess, authenticate, requireRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { FamilyMember } from '../models/FamilyMember.js';
import { Flat } from '../models/Flat.js';
import { Membership } from '../models/Membership.js';
import { OwnershipRecord } from '../models/OwnershipRecord.js';
import { TenancyRecord } from '../models/TenancyRecord.js';
import { User } from '../models/User.js';
import { recordAuditLog } from '../services/auditService.js';
import { MEMBERSHIP_TYPES, ROLES } from '../utils/constants.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';

export const userRouter = Router();
export const membershipRouter = Router();
export const ownerRouter = Router();
export const tenantRouter = Router();
export const familyRouter = Router();

userRouter.use(authenticate);
membershipRouter.use(authenticate);
ownerRouter.use(authenticate);
tenantRouter.use(authenticate);
familyRouter.use(authenticate);

// --- USER PROFILE ---
userRouter.put(
  '/me',
  validateBody(
    z.object({
      fullName: z.string().min(2).optional(),
      phone: z.string().min(8).optional(),
      language: z.enum(['en', 'gu', 'hi']).optional(),
      emergencyContact: z
        .object({ name: z.string(), phone: z.string(), relation: z.string() })
        .optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const updated = await User.findByIdAndUpdate(req.auth!.userId, { $set: req.body }, { new: true }).lean();
      sendSuccess(res, updated, 'Profile updated');
    } catch (err) {
      next(err);
    }
  }
);

userRouter.get('/directory', async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = { societyId: req.auth!.societyId, status: 'ACTIVE' };
    if (req.auth!.role === ROLES.WING_PRESIDENT && req.auth!.wingId) {
      filter.wingId = req.auth!.wingId;
    } else if (req.auth!.role === ROLES.FLAT_MEMBER) {
      filter.role = { $in: [ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT] };
    }
    const items = await Membership.find(filter)
      .populate('userId', 'fullName email phone')
      .populate('wingId', 'name code')
      .populate('flatId', 'flatNumber')
      .lean();
    sendSuccess(res, items);
  } catch (err) {
    next(err);
  }
});

// --- MEMBERSHIPS & INVITATIONS ---
membershipRouter.get('/', requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT), async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = { societyId: req.auth!.societyId };
    if (req.auth!.role === ROLES.WING_PRESIDENT && req.auth!.wingId) filter.wingId = req.auth!.wingId;
    if (req.query.status) filter.status = req.query.status;
    const list = await Membership.find(filter)
      .populate('userId', 'fullName email phone')
      .populate('wingId', 'name code')
      .populate('flatId', 'flatNumber floorNumber')
      .sort({ createdAt: -1 })
      .lean();
    sendSuccess(res, list);
  } catch (err) {
    next(err);
  }
});

membershipRouter.post(
  '/invite',
  requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT),
  validateBody(
    z.object({
      email: z.string().email(),
      wingId: z.string(),
      flatId: z.string(),
      membershipType: z.enum([MEMBERSHIP_TYPES.OWNER, MEMBERSHIP_TYPES.TENANT, MEMBERSHIP_TYPES.FAMILY_MEMBER]),
      expiresInDays: z.number().int().min(1).max(30).default(7),
    })
  ),
  async (req, res, next) => {
    try {
      assertWingAccess(req, req.body.wingId);
      const flat = await Flat.findById(req.body.flatId);
      if (!flat) throw new NotFoundError('Flat');
      assertSocietyAccess(req, flat.societyId);
      assertWingAccess(req, flat.wingId);

      const invitationToken = crypto.randomBytes(20).toString('hex');
      const membership = await Membership.create({
        societyId: req.auth!.societyId,
        wingId: flat.wingId,
        flatId: flat._id,
        role: ROLES.FLAT_MEMBER,
        membershipType: req.body.membershipType,
        status: 'PENDING',
        invitationEmail: req.body.email.toLowerCase(),
        invitationToken,
        invitationExpiresAt: new Date(Date.now() + req.body.expiresInDays * 86400000),
        createdBy: req.auth!.userId,
      });

      sendSuccess(res, { membership, invitationToken }, 'Member invitation created', 201);
    } catch (err) {
      next(err);
    }
  }
);

membershipRouter.patch(
  '/:id/status',
  requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT),
  validateBody(z.object({ status: z.enum(['ACTIVE', 'INACTIVE', 'REVOKED']), reason: z.string().optional() })),
  async (req, res, next) => {
    try {
      const m = await Membership.findById(req.params.id);
      if (!m) throw new NotFoundError('Membership');
      assertSocietyAccess(req, m.societyId);
      assertWingAccess(req, m.wingId);
      m.status = req.body.status;
      if (req.body.status === 'ACTIVE') {
        m.approvedBy = req.auth!.userId as any;
        m.approvedAt = new Date();
      }
      if (req.body.status === 'REVOKED') {
        m.revokedAt = new Date();
        m.revokedReason = req.body.reason;
      }
      m.updatedBy = req.auth!.userId as any;
      await m.save();
      sendSuccess(res, m, 'Membership status updated');
    } catch (err) {
      next(err);
    }
  }
);

// --- OWNERS ---
ownerRouter.get('/', requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT), async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = { societyId: req.auth!.societyId };
    if (req.auth!.role === ROLES.WING_PRESIDENT && req.auth!.wingId) filter.wingId = req.auth!.wingId;
    if (req.query.flatId) filter.flatId = req.query.flatId;
    if (req.query.currentOnly === 'true') filter.isCurrent = true;
    const records = await OwnershipRecord.find(filter)
      .populate('userId', 'fullName email phone emergencyContact')
      .populate('wingId', 'name code')
      .populate('flatId', 'flatNumber floorNumber flatType')
      .sort({ isCurrent: -1, startDate: -1 })
      .lean();
    sendSuccess(res, records);
  } catch (err) {
    next(err);
  }
});

ownerRouter.post(
  '/register-or-transfer',
  requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT),
  validateBody(
    z.object({
      flatId: z.string(),
      fullName: z.string().min(2),
      email: z.string().email(),
      phone: z.string().min(8),
      password: z.string().min(8).optional(),
      startDate: z.string().optional(),
      transferNotes: z.string().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const flat = await Flat.findById(req.body.flatId);
      if (!flat) throw new NotFoundError('Flat');
      assertSocietyAccess(req, flat.societyId);
      assertWingAccess(req, flat.wingId);

      let user = await User.findOne({ email: req.body.email.toLowerCase() });
      if (!user) {
        const tempPass = req.body.password || crypto.randomBytes(10).toString('hex');
        user = await User.create({
          fullName: req.body.fullName,
          email: req.body.email.toLowerCase(),
          phone: req.body.phone,
          passwordHash: await bcrypt.hash(tempPass, 10),
          isEmailVerified: true,
        });
      }

      // Close previous current ownership record instead of overwriting history
      const prevOwnerId = flat.currentOwnerId;
      await OwnershipRecord.updateMany(
        { flatId: flat._id, isCurrent: true },
        { $set: { isCurrent: false, endDate: new Date(), updatedBy: req.auth!.userId } }
      );
      if (prevOwnerId) {
        await Membership.updateMany(
          { flatId: flat._id, userId: prevOwnerId, membershipType: MEMBERSHIP_TYPES.OWNER, status: 'ACTIVE' },
          { $set: { status: 'INACTIVE', revokedAt: new Date(), revokedReason: 'Ownership transferred' } }
        );
      }

      const ownership = await OwnershipRecord.create({
        societyId: flat.societyId,
        wingId: flat.wingId,
        flatId: flat._id,
        userId: user._id,
        startDate: req.body.startDate ? new Date(req.body.startDate) : new Date(),
        isCurrent: true,
        verificationStatus: 'VERIFIED',
        transferNotes: req.body.transferNotes,
        createdBy: req.auth!.userId,
      });

      await Membership.findOneAndUpdate(
        { societyId: flat.societyId, wingId: flat.wingId, flatId: flat._id, userId: user._id, membershipType: MEMBERSHIP_TYPES.OWNER },
        {
          $set: {
            role: ROLES.FLAT_MEMBER,
            status: 'ACTIVE',
            approvedBy: req.auth!.userId,
            approvedAt: new Date(),
          },
        },
        { upsert: true, new: true }
      );

      flat.currentOwnerId = user._id;
      if (flat.occupancyStatus === 'Vacant') flat.occupancyStatus = 'Owner Occupied';
      await flat.save();

      await recordAuditLog({
        societyId: flat.societyId.toString(),
        wingId: flat.wingId.toString(),
        userId: req.auth!.userId,
        action: prevOwnerId ? 'OWNERSHIP_TRANSFERRED' : 'OWNER_REGISTERED',
        resourceType: 'Flat',
        resourceId: flat._id.toString(),
        details: { newOwnerId: user._id, previousOwnerId: prevOwnerId },
      });

      sendSuccess(res, ownership, 'Ownership recorded', 201);
    } catch (err) {
      next(err);
    }
  }
);

// --- TENANTS ---
tenantRouter.get('/', requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT), async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = { societyId: req.auth!.societyId };
    if (req.auth!.role === ROLES.WING_PRESIDENT && req.auth!.wingId) filter.wingId = req.auth!.wingId;
    if (req.query.flatId) filter.flatId = req.query.flatId;
    const records = await TenancyRecord.find(filter)
      .populate('userId', 'fullName email phone emergencyContact')
      .populate('wingId', 'name code')
      .populate('flatId', 'flatNumber floorNumber')
      .sort({ isCurrent: -1, moveInDate: -1 })
      .lean();
    sendSuccess(res, records);
  } catch (err) {
    next(err);
  }
});

tenantRouter.post(
  '/',
  requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT),
  validateBody(
    z.object({
      flatId: z.string(),
      fullName: z.string().min(2),
      email: z.string().email(),
      phone: z.string().min(8),
      password: z.string().min(8).optional(),
      permanentAddress: z.string().optional(),
      moveInDate: z.string(),
      expectedMoveOutDate: z.string().optional(),
      agreementStartDate: z.string(),
      agreementEndDate: z.string(),
    })
  ),
  async (req, res, next) => {
    try {
      const flat = await Flat.findById(req.body.flatId);
      if (!flat) throw new NotFoundError('Flat');
      assertSocietyAccess(req, flat.societyId);
      assertWingAccess(req, flat.wingId);

      let user = await User.findOne({ email: req.body.email.toLowerCase() });
      if (!user) {
        const tempPass = req.body.password || crypto.randomBytes(10).toString('hex');
        user = await User.create({
          fullName: req.body.fullName,
          email: req.body.email.toLowerCase(),
          phone: req.body.phone,
          passwordHash: await bcrypt.hash(tempPass, 10),
          isEmailVerified: true,
        });
      }

      const tenancy = await TenancyRecord.create({
        societyId: flat.societyId,
        wingId: flat.wingId,
        flatId: flat._id,
        userId: user._id,
        ownerUserId: flat.currentOwnerId,
        permanentAddress: req.body.permanentAddress,
        moveInDate: new Date(req.body.moveInDate),
        expectedMoveOutDate: req.body.expectedMoveOutDate ? new Date(req.body.expectedMoveOutDate) : undefined,
        agreementStartDate: new Date(req.body.agreementStartDate),
        agreementEndDate: new Date(req.body.agreementEndDate),
        isCurrent: true,
        verificationStatus: 'VERIFIED',
        createdBy: req.auth!.userId,
      });

      await Membership.findOneAndUpdate(
        { societyId: flat.societyId, wingId: flat.wingId, flatId: flat._id, userId: user._id, membershipType: MEMBERSHIP_TYPES.TENANT },
        {
          $set: {
            role: ROLES.FLAT_MEMBER,
            status: 'ACTIVE',
            approvedBy: req.auth!.userId,
            approvedAt: new Date(),
          },
        },
        { upsert: true, new: true }
      );

      flat.currentTenantId = user._id;
      flat.occupancyStatus = 'Tenant Occupied';
      await flat.save();

      await recordAuditLog({
        societyId: flat.societyId.toString(),
        wingId: flat.wingId.toString(),
        userId: req.auth!.userId,
        action: 'TENANT_REGISTERED',
        resourceType: 'TenancyRecord',
        resourceId: tenancy._id.toString(),
      });

      sendSuccess(res, tenancy, 'Tenant registered', 201);
    } catch (err) {
      next(err);
    }
  }
);

tenantRouter.post('/:id/move-out', requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT), async (req, res, next) => {
  try {
    const tenancy = await TenancyRecord.findById(req.params.id);
    if (!tenancy) throw new NotFoundError('Tenancy record');
    assertSocietyAccess(req, tenancy.societyId);
    assertWingAccess(req, tenancy.wingId);

    tenancy.isCurrent = false;
    tenancy.moveOutDate = new Date();
    tenancy.updatedBy = req.auth!.userId as any;
    await tenancy.save();

    // Immediately revoke tenant access for this flat
    await Membership.updateMany(
      {
        societyId: tenancy.societyId,
        flatId: tenancy.flatId,
        userId: tenancy.userId,
        membershipType: MEMBERSHIP_TYPES.TENANT,
        status: 'ACTIVE',
      },
      {
        $set: {
          status: 'REVOKED',
          revokedAt: new Date(),
          revokedReason: 'Tenancy move-out completed',
          updatedBy: req.auth!.userId,
        },
      }
    );

    const flat = await Flat.findById(tenancy.flatId);
    if (flat && flat.currentTenantId?.toString() === tenancy.userId.toString()) {
      flat.currentTenantId = undefined;
      flat.occupancyStatus = flat.currentOwnerId ? 'Owner Occupied' : 'Vacant';
      await flat.save();
    }

    await recordAuditLog({
      societyId: tenancy.societyId.toString(),
      wingId: tenancy.wingId.toString(),
      userId: req.auth!.userId,
      action: 'TENANT_MOVED_OUT_AND_ACCESS_REVOKED',
      resourceType: 'TenancyRecord',
      resourceId: tenancy._id.toString(),
    });

    sendSuccess(res, tenancy, 'Tenant moved out and access revoked');
  } catch (err) {
    next(err);
  }
});

// --- FAMILY MEMBERS ---
familyRouter.get('/', async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = { societyId: req.auth!.societyId, isActive: true };
    if (req.auth!.role === ROLES.FLAT_MEMBER) {
      if (!req.auth!.flatId) return sendSuccess(res, []);
      filter.flatId = req.auth!.flatId;
    } else if (req.auth!.role === ROLES.WING_PRESIDENT && req.auth!.wingId) {
      filter.wingId = req.auth!.wingId;
    }
    if (req.query.flatId) {
      assertFlatAccess(req, String(req.query.flatId));
      filter.flatId = req.query.flatId;
    }
    const members = await FamilyMember.find(filter).populate('flatId', 'flatNumber').lean();
    sendSuccess(res, members);
  } catch (err) {
    next(err);
  }
});

familyRouter.post(
  '/',
  validateBody(
    z.object({
      flatId: z.string().optional(),
      fullName: z.string().min(2),
      relationship: z.string().min(2),
      phone: z.string().optional(),
      email: z.string().email().optional().or(z.literal('')),
      emergencyContact: z.string().optional(),
      hasAppAccess: z.boolean().optional().default(false),
    })
  ),
  async (req, res, next) => {
    try {
      const targetFlatId = req.body.flatId || req.auth!.flatId;
      if (!targetFlatId) throw new ForbiddenError('Flat identifier required');
      assertFlatAccess(req, targetFlatId);
      const flat = await Flat.findById(targetFlatId);
      if (!flat) throw new NotFoundError('Flat');
      assertSocietyAccess(req, flat.societyId);
      assertWingAccess(req, flat.wingId);

      const member = await FamilyMember.create({
        societyId: flat.societyId,
        wingId: flat.wingId,
        flatId: flat._id,
        primaryResidentId: req.auth!.userId,
        fullName: req.body.fullName,
        relationship: req.body.relationship,
        phone: req.body.phone,
        email: req.body.email || undefined,
        emergencyContact: req.body.emergencyContact,
        hasAppAccess: req.body.hasAppAccess,
        createdBy: req.auth!.userId,
      });

      const activeCount = await FamilyMember.countDocuments({ flatId: flat._id, isActive: true });
      flat.familyMemberCount = activeCount;
      await flat.save();

      sendSuccess(res, member, 'Family member added', 201);
    } catch (err) {
      next(err);
    }
  }
);

familyRouter.delete('/:id', async (req, res, next) => {
  try {
    const member = await FamilyMember.findById(req.params.id);
    if (!member) throw new NotFoundError('Family member');
    assertSocietyAccess(req, member.societyId);
    assertWingAccess(req, member.wingId);
    assertFlatAccess(req, member.flatId);
    member.isActive = false;
    member.updatedBy = req.auth!.userId as any;
    await member.save();
    const activeCount = await FamilyMember.countDocuments({ flatId: member.flatId, isActive: true });
    await Flat.updateOne({ _id: member.flatId }, { $set: { familyMemberCount: activeCount } });
    sendSuccess(res, { removed: true });
  } catch (err) {
    next(err);
  }
});
