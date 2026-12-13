import { Router } from 'express';
import { z } from 'zod';
import { assertSocietyAccess, assertWingAccess, authenticate, requireRoles } from '../middleware/auth.js';
import { secureUpload } from '../middleware/upload.js';
import { validateBody } from '../middleware/validate.js';
import { Asset } from '../models/Asset.js';
import { Complaint } from '../models/Complaint.js';
import { Membership } from '../models/Membership.js';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { WorkOrder } from '../models/WorkOrder.js';
import { Worker } from '../models/Worker.js';
import { classifyComplaint } from '../services/aiService.js';
import { recordAuditLog } from '../services/auditService.js';
import { notifyUsers } from '../services/notificationService.js';
import { emitToRoom } from '../sockets/socketServer.js';
import { COMPLAINT_CATEGORIES, COMPLAINT_STATUSES, ROLES, WORKER_CATEGORIES, WORK_ORDER_STATUSES } from '../utils/constants.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';

export const complaintRouter = Router();
export const workerRouter = Router();
export const workOrderRouter = Router();
export const assetRouter = Router();
export const projectRouter = Router();
export const taskRouter = Router();

complaintRouter.use(authenticate);
workerRouter.use(authenticate);
workOrderRouter.use(authenticate);
assetRouter.use(authenticate);
projectRouter.use(authenticate);
taskRouter.use(authenticate);

// --- COMPLAINTS ---
complaintRouter.get('/', async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = { societyId: req.auth!.societyId };
    if (req.auth!.role === ROLES.FLAT_MEMBER) {
      filter.$or = [
        { reportedBy: req.auth!.userId },
        { visibility: 'SOCIETY' },
        ...(req.auth!.wingId ? [{ wingId: req.auth!.wingId, visibility: 'WING' }] : []),
      ];
    } else if (req.auth!.role === ROLES.WING_PRESIDENT && req.auth!.wingId) {
      filter.$or = [{ wingId: req.auth!.wingId }, { scopeLevel: 'SOCIETY', visibility: { $ne: 'PRIVATE' } }];
    }
    if (req.query.status) filter.status = req.query.status;
    if (req.query.category) filter.category = req.query.category;
    if (req.query.wingId && req.auth!.role === ROLES.MAIN_PRESIDENT) filter.wingId = req.query.wingId;

    const complaints = await Complaint.find(filter)
      .populate('reportedBy', 'fullName email phone')
      .populate('wingId', 'name code')
      .populate('flatId', 'flatNumber')
      .populate('assignedWorkerId', 'fullName serviceCategory phone')
      .sort({ createdAt: -1 })
      .limit(150)
      .lean();
    sendSuccess(res, complaints);
  } catch (err) {
    next(err);
  }
});

complaintRouter.get('/:id', async (req, res, next) => {
  try {
    const c = await Complaint.findById(req.params.id)
      .populate('reportedBy', 'fullName email phone')
      .populate('wingId', 'name code')
      .populate('flatId', 'flatNumber')
      .populate('assignedWorkerId', 'fullName serviceCategory phone')
      .lean();
    if (!c) throw new NotFoundError('Complaint');
    assertSocietyAccess(req, c.societyId);

    if (c.visibility === 'PRIVATE') {
      const isReporter = c.reportedBy?._id?.toString() === req.auth!.userId || c.reportedBy?.toString() === req.auth!.userId;
      const isAuthorizedAdmin =
        req.auth!.role === ROLES.MAIN_PRESIDENT ||
        (req.auth!.role === ROLES.WING_PRESIDENT && c.scopeLevel === 'WING' && c.wingId?._id?.toString() === req.auth!.wingId);
      if (!isReporter && !isAuthorizedAdmin) {
        throw new ForbiddenError('This private complaint is only visible to authorized recipients');
      }
    }
    sendSuccess(res, c);
  } catch (err) {
    next(err);
  }
});

