import crypto from 'crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { assertSocietyAccess, assertWingAccess, authenticate, requireRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { FinancialAccount } from '../models/FinancialAccount.js';
import { Flat } from '../models/Flat.js';
import { Floor } from '../models/Floor.js';
import { Membership } from '../models/Membership.js';
import { RoleAssignmentHistory } from '../models/RoleAssignmentHistory.js';
import { User } from '../models/User.js';
import { Wing } from '../models/Wing.js';
import { recordAuditLog } from '../services/auditService.js';
import { FLAT_TYPES, OCCUPANCY_STATUSES, ROLES } from '../utils/constants.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { parsePagination, sendSuccess } from '../utils/response.js';

export const wingRouter = Router();
export const floorRouter = Router();
export const flatRouter = Router();
export const presidentRouter = Router();

wingRouter.use(authenticate);
floorRouter.use(authenticate);
flatRouter.use(authenticate);
presidentRouter.use(authenticate);

// --- WINGS ---
wingRouter.get('/', async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = { societyId: req.auth!.societyId };
    if (req.query.status) filter.status = req.query.status;
    if (req.auth!.role === ROLES.WING_PRESIDENT && req.auth!.wingId) {
      filter._id = req.auth!.wingId;
    }
    const wings = await Wing.find(filter)
      .populate('assignedPresidentId', 'fullName email phone')
      .sort({ code: 1 })
      .lean();
    sendSuccess(res, wings);
  } catch (err) {
    next(err);
  }
});

wingRouter.get('/:id', async (req, res, next) => {
  try {
    const wing = await Wing.findById(req.params.id).populate('assignedPresidentId', 'fullName email phone').lean();
    if (!wing) throw new NotFoundError('Wing');
    assertSocietyAccess(req, wing.societyId);
    assertWingAccess(req, wing._id);
    sendSuccess(res, wing);
  } catch (err) {
    next(err);
  }
});

wingRouter.post(
  '/',
  requireRoles(ROLES.MAIN_PRESIDENT),
  validateBody(
    z.object({
      name: z.string().min(2),
      code: z.string().min(1).max(10),
      totalFloors: z.number().int().min(1).max(200),
      totalFlats: z.number().int().min(1).max(2000),
      contactEmail: z.string().email().optional().or(z.literal('')),
      contactPhone: z.string().optional(),
      autoGenerateStructure: z.boolean().optional().default(true),
    })
  ),
  async (req, res, next) => {
    try {
      const { name, code, totalFloors, totalFlats, contactEmail, contactPhone, autoGenerateStructure } = req.body;
      const wing = await Wing.create({
        societyId: req.auth!.societyId,
        name,
        code: code.toUpperCase(),
        totalFloors,
        totalFlats,
        contactEmail: contactEmail || undefined,
        contactPhone,
        createdBy: req.auth!.userId,
      });

      // Automatically create wing logical workspace: operating financial account & optional floors/flats
      await FinancialAccount.create({
        societyId: req.auth!.societyId,
        wingId: wing._id,
        name: `${wing.name} Operating Account`,
        accountType: 'WING_OPERATING',
        openingBalancePaise: 0,
        currentBalancePaise: 0,
        createdBy: req.auth!.userId,
      });

      if (autoGenerateStructure) {
        const flatsPerFloor = Math.max(1, Math.ceil(totalFlats / totalFloors));
        let createdFlats = 0;
        for (let f = 1; f <= totalFloors; f++) {
          const floor = await Floor.create({
            societyId: req.auth!.societyId,
            wingId: wing._id,
            floorNumber: f,
            label: `Floor ${f}`,
            createdBy: req.auth!.userId,
          });
          for (let unit = 1; unit <= flatsPerFloor && createdFlats < totalFlats; unit++) {
            createdFlats++;
            await Flat.create({
              societyId: req.auth!.societyId,
              wingId: wing._id,
              floorId: floor._id,
              floorNumber: f,
              flatNumber: `${wing.code}-${f}0${unit}`,
              flatType: '2 BHK',
              carpetAreaSqFt: 1050,
              occupancyStatus: 'Vacant',
              createdBy: req.auth!.userId,
            });
          }
        }
      }

      await recordAuditLog({
        societyId: req.auth!.societyId,
        wingId: wing._id.toString(),
        userId: req.auth!.userId,
        action: 'WING_CREATED',
        resourceType: 'Wing',
        resourceId: wing._id.toString(),
        details: { name: wing.name, code: wing.code },
      });

      sendSuccess(res, wing, 'Wing and management workspace created', 201);
    } catch (err) {
      next(err);
    }
  }
);

