import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IAuditLog extends Document {
  societyId?: Types.ObjectId;
  wingId?: Types.ObjectId;
  userId?: Types.ObjectId;
  action: string;
  resourceType: string;
  resourceId?: string;
  ipAddress?: string;
  details?: Record<string, unknown>;
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing', index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    action: { type: String, required: true, index: true },
    resourceType: { type: String, required: true },
    resourceId: { type: String },
    ipAddress: { type: String },
    details: { type: Schema.Types.Mixed },
  },
  { timestamps: true }
);

auditLogSchema.index({ createdAt: -1 });

export const AuditLog = mongoose.model<IAuditLog>('AuditLog', auditLogSchema, 'audit_logs');