complaintRouter.post(
  '/',
  secureUpload.array('attachments', 3),
  validateBody(
    z.object({
      title: z.string().min(3),
      description: z.string().min(5),
      category: z.enum(COMPLAINT_CATEGORIES).optional(),
      priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'EMERGENCY']).optional(),
      visibility: z.enum(['PRIVATE', 'WING', 'SOCIETY']).default('WING'),
      scopeLevel: z.enum(['WING', 'SOCIETY']).default('WING'),
    })
  ),
  async (req, res, next) => {
    try {
      const ai = await classifyComplaint(req.auth!.societyId, `${req.body.title} ${req.body.description}`, req.auth!.wingId);
      const files = (req.files as Express.Multer.File[] | undefined) || [];
      const attachments = files.map((f) => `/api/documents/file/${f.filename}`);

      const priority = ai.data.isEmergencyRuleTriggered
        ? 'EMERGENCY'
        : req.body.priority || ai.data.suggestedPriority;

      const complaint = await Complaint.create({
        societyId: req.auth!.societyId,
        wingId: req.body.scopeLevel === 'WING' ? req.auth!.wingId : undefined,
        flatId: req.auth!.flatId,
        reportedBy: req.auth!.userId,
        ticketNumber: `CMP-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 90)}`,
        title: req.body.title,
        description: req.body.description,
        category: req.body.category || (ai.data.suggestedCategory as any),
        priority,
        visibility: req.body.visibility,
        scopeLevel: req.body.scopeLevel,
        status: 'Open',
        attachments,
        aiSuggestion: {
          suggestedCategory: ai.data.suggestedCategory,
          suggestedPriority: ai.data.suggestedPriority,
          suggestedWorkerCategory: ai.data.suggestedWorkerCategory,
          isEmergencyRuleTriggered: ai.data.isEmergencyRuleTriggered,
        },
        updates: [{ status: 'Open', message: 'Complaint registered', by: req.auth!.userId as any, at: new Date() }],
        createdBy: req.auth!.userId,
      });

      const adminMemberships = await Membership.find({
        societyId: req.auth!.societyId,
        status: 'ACTIVE',
        $or: [
          { role: ROLES.MAIN_PRESIDENT },
          ...(complaint.wingId ? [{ role: ROLES.WING_PRESIDENT, wingId: complaint.wingId }] : []),
        ],
      }).lean();

      await notifyUsers({
        societyId: req.auth!.societyId,
        wingId: complaint.wingId?.toString(),
        recipientUserIds: adminMemberships.map((m) => m.userId!.toString()),
        title: `New Complaint: ${complaint.title}`,
        message: `Ticket ${complaint.ticketNumber} (${complaint.category}, Priority: ${complaint.priority})`,
        type: complaint.priority === 'EMERGENCY' ? 'EMERGENCY' : 'COMPLAINT',
      });

      emitToRoom(`society:${req.auth!.societyId}`, 'complaint:created', complaint);
      sendSuccess(res, complaint, 'Complaint registered', 201);
    } catch (err) {
      next(err);
    }
  }
);

