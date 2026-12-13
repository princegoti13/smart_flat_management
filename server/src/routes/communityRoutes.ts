import { Router } from 'express';
import { z } from 'zod';
import { assertSocietyAccess, assertWingAccess, authenticate, requireRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { Announcement } from '../models/Announcement.js';
import { Event } from '../models/Event.js';
import { Meeting } from '../models/Meeting.js';
import { Membership } from '../models/Membership.js';
import { Notification } from '../models/Notification.js';
import { Poll, Vote } from '../models/Poll.js';
import { recordAuditLog } from '../services/auditService.js';
import { notifyUsers } from '../services/notificationService.js';
import { emitToRoom } from '../sockets/socketServer.js';
import { ROLES } from '../utils/constants.js';
import { AppError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';

export const eventRouter = Router();
export const meetingRouter = Router();
export const pollRouter = Router();
export const announcementRouter = Router();
export const notificationRouter = Router();

eventRouter.use(authenticate);
meetingRouter.use(authenticate);
pollRouter.use(authenticate);
announcementRouter.use(authenticate);
notificationRouter.use(authenticate);

// --- EVENTS ---
eventRouter.get('/', async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = { societyId: req.auth!.societyId };
    if (req.auth!.role !== ROLES.MAIN_PRESIDENT && req.auth!.wingId) {
      filter.$or = [{ scope: 'SOCIETY' }, { wingId: req.auth!.wingId }];
    }
    const events = await Event.find(filter).populate('wingId', 'name code').sort({ startDate: 1 }).lean();
    sendSuccess(res, events);
  } catch (err) {
    next(err);
  }
});

eventRouter.post(
  '/',
  requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT),
  validateBody(
    z.object({
      title: z.string().min(3),
      description: z.string().min(5),
      category: z.string().default('Cultural'),
      startDate: z.string(),
      endDate: z.string(),
      venue: z.string().min(2),
      budgetPaise: z.number().int().min(0).default(0),
      contributionAmountPaise: z.number().int().min(0).default(0),
      scope: z.enum(['SOCIETY', 'WING']).default('SOCIETY'),
    })
  ),
  async (req, res, next) => {
    try {
      const scope = req.auth!.role === ROLES.WING_PRESIDENT ? 'WING' : req.body.scope;
      const wingId = scope === 'WING' ? req.auth!.wingId : undefined;
      const event = await Event.create({
        ...req.body,
        societyId: req.auth!.societyId,
        wingId,
        scope,
        startDate: new Date(req.body.startDate),
        endDate: new Date(req.body.endDate),
        createdBy: req.auth!.userId,
      });
      emitToRoom(`society:${req.auth!.societyId}`, 'event:created', event);
      sendSuccess(res, event, 'Event created', 201);
    } catch (err) {
      next(err);
    }
  }
);

eventRouter.post(
  '/:id/register',
  validateBody(z.object({ guestsCount: z.number().int().min(1).max(15).default(1) })),
  async (req, res, next) => {
    try {
      const event = await Event.findById(req.params.id);
      if (!event) throw new NotFoundError('Event');
      assertSocietyAccess(req, event.societyId);
      if (event.scope === 'WING') assertWingAccess(req, event.wingId);

      const exists = event.registrations.some((r) => r.userId.toString() === req.auth!.userId);
      if (exists) throw new ConflictError('You are already registered for this event');

      event.registrations.push({
        userId: req.auth!.userId as any,
        flatId: req.auth!.flatId as any,
        guestsCount: req.body.guestsCount,
        attended: false,
        paidContribution: event.contributionAmountPaise === 0,
        registeredAt: new Date(),
      });
      await event.save();
      sendSuccess(res, event, 'Registered for event');
    } catch (err) {
      next(err);
    }
  }
);

