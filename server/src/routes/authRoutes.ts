import crypto from 'crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env.js';
import { authenticate } from '../middleware/auth.js';
import { authRateLimiter } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import { Membership } from '../models/Membership.js';
import { RefreshSession } from '../models/RefreshSession.js';
import { SocietyRegistrationRequest } from '../models/SystemSetting.js';
import { User } from '../models/User.js';
import { recordAuditLog } from '../services/auditService.js';
import { AppError, ConflictError, ForbiddenError, NotFoundError, UnauthorizedError } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';

export const authRouter = Router();

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function issueTokens(userId: string, email: string) {
  const accessToken = jwt.sign({ userId, email }, env.JWT_SECRET, { expiresIn: '2h' });
  const refreshToken = jwt.sign({ userId, email, jti: crypto.randomUUID() }, env.JWT_REFRESH_SECRET, {
    expiresIn: '14d',
  });
  return { accessToken, refreshToken };
}

function setTokenCookies(res: any, accessToken: string, refreshToken: string) {
  const isProd = env.NODE_ENV === 'production';
  res.cookie('accessToken', accessToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    maxAge: 2 * 60 * 60 * 1000,
  });
  res.cookie('refreshToken', refreshToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    maxAge: 14 * 24 * 60 * 60 * 1000,
  });
}

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