complaintRouter.patch(
  '/:id/status',
  validateBody(
    z.object({
      status: z.enum(COMPLAINT_STATUSES),
      message: z.string().min(2),
      priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'EMERGENCY']).optional(),
      assignedWorkerId: z.string().optional(),
      escalateToMainPresident: z.boolean().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const c = await Complaint.findById(req.params.id);
      if (!c) throw new NotFoundError('Complaint');
      assertSocietyAccess(req, c.societyId);

      if (req.auth!.role === ROLES.FLAT_MEMBER) {
        if (c.reportedBy.toString() !== req.auth!.userId) throw new ForbiddenError('Not your complaint');
        if (!['Reopened', 'Closed'].includes(req.body.status)) {
          throw new ForbiddenError('Flat members can only confirm closure or reopen resolved complaints');
        }
      } else {
        assertWingAccess(req, c.wingId);
      }

      c.status = req.body.status;
      if (req.body.priority) c.priority = req.body.priority;
      if (req.body.assignedWorkerId) c.assignedWorkerId = req.body.assignedWorkerId as any;
      if (req.body.escalateToMainPresident) {
        c.escalatedToMainPresident = true;
        c.escalatedAt = new Date();
        c.scopeLevel = 'SOCIETY';
      }
      if (req.body.status === 'Resolved') c.resolvedAt = new Date();

      c.updates.push({
        status: req.body.status,
        message: req.body.message,
        by: req.auth!.userId as any,
        at: new Date(),
      });
      c.updatedBy = req.auth!.userId as any;
      await c.save();

      await notifyUsers({
        societyId: c.societyId.toString(),
        wingId: c.wingId?.toString(),
        recipientUserIds: [c.reportedBy.toString()],
        title: `Complaint ${c.ticketNumber} Updated`,
        message: `Status changed to ${c.status}: ${req.body.message}`,
        type: 'COMPLAINT',
      });

      await recordAuditLog({
        societyId: c.societyId.toString(),
        wingId: c.wingId?.toString(),
        userId: req.auth!.userId,
        action: 'COMPLAINT_STATUS_UPDATED',
        resourceType: 'Complaint',
        resourceId: c._id.toString(),
        details: { status: c.status },
      });

      emitToRoom(`society:${c.societyId}`, 'complaint:updated', c);
      sendSuccess(res, c, 'Complaint updated');
    } catch (err) {
      next(err);
    }
  }
);

complaintRouter.post(
  '/:id/feedback',
  validateBody(z.object({ rating: z.number().int().min(1).max(5), feedbackText: z.string().optional() })),
  async (req, res, next) => {
    try {
      const c = await Complaint.findById(req.params.id);
      if (!c) throw new NotFoundError('Complaint');
      assertSocietyAccess(req, c.societyId);
      if (c.reportedBy.toString() !== req.auth!.userId) throw new ForbiddenError('Only reporter can rate');
      c.rating = req.body.rating;
      c.feedbackText = req.body.feedbackText;
      await c.save();
      sendSuccess(res, c, 'Feedback submitted');
    } catch (err) {
      next(err);
    }
  }
);

// --- WORKERS ---
workerRouter.get('/', async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = { societyId: req.auth!.societyId, isActive: true };
    if (req.query.serviceCategory) filter.serviceCategory = req.query.serviceCategory;
    if (req.query.search) {
      filter.$or = [
        { fullName: new RegExp(String(req.query.search), 'i') },
        { companyName: new RegExp(String(req.query.search), 'i') },
      ];
    }
    const workers = await Worker.find(filter).sort({ ratingAverage: -1, fullName: 1 }).lean();
    sendSuccess(res, workers);
  } catch (err) {
    next(err);
  }
});

workerRouter.post(
  '/',
  requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT),
  validateBody(
    z.object({
      wingId: z.string().optional(),
      fullName: z.string().min(2),
      serviceCategory: z.enum(WORKER_CATEGORIES),
      phone: z.string().min(8),
      whatsappNumber: z.string().optional(),
      companyName: z.string().optional(),
      email: z.string().email().optional().or(z.literal('')),
      serviceAreas: z.array(z.string()).default(['All Wings']),
      baseServiceChargePaise: z.number().int().min(0).default(0),
      contractDetails: z.string().optional(),
      amcExpirationDate: z.string().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const wingId = req.auth!.role === ROLES.WING_PRESIDENT ? req.auth!.wingId : req.body.wingId;
      const worker = await Worker.create({
        ...req.body,
        email: req.body.email || undefined,
        amcExpirationDate: req.body.amcExpirationDate ? new Date(req.body.amcExpirationDate) : undefined,
        societyId: req.auth!.societyId,
        wingId,
        createdBy: req.auth!.userId,
      });
      sendSuccess(res, worker, 'Worker added to directory', 201);
    } catch (err) {
      next(err);
    }
  }
);