wingRouter.put(
  '/:id',
  requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT),
  validateBody(
    z.object({
      name: z.string().min(2).optional(),
      totalFloors: z.number().int().min(1).optional(),
      totalFlats: z.number().int().min(1).optional(),
      contactEmail: z.string().email().optional().or(z.literal('')),
      contactPhone: z.string().optional(),
      status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const wing = await Wing.findById(req.params.id);
      if (!wing) throw new NotFoundError('Wing');
      assertSocietyAccess(req, wing.societyId);
      assertWingAccess(req, wing._id);
      if (req.body.status && req.auth!.role !== ROLES.MAIN_PRESIDENT) {
        throw new ForbiddenError('Only Main President can change wing active status');
      }
      Object.assign(wing, req.body, { updatedBy: req.auth!.userId });
      await wing.save();
      sendSuccess(res, wing, 'Wing updated');
    } catch (err) {
      next(err);
    }
  }
);

// --- FLOORS ---
floorRouter.get('/', async (req, res, next) => {
  try {
    const wingId = (req.query.wingId as string) || req.auth!.wingId;
    const filter: Record<string, unknown> = { societyId: req.auth!.societyId, isActive: true };
    if (wingId) {
      assertWingAccess(req, wingId);
      filter.wingId = wingId;
    } else if (req.auth!.role !== ROLES.MAIN_PRESIDENT) {
      filter.wingId = req.auth!.wingId;
    }
    const floors = await Floor.find(filter).sort({ floorNumber: 1 }).lean();
    sendSuccess(res, floors);
  } catch (err) {
    next(err);
  }
});

floorRouter.post(
  '/',
  requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT),
  validateBody(z.object({ wingId: z.string(), floorNumber: z.number().int(), label: z.string().min(1) })),
  async (req, res, next) => {
    try {
      assertWingAccess(req, req.body.wingId);
      const wing = await Wing.findById(req.body.wingId);
      if (!wing) throw new NotFoundError('Wing');
      assertSocietyAccess(req, wing.societyId);
      const floor = await Floor.create({
        societyId: req.auth!.societyId,
        wingId: wing._id,
        floorNumber: req.body.floorNumber,
        label: req.body.label,
        createdBy: req.auth!.userId,
      });
      sendSuccess(res, floor, 'Floor created', 201);
    } catch (err) {
      next(err);
    }
  }
);

// --- FLATS ---
flatRouter.get('/', async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>);
    const filter: Record<string, unknown> = { societyId: req.auth!.societyId, isActive: true };

    if (req.auth!.role === ROLES.WING_PRESIDENT && req.auth!.wingId) {
      filter.wingId = req.auth!.wingId;
    } else if (req.auth!.role === ROLES.FLAT_MEMBER && req.auth!.flatId) {
      filter._id = req.auth!.flatId;
    } else if (req.query.wingId) {
      filter.wingId = req.query.wingId;
    }

    if (req.query.floorNumber) filter.floorNumber = Number(req.query.floorNumber);
    if (req.query.occupancyStatus) filter.occupancyStatus = req.query.occupancyStatus;
    if (req.query.search) {
      filter.flatNumber = new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }

    const [items, total] = await Promise.all([
      Flat.find(filter)
        .populate('wingId', 'name code')
        .populate('currentOwnerId', 'fullName email phone')
        .populate('currentTenantId', 'fullName email phone')
        .sort({ floorNumber: 1, flatNumber: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Flat.countDocuments(filter),
    ]);

    sendSuccess(res, items, 'Flats fetched', 200, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    });
  } catch (err) {
    next(err);
  }
});

flatRouter.get('/:id', async (req, res, next) => {
  try {
    const flat = await Flat.findById(req.params.id)
      .populate('wingId', 'name code')
      .populate('currentOwnerId', 'fullName email phone emergencyContact')
      .populate('currentTenantId', 'fullName email phone')
      .lean();
    if (!flat) throw new NotFoundError('Flat');
    assertSocietyAccess(req, flat.societyId);
    assertWingAccess(req, flat.wingId?._id || flat.wingId);
    if (req.auth!.role === ROLES.FLAT_MEMBER && req.auth!.flatId !== flat._id.toString()) {
      throw new ForbiddenError('Cannot access private details of another flat');
    }
    sendSuccess(res, flat);
  } catch (err) {
    next(err);
  }
});