authRouter.post('/login', authRateLimiter, validateBody(loginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');
    if (!user || !user.isActive) {
      throw new UnauthorizedError('Invalid email or password');
    }

    if (user.lockUntil && user.lockUntil > new Date()) {
      throw new ForbiddenError('Account temporarily locked due to repeated failed attempts');
    }

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      user.failedLoginAttempts += 1;
      if (user.failedLoginAttempts >= 5) {
        user.lockUntil = new Date(Date.now() + 15 * 60 * 1000);
      }
      await user.save();
      throw new UnauthorizedError('Invalid email or password');
    }

    const memberships = await Membership.find({ userId: user._id, status: 'ACTIVE' })
      .populate('societyId', 'name code logoUrl')
      .populate('wingId', 'name code')
      .populate('flatId', 'flatNumber floorNumber flatType');

    if (!memberships.length) {
      throw new ForbiddenError('Account has no active society membership');
    }

    user.failedLoginAttempts = 0;
    user.lockUntil = undefined;
    user.lastLoginAt = new Date();
    await user.save();

    const { accessToken, refreshToken } = issueTokens(user._id.toString(), user.email);
    await RefreshSession.create({
      userId: user._id,
      tokenHash: hashToken(refreshToken),
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
      expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
    });

    setTokenCookies(res, accessToken, refreshToken);
    await recordAuditLog({
      societyId: memberships[0].societyId?._id?.toString() || memberships[0].societyId.toString(),
      userId: user._id.toString(),
      action: 'USER_LOGIN',
      resourceType: 'User',
      resourceId: user._id.toString(),
      ipAddress: req.ip,
    });

    sendSuccess(res, {
      accessToken,
      user: {
        id: user._id,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        language: user.language,
        isEmailVerified: user.isEmailVerified,
      },
      memberships,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/refresh', async (req, res, next) => {
  try {
    const token = (req.cookies?.refreshToken as string | undefined) || req.body?.refreshToken;
    if (!token) throw new UnauthorizedError('Missing refresh token');

    let decoded: { userId: string; email: string };
    try {
      decoded = jwt.verify(token, env.JWT_REFRESH_SECRET) as { userId: string; email: string };
    } catch {
      throw new UnauthorizedError('Invalid or expired refresh token');
    }

    const tokenHash = hashToken(token);
    const session = await RefreshSession.findOne({ tokenHash, revokedAt: null });
    if (!session || session.expiresAt < new Date()) {
      throw new UnauthorizedError('Refresh session revoked or expired');
    }

    // Rotate refresh token
    session.revokedAt = new Date();
    await session.save();

    const { accessToken, refreshToken: newRefresh } = issueTokens(decoded.userId, decoded.email);
    await RefreshSession.create({
      userId: decoded.userId,
      tokenHash: hashToken(newRefresh),
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
      expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
    });

    setTokenCookies(res, accessToken, newRefresh);
    sendSuccess(res, { accessToken });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', authenticate, async (req, res, next) => {
  try {
    const token = req.cookies?.refreshToken as string | undefined;
    if (token) {
      await RefreshSession.updateOne({ tokenHash: hashToken(token) }, { $set: { revokedAt: new Date() } });
    }
    res.clearCookie('accessToken');
    res.clearCookie('refreshToken');
    await recordAuditLog({
      societyId: req.auth!.societyId,
      userId: req.auth!.userId,
      action: 'USER_LOGOUT',
      resourceType: 'User',
      resourceId: req.auth!.userId,
      ipAddress: req.ip,
    });
    sendSuccess(res, { loggedOut: true });
  } catch (err) {
    next(err);
  }
});

const acceptInviteSchema = z.object({
  invitationToken: z.string().min(8),
  fullName: z.string().min(2),
  phone: z.string().min(8),
  password: z.string().min(8).regex(/[A-Z]/, 'Need uppercase').regex(/[0-9]/, 'Need number'),
});

authRouter.post('/register-invite', authRateLimiter, validateBody(acceptInviteSchema), async (req, res, next) => {
  try {
    const { invitationToken, fullName, phone, password } = req.body;
    const membership = await Membership.findOne({ invitationToken, status: 'PENDING' });
    if (!membership) {
      throw new NotFoundError('Valid pending invitation');
    }
    if (membership.invitationExpiresAt && membership.invitationExpiresAt < new Date()) {
      throw new AppError('Invitation has expired', 410, 'INVITATION_EXPIRED');
    }
    if (!membership.invitationEmail) {
      throw new AppError('Invitation missing target email', 400, 'INVALID_INVITATION');
    }

    const existingUser = await User.findOne({ email: membership.invitationEmail });
    if (existingUser) {
      throw new ConflictError('An account with this email is already registered');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      fullName,
      email: membership.invitationEmail,
      phone,
      passwordHash,
      isEmailVerified: true,
    });

    membership.userId = user._id;
    membership.status = 'ACTIVE';
    membership.approvedAt = new Date();
    membership.invitationToken = undefined;
    await membership.save();

    sendSuccess(res, { userId: user._id, email: user.email, membershipId: membership._id }, 'Registration completed', 201);
  } catch (err) {
    next(err);
  }
});

// Reject unauthorized self-registration into president or arbitrary accounts
authRouter.post('/register', (_req, _res, next) => {
  next(
    new ForbiddenError(
      'Public self-registration is disabled for security. Use a valid member invitation link or submit a Society Registration Request.'
    )
  );
});

authRouter.post(
  '/society-registration-request',
  validateBody(
    z.object({
      societyName: z.string().min(3),
      registrationNumber: z.string().optional(),
      address: z.string().min(5),
      city: z.string().min(2),
      state: z.string().min(2),
      pincode: z.string().min(4),
      totalWings: z.number().int().min(1),
      totalFlats: z.number().int().min(1),
      applicantName: z.string().min(2),
      applicantEmail: z.string().email(),
      applicantPhone: z.string().min(8),
      notes: z.string().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const created = await SocietyRegistrationRequest.create(req.body);
      sendSuccess(res, created, 'Society registration request submitted', 201);
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post('/forgot-password', authRateLimiter, validateBody(z.object({ email: z.string().email() })), async (req, res, next) => {
  try {
    const user = await User.findOne({ email: req.body.email.toLowerCase() });
    if (user) {
      const resetToken = crypto.randomBytes(24).toString('hex');
      user.passwordResetToken = hashToken(resetToken);
      user.passwordResetExpires = new Date(Date.now() + 60 * 60 * 1000);
      await user.save();
    }
    // Always return generic success to avoid email enumeration
    sendSuccess(res, { sent: true }, 'If an account matches this email, a reset instruction has been generated.');
  } catch (err) {
    next(err);
  }
});

authRouter.post(
  '/reset-password',
  validateBody(z.object({ token: z.string().min(10), newPassword: z.string().min(8) })),
  async (req, res, next) => {
    try {
      const user = await User.findOne({
        passwordResetToken: hashToken(req.body.token),
        passwordResetExpires: { $gt: new Date() },
      }).select('+passwordHash');
      if (!user) throw new AppError('Invalid or expired password reset token', 400, 'INVALID_TOKEN');
      user.passwordHash = await bcrypt.hash(req.body.newPassword, 10);
      user.passwordResetToken = undefined;
      user.passwordResetExpires = undefined;
      await user.save();
      sendSuccess(res, { reset: true });
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  '/change-password',
  authenticate,
  validateBody(z.object({ currentPassword: z.string().min(6), newPassword: z.string().min(8) })),
  async (req, res, next) => {
    try {
      const user = await User.findById(req.auth!.userId).select('+passwordHash');
      if (!user) throw new NotFoundError('User');
      const ok = await bcrypt.compare(req.body.currentPassword, user.passwordHash);
      if (!ok) throw new UnauthorizedError('Current password is incorrect');
      user.passwordHash = await bcrypt.hash(req.body.newPassword, 10);
      await user.save();
      sendSuccess(res, { changed: true });
    } catch (err) {
      next(err);
    }
  }
);

authRouter.get('/me', authenticate, async (req, res, next) => {
  try {
    const user = await User.findById(req.auth!.userId).lean();
    const memberships = await Membership.find({ userId: req.auth!.userId, status: 'ACTIVE' })
      .populate('societyId', 'name code logoUrl address contact bankDisplayInfo emergencyContacts rules maintenancePolicy')
      .populate('wingId', 'name code')
      .populate('flatId', 'flatNumber floorNumber flatType carpetAreaSqFt occupancyStatus');
    sendSuccess(res, {
      user,
      activeMembership: req.auth!.activeMembership,
      memberships,
    });
  } catch (err) {
    next(err);
  }
});
