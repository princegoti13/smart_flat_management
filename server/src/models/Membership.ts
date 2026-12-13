import mongoose, { Schema, Document, Types } from 'mongoose';
import { MEMBERSHIP_TYPES, ROLES } from '../utils/constants.js';

export interface IMembership extends Document {
  userId?: Types.ObjectId;
  societyId: Types.ObjectId;
  wingId?: Types.ObjectId;
  flatId?: Types.ObjectId;
  role: (typeof ROLES)[keyof typeof ROLES];
  membershipType?: (typeof MEMBERSHIP_TYPES)[keyof typeof MEMBERSHIP_TYPES];
  delegatedPermissions: string[];
  status: 'PENDING' | 'ACTIVE' | 'INACTIVE' | 'REVOKED';
  invitationEmail?: string;
  invitationToken?: string;
  invitationExpiresAt?: Date;
  approvedBy?: Types.ObjectId;
  approvedAt?: Date;
  revokedAt?: Date;
  revokedReason?: string;
  isDemo?: boolean;
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
}

const membershipSchema = new Schema<IMembership>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing', index: true },
    flatId: { type: Schema.Types.ObjectId, ref: 'Flat', index: true },
    role: { type: String, enum: Object.values(ROLES), required: true },
    membershipType: { type: String, enum: Object.values(MEMBERSHIP_TYPES) },
    delegatedPermissions: [{ type: String }],
    status: {
      type: String,
      enum: ['PENDING', 'ACTIVE', 'INACTIVE', 'REVOKED'],
      default: 'PENDING',
    },
    invitationEmail: { type: String, lowercase: true, trim: true },
    invitationToken: { type: String, index: true },
    invitationExpiresAt: { type: Date },
    approvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    approvedAt: { type: Date },
    revokedAt: { type: Date },
    revokedReason: { type: String },
    isDemo: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

membershipSchema.index({ societyId: 1, userId: 1, status: 1 });
membershipSchema.index({ societyId: 1, wingId: 1, role: 1, status: 1 });

export const Membership = mongoose.model<IMembership>('Membership', membershipSchema, 'memberships');