flatRouter.post(
  '/',
  requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT),
  validateBody(
    z.object({
      wingId: z.string(),
      floorId: z.string(),
      floorNumber: z.number().int(),
      flatNumber: z.string().min(1),
      flatType: z.enum(FLAT_TYPES),
      carpetAreaSqFt: z.number().min(100),
      monthlyMaintenanceOverridePaise: z.number().int().min(0).optional(),
      occupancyStatus: z.enum(OCCUPANCY_STATUSES).optional(),
    })
  ),
  async (req, res, next) => {
    try {
      assertWingAccess(req, req.body.wingId);
      const wing = await Wing.findById(req.body.wingId);
      if (!wing) throw new NotFoundError('Wing');
      assertSocietyAccess(req, wing.societyId);

      const exists = await Flat.findOne({ wingId: wing._id, flatNumber: req.body.flatNumber.toUpperCase() });
      if (exists) throw new ConflictError(`Flat ${req.body.flatNumber} already exists in this wing`);

      const flat = await Flat.create({
        ...req.body,
        flatNumber: req.body.flatNumber.toUpperCase(),
        societyId: req.auth!.societyId,
        createdBy: req.auth!.userId,
      });
      sendSuccess(res, flat, 'Flat created', 201);
    } catch (err) {
      next(err);
    }
  }
);

flatRouter.post(
  '/bulk',
  requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT),
  validateBody(
    z.object({
      wingId: z.string(),
      floorId: z.string(),
      floorNumber: z.number().int(),
      prefix: z.string().min(1),
      count: z.number().int().min(1).max(50),
      flatType: z.enum(FLAT_TYPES),
      carpetAreaSqFt: z.number().min(100),
    })
  ),
  async (req, res, next) => {
    try {
      assertWingAccess(req, req.body.wingId);
      const created = [];
      for (let i = 1; i <= req.body.count; i++) {
        const flatNumber = `${req.body.prefix.toUpperCase()}-${req.body.floorNumber}${String(i).padStart(2, '0')}`;
        const dup = await Flat.findOne({ wingId: req.body.wingId, flatNumber });
        if (!dup) {
          created.push(
            await Flat.create({
              societyId: req.auth!.societyId,
              wingId: req.body.wingId,
              floorId: req.body.floorId,
              floorNumber: req.body.floorNumber,
              flatNumber,
              flatType: req.body.flatType,
              carpetAreaSqFt: req.body.carpetAreaSqFt,
              occupancyStatus: 'Vacant',
              createdBy: req.auth!.userId,
            })
          );
        }
      }
      sendSuccess(res, created, `${created.length} flats created`, 201);
    } catch (err) {
      next(err);
    }
  }
);

flatRouter.put(
  '/:id',
  requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT),
  validateBody(
    z.object({
      flatType: z.enum(FLAT_TYPES).optional(),
      carpetAreaSqFt: z.number().min(100).optional(),
      monthlyMaintenanceOverridePaise: z.number().int().min(0).nullable().optional(),
      occupancyStatus: z.enum(OCCUPANCY_STATUSES).optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const flat = await Flat.findById(req.params.id);
      if (!flat) throw new NotFoundError('Flat');
      assertSocietyAccess(req, flat.societyId);
      assertWingAccess(req, flat.wingId);
      Object.assign(flat, req.body, { updatedBy: req.auth!.userId });
      await flat.save();
      sendSuccess(res, flat, 'Flat updated');
    } catch (err) {
      next(err);
    }
  }
);

// --- WING PRESIDENTS MANAGEMENT ---
presidentRouter.get('/', requireRoles(ROLES.MAIN_PRESIDENT), async (req, res, next) => {
  try {
    const assignments = await Membership.find({
      societyId: req.auth!.societyId,
      role: ROLES.WING_PRESIDENT,
    })
      .populate('userId', 'fullName email phone isActive')
      .populate('wingId', 'name code')
      .sort({ createdAt: -1 })
      .lean();
    const history = await RoleAssignmentHistory.find({ societyId: req.auth!.societyId })
      .populate('userId', 'fullName email')
      .populate('previousUserId', 'fullName email')
      .populate('wingId', 'name code')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    sendSuccess(res, { assignments, history });
  } catch (err) {
    next(err);
  }
});

