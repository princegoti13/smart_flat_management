import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import { z } from 'zod';
import { assertFlatAccess, assertSocietyAccess, assertWingAccess, authenticate, requireRoles } from '../middleware/auth.js';
import { UPLOADS_ROOT, secureUpload } from '../middleware/upload.js';
import { validateBody } from '../middleware/validate.js';
import { DocumentFile, DocumentRequest } from '../models/DocumentFile.js';
import { recordAuditLog } from '../services/auditService.js';
import { ROLES } from '../utils/constants.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';

export const documentRouter = Router();
documentRouter.use(authenticate);

// Secure authenticated file download by storageFileName (prevents public URL exposure & path traversal)
documentRouter.get('/file/:filename', async (req, res, next) => {
  try {
    const safeName = path.basename(req.params.filename);
    const fullPath = path.join(UPLOADS_ROOT, safeName);
    if (!fs.existsSync(fullPath)) {
      throw new NotFoundError('File');
    }

    const docMeta = await DocumentFile.findOne({ storageFileName: safeName, isActive: true }).lean();
    if (docMeta) {
      assertSocietyAccess(req, docMeta.societyId);
      if (docMeta.accessScope === 'PRESIDENTS_ONLY' && req.auth!.role === ROLES.FLAT_MEMBER) {
        throw new ForbiddenError('Restricted administrative document');
      }
      if (docMeta.accessScope === 'WING_ONLY') assertWingAccess(req, docMeta.wingId);
      if (docMeta.accessScope === 'FLAT_PRIVATE') assertFlatAccess(req, docMeta.flatId);

      await recordAuditLog({
        societyId: docMeta.societyId.toString(),
        userId: req.auth!.userId,
        action: 'DOCUMENT_DOWNLOADED',
        resourceType: 'DocumentFile',
        resourceId: docMeta._id.toString(),
      });
    }

    res.sendFile(fullPath);
  } catch (err) {
    next(err);
  }
});

documentRouter.get('/', async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = { societyId: req.auth!.societyId, isActive: true };
    if (req.auth!.role === ROLES.FLAT_MEMBER) {
      filter.$or = [
        { accessScope: 'PUBLIC_SOCIETY' },
        ...(req.auth!.wingId ? [{ accessScope: 'WING_ONLY', wingId: req.auth!.wingId }] : []),
        ...(req.auth!.flatId ? [{ accessScope: 'FLAT_PRIVATE', flatId: req.auth!.flatId }] : []),
      ];
    } else if (req.auth!.role === ROLES.WING_PRESIDENT && req.auth!.wingId) {
      filter.$or = [{ accessScope: 'PUBLIC_SOCIETY' }, { wingId: req.auth!.wingId }];
    }
    if (req.query.category) filter.category = req.query.category;

    const docs = await DocumentFile.find(filter).sort({ createdAt: -1 }).lean();
    sendSuccess(res, docs);
  } catch (err) {
    next(err);
  }
});

documentRouter.post(
  '/',
  secureUpload.single('file'),
  validateBody(
    z.object({
      title: z.string().min(2),
      category: z.enum([
        'Society Registration',
        'Society Rules',
        'Meeting Minutes',
        'Financial Report',
        'Audit Report',
        'Vendor Agreement',
        'AMC Contract',
        'Insurance',
        'Building Document',
        'NOC',
        'Invoice',
        'Receipt',
        'Identity / Tenancy',
        'Other',
      ]),
      accessScope: z.enum(['PUBLIC_SOCIETY', 'WING_ONLY', 'FLAT_PRIVATE', 'PRESIDENTS_ONLY']).default('PRESIDENTS_ONLY'),
      description: z.string().optional(),
      expiresAt: z.string().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      if (!req.file) return sendSuccess(res, null, 'File upload required', 400);
      const accessScope = req.auth!.role === ROLES.FLAT_MEMBER ? 'FLAT_PRIVATE' : req.body.accessScope;
      const doc = await DocumentFile.create({
        societyId: req.auth!.societyId,
        wingId: req.auth!.wingId,
        flatId: req.auth!.flatId,
        ownerUserId: req.auth!.userId,
        title: req.body.title,
        category: req.body.category,
        description: req.body.description,
        storageFileName: req.file.filename,
        originalFileName: req.file.originalname,
        mimeType: req.file.mimetype,
        sizeBytes: req.file.size,
        accessScope,
        expiresAt: req.body.expiresAt ? new Date(req.body.expiresAt) : undefined,
        versionHistory: [
          {
            version: 1,
            storageFileName: req.file.filename,
            uploadedBy: req.auth!.userId as any,
            uploadedAt: new Date(),
          },
        ],
        createdBy: req.auth!.userId,
      });
      sendSuccess(res, doc, 'Document uploaded securely', 201);
    } catch (err) {
      next(err);
    }
  }
);

documentRouter.get('/requests', async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = { societyId: req.auth!.societyId };
    if (req.auth!.role === ROLES.FLAT_MEMBER) filter.requestedBy = req.auth!.userId;
    else if (req.auth!.role === ROLES.WING_PRESIDENT && req.auth!.wingId) filter.wingId = req.auth!.wingId;
    const list = await DocumentRequest.find(filter)
      .populate('requestedBy', 'fullName email')
      .populate('flatId', 'flatNumber')
      .sort({ createdAt: -1 })
      .lean();
    sendSuccess(res, list);
  } catch (err) {
    next(err);
  }
});

documentRouter.post(
  '/requests',
  validateBody(z.object({ documentType: z.string().min(2), purpose: z.string().min(3) })),
  async (req, res, next) => {
    try {
      const reqDoc = await DocumentRequest.create({
        societyId: req.auth!.societyId,
        wingId: req.auth!.wingId,
        flatId: req.auth!.flatId,
        requestedBy: req.auth!.userId,
        documentType: req.body.documentType,
        purpose: req.body.purpose,
      });
      sendSuccess(res, reqDoc, 'Document request submitted', 201);
    } catch (err) {
      next(err);
    }
  }
);

documentRouter.patch(
  '/requests/:id',
  requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT),
  validateBody(z.object({ status: z.enum(['APPROVED', 'REJECTED', 'ISSUED']), reviewNotes: z.string().optional() })),
  async (req, res, next) => {
    try {
      const docReq = await DocumentRequest.findById(req.params.id);
      if (!docReq) throw new NotFoundError('Document request');
      assertSocietyAccess(req, docReq.societyId);
      docReq.status = req.body.status;
      docReq.reviewNotes = req.body.reviewNotes;
      docReq.reviewedBy = req.auth!.userId as any;
      await docReq.save();
      sendSuccess(res, docReq, 'Document request updated');
    } catch (err) {
      next(err);
    }
  }
);