// --- WORK ORDERS ---
workOrderRouter.get('/', requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT), async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = { societyId: req.auth!.societyId };
    if (req.auth!.role === ROLES.WING_PRESIDENT && req.auth!.wingId) filter.wingId = req.auth!.wingId;
    const orders = await WorkOrder.find(filter)
      .populate('workerId', 'fullName serviceCategory phone')
      .populate('complaintId', 'ticketNumber title')
      .sort({ createdAt: -1 })
      .lean();
    sendSuccess(res, orders);
  } catch (err) {
    next(err);
  }
});

workOrderRouter.post(
  '/',
  requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT),
  validateBody(
    z.object({
      wingId: z.string().optional(),
      complaintId: z.string().optional(),
      assetId: z.string().optional(),
      workerId: z.string(),
      title: z.string().min(3),
      description: z.string().min(3),
      scheduledDate: z.string().optional(),
      estimatedCostPaise: z.number().int().min(0).default(0),
    })
  ),
  async (req, res, next) => {
    try {
      const wingId = req.auth!.role === ROLES.WING_PRESIDENT ? req.auth!.wingId : req.body.wingId;
      if (wingId) assertWingAccess(req, wingId);

      const order = await WorkOrder.create({
        ...req.body,
        societyId: req.auth!.societyId,
        wingId,
        orderNumber: `WO-${Date.now().toString().slice(-6)}`,
        scheduledDate: req.body.scheduledDate ? new Date(req.body.scheduledDate) : undefined,
        status: 'Assigned',
        createdBy: req.auth!.userId,
      });

      if (req.body.complaintId) {
        await Complaint.updateOne(
          { _id: req.body.complaintId, societyId: req.auth!.societyId },
          {
            $set: { status: 'Assigned', assignedWorkerId: req.body.workerId },
            $push: {
              updates: {
                status: 'Assigned',
                message: `Work order ${order.orderNumber} assigned`,
                by: req.auth!.userId,
                at: new Date(),
              },
            },
          }
        );
      }

      sendSuccess(res, order, 'Work order created', 201);
    } catch (err) {
      next(err);
    }
  }
);

workOrderRouter.patch(
  '/:id',
  requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT),
  validateBody(
    z.object({
      status: z.enum(WORK_ORDER_STATUSES),
      actualCostPaise: z.number().int().min(0).optional(),
      qualityRating: z.number().int().min(1).max(5).optional(),
      notes: z.string().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const wo = await WorkOrder.findById(req.params.id);
      if (!wo) throw new NotFoundError('Work order');
      assertSocietyAccess(req, wo.societyId);
      assertWingAccess(req, wo.wingId);

      wo.status = req.body.status;
      if (req.body.actualCostPaise !== undefined) wo.actualCostPaise = req.body.actualCostPaise;
      if (req.body.qualityRating !== undefined) wo.qualityRating = req.body.qualityRating;
      if (req.body.notes !== undefined) wo.notes = req.body.notes;
      if (req.body.status === 'Completed') wo.completedDate = new Date();
      wo.updatedBy = req.auth!.userId as any;
      await wo.save();

      sendSuccess(res, wo, 'Work order updated');
    } catch (err) {
      next(err);
    }
  }
);

// --- ASSETS & METER READINGS ---
assetRouter.get('/', async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = { societyId: req.auth!.societyId, isActive: true };
    if (req.auth!.role === ROLES.WING_PRESIDENT && req.auth!.wingId) {
      filter.$or = [{ wingId: req.auth!.wingId }, { wingId: null }, { wingId: { $exists: false } }];
    }
    const assets = await Asset.find(filter).populate('wingId', 'name code').populate('assignedVendorId', 'fullName phone').lean();
    sendSuccess(res, assets);
  } catch (err) {
    next(err);
  }
});