// --- MEETINGS ---
meetingRouter.get('/', async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = { societyId: req.auth!.societyId };
    if (req.auth!.role === ROLES.FLAT_MEMBER) {
      filter.$or = [{ scope: 'SOCIETY_GENERAL' }, ...(req.auth!.wingId ? [{ wingId: req.auth!.wingId, scope: 'WING_MEMBERS' }] : [])];
    } else if (req.auth!.role === ROLES.WING_PRESIDENT) {
      filter.$or = [{ scope: { $in: ['SOCIETY_GENERAL', 'WING_PRESIDENTS'] } }, ...(req.auth!.wingId ? [{ wingId: req.auth!.wingId }] : [])];
    }
    const meetings = await Meeting.find(filter).populate('wingId', 'name code').sort({ scheduledAt: -1 }).lean();
    sendSuccess(res, meetings);
  } catch (err) {
    next(err);
  }
});

meetingRouter.post(
  '/',
  requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT),
  validateBody(
    z.object({
      scope: z.enum(['SOCIETY_GENERAL', 'WING_PRESIDENTS', 'WING_MEMBERS']).default('SOCIETY_GENERAL'),
      title: z.string().min(3),
      agenda: z.array(z.string()).default([]),
      scheduledAt: z.string(),
      location: z.string().min(2),
      onlineMeetingLink: z.string().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const scope = req.auth!.role === ROLES.WING_PRESIDENT ? 'WING_MEMBERS' : req.body.scope;
      const meeting = await Meeting.create({
        ...req.body,
        scope,
        societyId: req.auth!.societyId,
        wingId: scope === 'WING_MEMBERS' ? req.auth!.wingId : undefined,
        scheduledAt: new Date(req.body.scheduledAt),
        createdBy: req.auth!.userId,
      });
      emitToRoom(`society:${req.auth!.societyId}`, 'meeting:scheduled', meeting);
      sendSuccess(res, meeting, 'Meeting scheduled', 201);
    } catch (err) {
      next(err);
    }
  }
);

meetingRouter.patch(
  '/:id/minutes',
  requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT),
  validateBody(
    z.object({
      minutesText: z.string().min(5),
      aiSummary: z.string().optional(),
      decisions: z.array(z.string()).default([]),
      minutesPublished: z.boolean().default(false),
    })
  ),
  async (req, res, next) => {
    try {
      const meeting = await Meeting.findById(req.params.id);
      if (!meeting) throw new NotFoundError('Meeting');
      assertSocietyAccess(req, meeting.societyId);
      assertWingAccess(req, meeting.wingId);
      Object.assign(meeting, req.body, { status: 'COMPLETED', updatedBy: req.auth!.userId });
      await meeting.save();
      sendSuccess(res, meeting, 'Meeting minutes updated');
    } catch (err) {
      next(err);
    }
  }
);

// --- POLLS & VOTING ---
pollRouter.get('/', async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = { societyId: req.auth!.societyId };
    if (req.auth!.role !== ROLES.MAIN_PRESIDENT && req.auth!.wingId) {
      filter.$or = [{ scope: 'SOCIETY' }, { wingId: req.auth!.wingId }];
    }
    const polls = await Poll.find(filter).sort({ createdAt: -1 }).lean();
    const pollIds = polls.map((p) => p._id);
    const votes = await Vote.find({ pollId: { $in: pollIds } }).lean();

    const enriched = polls.map((p) => {
      const pVotes = votes.filter((v) => v.pollId.toString() === p._id.toString());
      const counts = p.options.map((opt) => ({
        ...opt,
        votes: pVotes.filter((v) => v.optionId === opt.id).length,
      }));
      const myVote = pVotes.find(
        (v) => v.userId.toString() === req.auth!.userId || (p.eligibleVoterRule === 'ONE_PER_FLAT' && req.auth!.flatId && v.flatId?.toString() === req.auth!.flatId)
      );
      return { ...p, totalVotes: pVotes.length, results: counts, hasVoted: Boolean(myVote) };
    });

    sendSuccess(res, enriched);
  } catch (err) {
    next(err);
  }
});

