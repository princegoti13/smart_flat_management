import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { secureUpload } from '../middleware/upload.js';
import { validateBody } from '../middleware/validate.js';
import { Society } from '../models/Society.js';
import { SystemSetting } from '../models/SystemSetting.js';
import { recordAuditLog } from '../services/auditService.js';
import { ROLES } from '../utils/constants.js';
import { NotFoundError } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';

export const societyRouter = Router();
export const settingsRouter = Router();

societyRouter.use(authenticate);

societyRouter.get('/current', async (req, res, next) => {
  try {
    const society = await Society.findById(req.auth!.societyId).lean();
    if (!society) throw new NotFoundError('Society');
    sendSuccess(res, society);
  } catch (err) {
    next(err);
  }
});

societyRouter.put(
  '/current',
  requireRoles(ROLES.MAIN_PRESIDENT),
  validateBody(
    z.object({
      name: z.string().min(2).optional(),
      registrationNumber: z.string().optional(),
      establishmentYear: z.number().int().min(1900).max(2100).optional(),
      address: z
        .object({
          line1: z.string(),
          line2: z.string().optional(),
          city: z.string(),
          state: z.string(),
          pincode: z.string(),
        })
        .optional(),
      contact: z
        .object({
          email: z.string().email(),
          phone: z.string(),
          website: z.string().optional(),
        })
        .optional(),
      bankDisplayInfo: z
        .object({
          bankName: z.string(),
          accountHolderName: z.string(),
          maskedAccountNumber: z.string(),
          ifscCode: z.string(),
          upiId: z.string().optional(),
        })
        .optional(),
      emergencyContacts: z
        .array(z.object({ label: z.string(), phone: z.string(), category: z.string().default('General') }))
        .optional(),
      rules: z.array(z.string()).optional(),
      maintenancePolicy: z
        .object({
          dueDayOfMonth: z.number().int().min(1).max(28),
          gracePeriodDays: z.number().int().min(0),
          lateFeePaise: z.number().int().min(0),
          allowPartialPayment: z.boolean(),
          highValueExpenseApprovalLimitPaise: z.number().int().min(0),
        })
        .optional(),
      financialYearStartMonth: z.number().int().min(1).max(12).optional(),
      waterSchedule: z.string().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const updated = await Society.findByIdAndUpdate(
        req.auth!.societyId,
        { $set: { ...req.body, updatedBy: req.auth!.userId } },
        { new: true, runValidators: true }
      );
      if (!updated) throw new NotFoundError('Society');
      await recordAuditLog({
        societyId: req.auth!.societyId,
        userId: req.auth!.userId,
        action: 'SOCIETY_PROFILE_UPDATED',
        resourceType: 'Society',
        resourceId: updated._id.toString(),
      });
      sendSuccess(res, updated, 'Society profile updated');
    } catch (err) {
      next(err);
    }
  }
);

societyRouter.post('/current/logo', requireRoles(ROLES.MAIN_PRESIDENT), secureUpload.single('logo'), async (req, res, next) => {
  try {
    if (!req.file) return sendSuccess(res, null, 'No file uploaded', 400);
    const updated = await Society.findByIdAndUpdate(
      req.auth!.societyId,
      { $set: { logoUrl: `/api/documents/file/${req.file.filename}`, updatedBy: req.auth!.userId } },
      { new: true }
    );
    sendSuccess(res, updated, 'Society logo updated');
  } catch (err) {
    next(err);
  }
});

settingsRouter.use(authenticate);

settingsRouter.get('/', async (req, res, next) => {
  try {
    const items = await SystemSetting.find({ societyId: req.auth!.societyId }).lean();
    sendSuccess(res, items);
  } catch (err) {
    next(err);
  }
});

settingsRouter.put(
  '/:key',
  requireRoles(ROLES.MAIN_PRESIDENT),
  validateBody(z.object({ value: z.any() })),
  async (req, res, next) => {
    try {
      const updated = await SystemSetting.findOneAndUpdate(
        { societyId: req.auth!.societyId, key: req.params.key },
        { $set: { value: req.body.value, updatedBy: req.auth!.userId } },
        { upsert: true, new: true }
      );
      sendSuccess(res, updated, 'Setting saved');
    } catch (err) {
      next(err);
    }
  }
);