assetRouter.post(
  '/',
  requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT),
  validateBody(
    z.object({
      wingId: z.string().optional(),
      name: z.string().min(2),
      assetType: z.enum([
        'Lift',
        'Water Pump',
        'Water Tank',
        'Generator',
        'CCTV',
        'Fire Safety',
        'Solar Panel',
        'Common Lighting',
        'Gym Equipment',
        'Swimming Pool Equipment',
        'Security Equipment',
        'Utility Meter',
      ]),
      location: z.string().min(2),
      purchaseCostPaise: z.number().int().min(0).default(0),
      warrantyExpirationDate: z.string().optional(),
      amcExpirationDate: z.string().optional(),
      nextServiceDate: z.string().optional(),
      condition: z.enum(['EXCELLENT', 'GOOD', 'FAIR', 'NEEDS_SERVICE', 'OUT_OF_ORDER']).default('GOOD'),
    })
  ),
  async (req, res, next) => {
    try {
      const wingId = req.auth!.role === ROLES.WING_PRESIDENT ? req.auth!.wingId : req.body.wingId;
      const asset = await Asset.create({
        ...req.body,
        societyId: req.auth!.societyId,
        wingId,
        warrantyExpirationDate: req.body.warrantyExpirationDate ? new Date(req.body.warrantyExpirationDate) : undefined,
        amcExpirationDate: req.body.amcExpirationDate ? new Date(req.body.amcExpirationDate) : undefined,
        nextServiceDate: req.body.nextServiceDate ? new Date(req.body.nextServiceDate) : undefined,
        createdBy: req.auth!.userId,
      });
      sendSuccess(res, asset, 'Asset created', 201);
    } catch (err) {
      next(err);
    }
  }
);

assetRouter.post(
  '/:id/service',
  requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT),
  validateBody(
    z.object({
      description: z.string().min(3),
      costPaise: z.number().int().min(0).default(0),
      vendorName: z.string().optional(),
      nextServiceDate: z.string().optional(),
      condition: z.enum(['EXCELLENT', 'GOOD', 'FAIR', 'NEEDS_SERVICE', 'OUT_OF_ORDER']).default('GOOD'),
    })
  ),
  async (req, res, next) => {
    try {
      const asset = await Asset.findById(req.params.id);
      if (!asset) throw new NotFoundError('Asset');
      assertSocietyAccess(req, asset.societyId);
      assertWingAccess(req, asset.wingId);

      asset.serviceHistory.push({
        serviceDate: new Date(),
        description: req.body.description,
        costPaise: req.body.costPaise,
        vendorName: req.body.vendorName,
        recordedBy: req.auth!.userId as any,
      });
      asset.lastServiceDate = new Date();
      if (req.body.nextServiceDate) asset.nextServiceDate = new Date(req.body.nextServiceDate);
      asset.condition = req.body.condition;
      asset.totalMaintenanceCostPaise += req.body.costPaise;
      await asset.save();
      sendSuccess(res, asset, 'Asset service recorded');
    } catch (err) {
      next(err);
    }
  }
);

assetRouter.post(
  '/:id/meter-reading',
  requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT),
  validateBody(z.object({ value: z.number(), unit: z.string().default('kWh'), source: z.enum(['MANUAL', 'IOT_API']).default('MANUAL') })),
  async (req, res, next) => {
    try {
      const asset = await Asset.findById(req.params.id);
      if (!asset) throw new NotFoundError('Asset');
      assertSocietyAccess(req, asset.societyId);
      asset.meterReadings.push({
        readingDate: new Date(),
        value: req.body.value,
        unit: req.body.unit,
        source: req.body.source,
        recordedBy: req.auth!.userId as any,
      });
      await asset.save();
      sendSuccess(res, asset, 'Meter reading recorded');
    } catch (err) {
      next(err);
    }
  }
);

// --- PROJECTS ---
projectRouter.get('/', async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = { societyId: req.auth!.societyId };
    if (req.auth!.role !== ROLES.MAIN_PRESIDENT && req.auth!.wingId) {
      filter.$or = [{ wingId: req.auth!.wingId }, { wingId: null }, { wingId: { $exists: false } }];
    }
    const projects = await Project.find(filter).populate('wingId', 'name code').sort({ createdAt: -1 }).lean();
    sendSuccess(res, projects);
  } catch (err) {
    next(err);
  }
});