presidentRouter.post(
  '/assign',
  requireRoles(ROLES.MAIN_PRESIDENT),
  validateBody(
    z.object({
      wingId: z.string(),
      fullName: z.string().min(2),
      email: z.string().email(),
      phone: z.string().min(8),
      password: z.string().min(8).optional(),
      permissions: z.array(z.string()).optional().default([]),
      reason: z.string().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const { wingId, fullName, email, phone, password, permissions, reason } = req.body;
      const wing = await Wing.findById(wingId);
      if (!wing) throw new NotFoundError('Wing');
      assertSocietyAccess(req, wing.societyId);

      let user = await User.findOne({ email: email.toLowerCase() });
      if (!user) {
        const tempPass = password || crypto.randomBytes(12).toString('hex');
        user = await User.create({
          fullName,
          email: email.toLowerCase(),
          phone,
          passwordHash: await bcrypt.hash(tempPass, 10),
          isEmailVerified: true,
        });
      }

      const previousUserId = wing.assignedPresidentId;

      // Immediately revoke previous Wing President permissions for this wing
      if (previousUserId && previousUserId.toString() !== user._id.toString()) {
        await Membership.updateMany(
          { societyId: wing.societyId, wingId: wing._id, role: ROLES.WING_PRESIDENT, status: 'ACTIVE' },
          {
            $set: {
              status: 'REVOKED',
              revokedAt: new Date(),
              revokedReason: reason || 'Replaced by Main President',
              updatedBy: req.auth!.userId,
            },
          }
        );
      }

      const membership = await Membership.findOneAndUpdate(
        { societyId: wing.societyId, wingId: wing._id, userId: user._id, role: ROLES.WING_PRESIDENT },
        {
          $set: {
            status: 'ACTIVE',
            delegatedPermissions: permissions,
            approvedBy: req.auth!.userId,
            approvedAt: new Date(),
            updatedBy: req.auth!.userId,
          },
        },
        { upsert: true, new: true }
      );

      wing.assignedPresidentId = user._id;
      await wing.save();

      await RoleAssignmentHistory.create({
        societyId: wing.societyId,
        wingId: wing._id,
        userId: user._id,
        previousUserId,
        role: ROLES.WING_PRESIDENT,
        action: previousUserId ? 'TRANSFERRED' : 'ASSIGNED',
        permissions,
        reason,
        performedBy: req.auth!.userId,
      });

      await recordAuditLog({
        societyId: wing.societyId.toString(),
        wingId: wing._id.toString(),
        userId: req.auth!.userId,
        action: 'WING_PRESIDENT_ASSIGNED',
        resourceType: 'Wing',
        resourceId: wing._id.toString(),
        details: { newPresidentId: user._id, previousUserId },
      });

      sendSuccess(res, { wing, membership, user: { id: user._id, fullName: user.fullName, email: user.email } }, 'Wing President assigned', 201);
    } catch (err) {
      next(err);
    }
  }
);

presidentRouter.patch(
  '/:membershipId/status',
  requireRoles(ROLES.MAIN_PRESIDENT),
  validateBody(z.object({ status: z.enum(['ACTIVE', 'INACTIVE', 'REVOKED']), permissions: z.array(z.string()).optional() })),
  async (req, res, next) => {
    try {
      const m = await Membership.findById(req.params.membershipId);
      if (!m) throw new NotFoundError('President assignment');
      assertSocietyAccess(req, m.societyId);
      m.status = req.body.status;
      if (req.body.permissions) m.delegatedPermissions = req.body.permissions;
      if (req.body.status === 'REVOKED') m.revokedAt = new Date();
      m.updatedBy = req.auth!.userId as any;
      await m.save();

      if (req.body.status !== 'ACTIVE' && m.wingId) {
        await Wing.updateOne({ _id: m.wingId, assignedPresidentId: m.userId }, { $unset: { assignedPresidentId: 1 } });
      }
      sendSuccess(res, m, 'Wing President status updated');
    } catch (err) {
      next(err);
    }
  }
);
