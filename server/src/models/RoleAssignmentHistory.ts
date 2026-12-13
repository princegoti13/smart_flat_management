import mongoose, { Schema, Document, Types } from 'mongoose';
import { ROLES } from '../utils/constants.js';

export interface IRoleAssignmentHistory extends Document {
  societyId: Types.ObjectId;
  wingId?: Types.ObjectId;
  userId: Types.ObjectId;
  previousUserId?: Types.ObjectId;
  role: (typeof ROLES)[keyof typeof ROLES];
  action: 'ASSIGNED' | 'TRANSFERRED' | 'PERMISSIONS_UPDATED' | 'REVOKED' | 'DEACTIVATED';
  permissions: string[];
  reason?: string;
  performedBy: Types.ObjectId;
}

const roleAssignmentHistorySchema = new Schema<IRoleAssignmentHistory>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing', index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    previousUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    role: { type: String, enum: Object.values(ROLES), required: true },
    action: {
      type: String,
      enum: ['ASSIGNED', 'TRANSFERRED', 'PERMISSIONS_UPDATED', 'REVOKED', 'DEACTIVATED'],
      required: true,
    },
    permissions: [{ type: String }],
    reason: { type: String },
    performedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

export const RoleAssignmentHistory = mongoose.model<IRoleAssignmentHistory>(
  'RoleAssignmentHistory',
  roleAssignmentHistorySchema,
  'role_assignments'
);
