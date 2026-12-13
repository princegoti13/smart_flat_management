import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IVisitor extends Document {
  societyId: Types.ObjectId;
  wingId: Types.ObjectId;
  flatId: Types.ObjectId;
  requestedBy: Types.ObjectId;
  visitorName: string;
  phone?: string;
  purpose: string;
  vehicleNumber?: string;
  expectedArrival: Date;
  expiresAt: Date;
  entryTime?: Date;
  exitTime?: Date;
  qrToken: string;
  passStatus: 'PENDING' | 'APPROVED' | 'CHECKED_IN' | 'CHECKED_OUT' | 'CANCELLED' | 'EXPIRED';
  verifiedBy?: Types.ObjectId;
  securityNotes?: string;
}

const visitorSchema = new Schema<IVisitor>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing', required: true, index: true },
    flatId: { type: Schema.Types.ObjectId, ref: 'Flat', required: true, index: true },
    requestedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    visitorName: { type: String, required: true, trim: true },
    phone: { type: String },
    purpose: { type: String, required: true },
    vehicleNumber: { type: String, uppercase: true },
    expectedArrival: { type: Date, required: true },
    expiresAt: { type: Date, required: true, index: true },
    entryTime: { type: Date },
    exitTime: { type: Date },
    qrToken: { type: String, required: true, unique: true },
    passStatus: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'CHECKED_IN', 'CHECKED_OUT', 'CANCELLED', 'EXPIRED'],
      default: 'APPROVED',
      index: true,
    },
    verifiedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    securityNotes: { type: String },
  },
  { timestamps: true }
);

export const Visitor = mongoose.model<IVisitor>('Visitor', visitorSchema, 'visitors');