pollRouter.post(
  '/',
  requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT),
  validateBody(
    z.object({
      scope: z.enum(['SOCIETY', 'WING']).default('SOCIETY'),
      pollKind: z.enum(['INFORMAL_POLL', 'FORMAL_RESOLUTION']).default('INFORMAL_POLL'),
      title: z.string().min(3),
      description: z.string().min(5),
      options: z.array(z.string().min(1)).min(2),
      eligibleVoterRule: z.enum(['ALL_MEMBERS', 'OWNERS_ONLY', 'ONE_PER_FLAT']).default('ONE_PER_FLAT'),
      isAnonymous: z.boolean().default(false),
      endDate: z.string(),
    })
  ),
  async (req, res, next) => {
    try {
      const scope = req.auth!.role === ROLES.WING_PRESIDENT ? 'WING' : req.body.scope;
      const poll = await Poll.create({
        societyId: req.auth!.societyId,
        wingId: scope === 'WING' ? req.auth!.wingId : undefined,
        scope,
        pollKind: req.body.pollKind,
        title: req.body.title,
        description: req.body.description,
        options: req.body.options.map((label: string, idx: number) => ({ id: `opt_${idx + 1}`, label })),
        eligibleVoterRule: req.body.eligibleVoterRule,
        isAnonymous: req.body.isAnonymous,
        startDate: new Date(),
        endDate: new Date(req.body.endDate),
        createdBy: req.auth!.userId,
      });
      await recordAuditLog({
        societyId: req.auth!.societyId,
        userId: req.auth!.userId,
        action: 'POLL_CREATED',
        resourceType: 'Poll',
        resourceId: poll._id.toString(),
      });
      sendSuccess(res, poll, 'Poll created', 201);
    } catch (err) {
      next(err);
    }
  }
);

pollRouter.post('/:id/vote', validateBody(z.object({ optionId: z.string().min(1) })), async (req, res, next) => {
  try {
    const poll = await Poll.findById(req.params.id);
    if (!poll) throw new NotFoundError('Poll');
    assertSocietyAccess(req, poll.societyId);
    if (poll.scope === 'WING') assertWingAccess(req, poll.wingId);
    if (poll.status !== 'ACTIVE' || poll.endDate < new Date()) {
      throw new AppError('Voting for this poll has closed', 400, 'POLL_CLOSED');
    }
    if (!poll.options.some((o) => o.id === req.body.optionId)) {
      throw new AppError('Invalid poll option', 400, 'INVALID_OPTION');
    }
    if (poll.eligibleVoterRule === 'OWNERS_ONLY' && req.auth!.activeMembership.membershipType !== 'OWNER') {
      throw new ForbiddenError('Only flat owners are eligible to vote on this proposal');
    }

    const voterKey =
      poll.eligibleVoterRule === 'ONE_PER_FLAT' && req.auth!.flatId
        ? `flat:${req.auth!.flatId}`
        : `user:${req.auth!.userId}`;

    const existing = await Vote.findOne({ pollId: poll._id, voterKey });
    if (existing) {
      throw new ConflictError('Duplicate vote rejected: your flat/account has already voted on this poll');
    }

    const vote = await Vote.create({
      societyId: poll.societyId,
      pollId: poll._id,
      userId: req.auth!.userId,
      flatId: req.auth!.flatId,
      voterKey,
      optionId: req.body.optionId,
    });

    emitToRoom(`society:${poll.societyId}`, 'poll:voted', { pollId: poll._id });
    sendSuccess(res, vote, 'Vote recorded', 201);
  } catch (err) {
    next(err);
  }
});

