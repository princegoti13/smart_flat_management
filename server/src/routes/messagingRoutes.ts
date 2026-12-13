import { Router } from 'express';
import { z } from 'zod';
import { assertSocietyAccess, authenticate } from '../middleware/auth.js';
import { secureUpload } from '../middleware/upload.js';
import { validateBody } from '../middleware/validate.js';
import { Conversation, Message } from '../models/Conversation.js';
import { Membership } from '../models/Membership.js';
import { notifyUsers } from '../services/notificationService.js';
import { emitToRoom } from '../sockets/socketServer.js';
import { ROLES } from '../utils/constants.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';

export const conversationRouter = Router();
export const messageRouter = Router();

conversationRouter.use(authenticate);
messageRouter.use(authenticate);

conversationRouter.get('/', async (req, res, next) => {
  try {
    const conversations = await Conversation.find({
      societyId: req.auth!.societyId,
      participantIds: req.auth!.userId,
      isActive: true,
    })
      .populate('participantIds', 'fullName email')
      .sort({ lastMessageAt: -1, updatedAt: -1 })
      .lean();
    sendSuccess(res, conversations);
  } catch (err) {
    next(err);
  }
});

conversationRouter.post(
  '/',
  validateBody(z.object({ recipientUserId: z.string() })),
  async (req, res, next) => {
    try {
      if (req.body.recipientUserId === req.auth!.userId) {
        throw new ForbiddenError('Cannot start conversation with yourself');
      }

      // Verify recipient belongs to the same society
      const targetMembership = await Membership.findOne({
        societyId: req.auth!.societyId,
        userId: req.body.recipientUserId,
        status: 'ACTIVE',
      });
      if (!targetMembership) {
        throw new NotFoundError('Authorized society recipient');
      }

      let convo = await Conversation.findOne({
        societyId: req.auth!.societyId,
        conversationType: 'DIRECT',
        participantIds: { $all: [req.auth!.userId, req.body.recipientUserId], $size: 2 },
      });

      if (!convo) {
        convo = await Conversation.create({
          societyId: req.auth!.societyId,
          conversationType: 'DIRECT',
          participantIds: [req.auth!.userId, req.body.recipientUserId],
        });
      }

      sendSuccess(res, convo, 'Conversation ready', 201);
    } catch (err) {
      next(err);
    }
  }
);

messageRouter.get('/:conversationId', async (req, res, next) => {
  try {
    const convo = await Conversation.findById(req.params.conversationId);
    if (!convo) throw new NotFoundError('Conversation');
    assertSocietyAccess(req, convo.societyId);
    if (!convo.participantIds.some((p) => p.toString() === req.auth!.userId)) {
      throw new ForbiddenError('You are not a participant of this conversation');
    }

    const messages = await Message.find({ conversationId: convo._id })
      .populate('senderId', 'fullName email')
      .sort({ createdAt: 1 })
      .limit(200)
      .lean();
    sendSuccess(res, messages);
  } catch (err) {
    next(err);
  }
});

messageRouter.post(
  '/:conversationId',
  secureUpload.single('attachment'),
  validateBody(z.object({ text: z.string().optional() })),
  async (req, res, next) => {
    try {
      const convo = await Conversation.findById(req.params.conversationId);
      if (!convo) throw new NotFoundError('Conversation');
      assertSocietyAccess(req, convo.societyId);
      if (!convo.participantIds.some((p) => p.toString() === req.auth!.userId)) {
        throw new ForbiddenError('You are not a participant of this conversation');
      }

      const attachmentUrl = req.file ? `/api/documents/file/${req.file.filename}` : undefined;
      const attachmentType = req.file ? (req.file.mimetype.startsWith('image/') ? 'IMAGE' : 'DOCUMENT') : undefined;

      const msg = await Message.create({
        societyId: convo.societyId,
        conversationId: convo._id,
        senderId: req.auth!.userId,
        text: req.body.text || (req.file ? `Attachment: ${req.file.originalname}` : ''),
        attachmentUrl,
        attachmentType,
        readByUserIds: [req.auth!.userId],
      });

      convo.lastMessageAt = new Date();
      convo.lastMessagePreview = (msg.text || 'Attachment').slice(0, 80);
      await convo.save();

      const populated = await Message.findById(msg._id).populate('senderId', 'fullName email').lean();
      emitToRoom(`conversation:${convo._id}`, 'message:new', populated);

      for (const pId of convo.participantIds) {
        if (pId.toString() !== req.auth!.userId) {
          emitToRoom(`user:${pId.toString()}`, 'message:new', populated);
        }
      }

      sendSuccess(res, populated, 'Message sent', 201);
    } catch (err) {
      next(err);
    }
  }
);

// Emergency SOS Alert
messageRouter.post(
  '/emergency-sos',
  validateBody(z.object({ emergencyType: z.string().min(2), details: z.string().min(3) })),
  async (req, res, next) => {
    try {
      const admins = await Membership.find({
        societyId: req.auth!.societyId,
        status: 'ACTIVE',
        role: { $in: [ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT] },
      }).lean();

      const notifications = await notifyUsers({
        societyId: req.auth!.societyId,
        wingId: req.auth!.wingId,
        recipientUserIds: admins.map((a) => a.userId!.toString()),
        title: `EMERGENCY SOS: ${req.body.emergencyType}`,
        message: `${req.auth!.fullName} triggered SOS: ${req.body.details}. Note: Contact official emergency services (112/100/101/108) immediately.`,
        type: 'EMERGENCY',
        sendEmailFlag: true,
        sendWhatsAppFlag: true,
      });

      emitToRoom(`society:${req.auth!.societyId}`, 'emergency:sos', {
        by: req.auth!.fullName,
        emergencyType: req.body.emergencyType,
        details: req.body.details,
      });

      sendSuccess(res, {
        dispatchedCount: notifications.length,
        channels: notifications[0]?.channels || { inApp: 'SENT' },
        disclaimer: 'This application sends internal society alerts and does NOT replace official emergency services (112 / 100 / 101 / 108).',
      }, 'Emergency alert dispatched', 201);
    } catch (err) {
      next(err);
    }
  }
);
