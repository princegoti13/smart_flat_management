import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { Membership, IMembership } from '../models/Membership.js';
import { User } from '../models/User.js';
import { ROLES, Role } from '../utils/constants.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';

export interface AccessTokenPayload {
  userId: string;
  email: string;
}

export interface AuthContext {
  userId: string;
  email: string;
  fullName: string;
  language: 'en' | 'gu' | 'hi';
  activeMembership: IMembership;
  allMemberships: IMembership[];
  societyId: string;
  wingId?: string;
  flatId?: string;
  role: Role;
}

declare module 'express-serve-static-core' {
  interface Request {
    auth?: AuthContext;
  }
}

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    const cookieToken = req.cookies?.accessToken as string | undefined;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : cookieToken;

    if (!token) {
      throw new UnauthorizedError('Missing authentication token');
    }

    let decoded: AccessTokenPayload;
    try {
      decoded = jwt.verify(token, env.JWT_SECRET) as AccessTokenPayload;
    } catch {
      throw new UnauthorizedError('Invalid or expired access token');
    }

    const user = await User.findById(decoded.userId).lean();
    if (!user || !user.isActive) {
      throw new UnauthorizedError('Account is inactive or not found');
    }

    const memberships = await Membership.find({
      userId: user._id,
      status: 'ACTIVE',
    });

    if (!memberships.length) {
      throw new ForbiddenError('No active society membership found for this account');
    }

    const requestedSocietyId = req.headers['x-society-id'] as string | undefined;
    const requestedMembershipId = req.headers['x-membership-id'] as string | undefined;
    const requestedWingId = req.headers['x-wing-id'] as string | undefined;

    let activeMembership: IMembership | undefined;

    if (requestedMembershipId) {
      activeMembership = memberships.find((m) => m._id.toString() === requestedMembershipId);
      if (!activeMembership) {
        throw new ForbiddenError('Requested membership is not authorized for this user');
      }
    } else if (requestedSocietyId) {
      if (!mongoose.Types.ObjectId.isValid(requestedSocietyId)) {
        throw new ForbiddenError('Invalid society context header');
      }
      const societyMemberships = memberships.filter(
        (m) => m.societyId.toString() === requestedSocietyId
      );
      if (!societyMemberships.length) {
        throw new ForbiddenError('Access denied: user does not belong to requested society');
      }
      if (requestedWingId) {
        activeMembership =
          societyMemberships.find((m) => m.wingId?.toString() === requestedWingId) ||
          societyMemberships.find((m) => m.role === ROLES.MAIN_PRESIDENT);
        if (!activeMembership) {
          throw new ForbiddenError('Access denied: user does not belong to requested wing');
        }
      } else {
        activeMembership =
          societyMemberships.find((m) => m.role === ROLES.MAIN_PRESIDENT) ||
          societyMemberships.find((m) => m.role === ROLES.WING_PRESIDENT) ||
          societyMemberships[0];
      }
    } else {
      activeMembership =
        memberships.find((m) => m.role === ROLES.MAIN_PRESIDENT) ||
        memberships.find((m) => m.role === ROLES.WING_PRESIDENT) ||
        memberships[0];
    }

    // Enforce wing-level check if x-wing-id header was passed explicitly for a wing president or flat member
    if (
      requestedWingId &&
      activeMembership.role !== ROLES.MAIN_PRESIDENT &&
      activeMembership.wingId?.toString() !== requestedWingId
    ) {
      throw new ForbiddenError('Access denied to unauthorized wing');
    }

    req.auth = {
      userId: user._id.toString(),
      email: user.email,
      fullName: user.fullName,
      language: user.language || 'en',
      activeMembership,
      allMemberships: memberships,
      societyId: activeMembership.societyId.toString(),
      wingId: activeMembership.wingId?.toString(),
      flatId: activeMembership.flatId?.toString(),
      role: activeMembership.role,
    };

    next();
  } catch (err) {
    next(err);
  }
}

export function requireRoles(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) {
      return next(new UnauthorizedError());
    }
    if (!roles.includes(req.auth.role)) {
      return next(new ForbiddenError(`Requires one of roles: ${roles.join(', ')}`));
    }
    next();
  };
}

/**
 * Ensures any target wingId matches the Wing President's or Flat Member's assigned wingId.
 * Main Presidents can access any wing in their society.
 */
export function assertWingAccess(req: Request, targetWingId?: string | mongoose.Types.ObjectId | null) {
  if (!req.auth) throw new UnauthorizedError();
  if (!targetWingId) return;
  const targetStr = targetWingId.toString();
  if (req.auth.role === ROLES.MAIN_PRESIDENT) return;
  if (!req.auth.wingId || req.auth.wingId !== targetStr) {
    throw new ForbiddenError('You cannot access records of another wing');
  }
}

/**
 * Ensures any target societyId matches the user's active societyId.
 */
export function assertSocietyAccess(req: Request, targetSocietyId?: string | mongoose.Types.ObjectId | null) {
  if (!req.auth) throw new UnauthorizedError();
  if (!targetSocietyId) return;
  if (req.auth.societyId !== targetSocietyId.toString()) {
    throw new ForbiddenError('Cross-society access is strictly prohibited');
  }
}

/**
 * Ensures a Flat Member can only access their own flatId.
 */
export function assertFlatAccess(req: Request, targetFlatId?: string | mongoose.Types.ObjectId | null) {
  if (!req.auth) throw new UnauthorizedError();
  if (!targetFlatId) return;
  if (req.auth.role === ROLES.MAIN_PRESIDENT || req.auth.role === ROLES.WING_PRESIDENT) {
    return;
  }
  const allowedFlatIds = req.auth.allMemberships
    .filter((m) => m.societyId.toString() === req.auth!.societyId && m.flatId)
    .map((m) => m.flatId!.toString());
  if (!allowedFlatIds.includes(targetFlatId.toString())) {
    throw new ForbiddenError('You cannot access another flat’s private records');
  }
}
