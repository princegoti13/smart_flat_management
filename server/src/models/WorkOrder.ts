import mongoose, { Schema, Document, Types } from 'mongoose';
import { WORK_ORDER_STATUSES } from '../utils/constants.js';

export interface IWorkOrder extends Document {
  societyId: Types.ObjectId;
  wingId?: Types.ObjectId;
  complaintId?: Types.ObjectId;
  assetId?: Types.ObjectId;
  workerId: Types.ObjectId;
  orderNumber: string;
  title: string;
  description: string;
  scheduledDate?: Date;
  completedDate?: Date;
  estimatedCostPaise: number;
  actualCostPaise?: number;
  invoiceUrl?: string;
  status: (typeof WORK_ORDER_STATUSES)[number];
  qualityRating?: number;
  notes?: string;
  createdBy: Types.ObjectId;
  updatedBy?: Types.ObjectId;
}

const workOrderSchema = new Schema<IWorkOrder>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing', index: true },
    complaintId: { type: Schema.Types.ObjectId, ref: 'Complaint', index: true },
    assetId: { type: Schema.Types.ObjectId, ref: 'Asset', index: true },
    workerId: { type: Schema.Types.ObjectId, ref: 'Worker', required: true, index: true },
    orderNumber: { type: String, required: true, unique: true },
    title: { type: String, required: true },
    description: { type: String, required: true },
    scheduledDate: { type: Date },
    completedDate: { type: Date },
    estimatedCostPaise: { type: Number, default: 0, min: 0 },
    actualCostPaise: { type: Number, min: 0 },
    invoiceUrl: { type: String },
    status: { type: String, enum: WORK_ORDER_STATUSES, default: 'Assigned', index: true },
    qualityRating: { type: Number, min: 1, max: 5 },
    notes: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export const WorkOrder = mongoose.model<IWorkOrder>('WorkOrder', workOrderSchema, 'work_orders');