// --- ANNOUNCEMENTS ---
announcementRouter.get('/', async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = { societyId: req.auth!.societyId, isPublished: true };
    if (req.auth!.role !== ROLES.MAIN_PRESIDENT && req.auth!.wingId) {
      filter.$or = [
        { targetAudience: 'ALL_SOCIETY' },
        { wingId: req.auth!.wingId },
        { targetWingIds: req.auth!.wingId },
      ];
    }
    const items = await Announcement.find(filter).populate('wingId', 'name code').sort({ createdAt: -1 }).limit(100).lean();
    sendSuccess(res, items);
  } catch (err) {
    next(err);
  }
});

announcementRouter.post(
  '/',
  requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT),
  validateBody(
    z.object({
      title: z.string().min(3),
      body: z.string().min(5),
      category: z.string().default('General Notice'),
      priority: z.enum(['NORMAL', 'HIGH', 'URGENT']).default('NORMAL'),
      targetAudience: z
        .enum(['ALL_SOCIETY', 'SELECTED_WINGS', 'WING_PRESIDENTS', 'ALL_WING', 'SELECTED_FLATS', 'OWNERS_ONLY', 'TENANTS_ONLY'])
        .default('ALL_SOCIETY'),
      requireAcknowledgment: z.boolean().default(false),
      translations: z.any().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const targetAudience =
        req.auth!.role === ROLES.WING_PRESIDENT && req.body.targetAudience === 'ALL_SOCIETY'
          ? 'ALL_WING'
          : req.body.targetAudience;
      const announcement = await Announcement.create({
        ...req.body,
        targetAudience,
        societyId: req.auth!.societyId,
        wingId: req.auth!.role === ROLES.WING_PRESIDENT ? req.auth!.wingId : undefined,
        createdBy: req.auth!.userId,
      });

      const memberQuery: Record<string, unknown> = { societyId: req.auth!.societyId, status: 'ACTIVE' };
      if (announcement.wingId) memberQuery.wingId = announcement.wingId;
      const recipients = await Membership.find(memberQuery).distinct('userId');

      await notifyUsers({
        societyId: req.auth!.societyId,
        wingId: announcement.wingId?.toString(),
        recipientUserIds: recipients.map((id) => id.toString()),
        title: announcement.title,
        message: announcement.body.slice(0, 140),
        type: 'ANNOUNCEMENT',
      });

      emitToRoom(
        announcement.wingId ? `wing:${announcement.wingId}` : `society:${req.auth!.societyId}`,
        'announcement:new',
        announcement
      );

      await recordAuditLog({
        societyId: req.auth!.societyId,
        userId: req.auth!.userId,
        action: 'ANNOUNCEMENT_PUBLISHED',
        resourceType: 'Announcement',
        resourceId: announcement._id.toString(),
      });

      sendSuccess(res, announcement, 'Announcement published', 201);
    } catch (err) {
      next(err);
    }
  }
);

announcementRouter.post('/:id/acknowledge', async (req, res, next) => {
  try {
    const a = await Announcement.findByIdAndUpdate(
      req.params.id,
      { $addToSet: { readByUserIds: req.auth!.userId, acknowledgedByUserIds: req.auth!.userId } },
      { new: true }
    );
    if (!a) throw new NotFoundError('Announcement');
    sendSuccess(res, a, 'Acknowledged');
  } catch (err) {
    next(err);
  }
});

// --- NOTIFICATIONS ---
notificationRouter.get('/', async (req, res, next) => {
  try {
    const items = await Notification.find({
      societyId: req.auth!.societyId,
      recipientUserId: req.auth!.userId,
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    sendSuccess(res, items);
  } catch (err) {
    next(err);
  }
});

notificationRouter.patch('/:id/read', async (req, res, next) => {
  try {
    const updated = await Notification.findOneAndUpdate(
      { _id: req.params.id, recipientUserId: req.auth!.userId },
      { $set: { isRead: true } },
      { new: true }
    );
    if (!updated) throw new NotFoundError('Notification');
    sendSuccess(res, updated);
  } catch (err) {
    next(err);
  }
});