projectRouter.post(
  '/',
  requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT),
  validateBody(
    z.object({
      wingId: z.string().optional(),
      title: z.string().min(3),
      category: z.string().min(2),
      description: z.string().min(5),
      estimatedBudgetPaise: z.number().int().min(0),
    })
  ),
  async (req, res, next) => {
    try {
      const wingId = req.auth!.role === ROLES.WING_PRESIDENT ? req.auth!.wingId : req.body.wingId;
      const project = await Project.create({
        ...req.body,
        societyId: req.auth!.societyId,
        wingId,
        approvalStatus: req.auth!.role === ROLES.MAIN_PRESIDENT ? 'APPROVED' : 'PROPOSED',
        createdBy: req.auth!.userId,
      });
      sendSuccess(res, project, 'Project created', 201);
    } catch (err) {
      next(err);
    }
  }
);

projectRouter.patch(
  '/:id',
  requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT),
  validateBody(
    z.object({
      approvalStatus: z.enum(['PROPOSED', 'VOTING', 'APPROVED', 'IN_PROGRESS', 'COMPLETED', 'REJECTED']).optional(),
      progressPercent: z.number().int().min(0).max(100).optional(),
      actualSpentPaise: z.number().int().min(0).optional(),
      completionReport: z.string().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const project = await Project.findById(req.params.id);
      if (!project) throw new NotFoundError('Project');
      assertSocietyAccess(req, project.societyId);
      assertWingAccess(req, project.wingId);
      if (req.body.approvalStatus === 'APPROVED' && req.auth!.role !== ROLES.MAIN_PRESIDENT) {
        throw new ForbiddenError('Only Main President can approve projects');
      }
      Object.assign(project, req.body, { updatedBy: req.auth!.userId });
      await project.save();
      sendSuccess(res, project, 'Project updated');
    } catch (err) {
      next(err);
    }
  }
);

// --- TASKS ---
taskRouter.get('/', async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = { societyId: req.auth!.societyId };
    if (req.auth!.role === ROLES.WING_PRESIDENT && req.auth!.wingId) {
      filter.$or = [{ wingId: req.auth!.wingId }, { assignedToUserId: req.auth!.userId }];
    } else if (req.auth!.role === ROLES.FLAT_MEMBER) {
      filter.assignedToUserId = req.auth!.userId;
    }
    const tasks = await Task.find(filter).populate('assignedToUserId', 'fullName email').sort({ createdAt: -1 }).lean();
    sendSuccess(res, tasks);
  } catch (err) {
    next(err);
  }
});

taskRouter.post(
  '/',
  requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT),
  validateBody(
    z.object({
      wingId: z.string().optional(),
      title: z.string().min(2),
      description: z.string().optional(),
      taskType: z.enum(['SOCIETY_TASK', 'WING_TASK', 'APPROVAL_REQUEST']).default('SOCIETY_TASK'),
      priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).default('MEDIUM'),
      assignedToUserId: z.string().optional(),
      dueDate: z.string().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const task = await Task.create({
        ...req.body,
        societyId: req.auth!.societyId,
        wingId: req.auth!.role === ROLES.WING_PRESIDENT ? req.auth!.wingId : req.body.wingId,
        dueDate: req.body.dueDate ? new Date(req.body.dueDate) : undefined,
        createdBy: req.auth!.userId,
      });
      sendSuccess(res, task, 'Task created', 201);
    } catch (err) {
      next(err);
    }
  }
);

taskRouter.patch('/:id', validateBody(z.object({ status: z.enum(['PENDING', 'IN_PROGRESS', 'COMPLETED', 'REJECTED']) })), async (req, res, next) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) throw new NotFoundError('Task');
    assertSocietyAccess(req, task.societyId);
    task.status = req.body.status;
    if (req.body.status === 'COMPLETED') task.completedAt = new Date();
    await task.save();
    sendSuccess(res, task, 'Task updated');
  } catch (err) {
    next(err);
  }
});
