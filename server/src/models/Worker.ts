import mongoose, { Schema, Document, Types } from 'mongoose';
import { WORKER_CATEGORIES } from '../utils/constants.js';

export interface IWorker extends Document {
  societyId: Types.ObjectId;
  wingId?: Types.ObjectId;
  fullName: string;
  serviceCategory: (typeof WORKER_CATEGORIES)[number];
  phone: string;
  whatsappNumber?: string;
  companyName?: string;
  email?: string;
  address?: string;
  serviceAreas: string[];
  availability: 'AVAILABLE' | 'BUSY' | 'ON_LEAVE' | 'INACTIVE';
  baseServiceChargePaise: number;
  ratingAverage: number;
  ratingCount: number;
  contractDetails?: string;
  amcExpirationDate?: Date;
  verificationStatus: 'PENDING' | 'VERIFIED' | 'REJECTED';
  isActive: boolean;
  isDemo?: boolean;
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
}

const workerSchema = new Schema<IWorker>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing', index: true },
    fullName: { type: String, required: true, trim: true },
    serviceCategory: { type: String, enum: WORKER_CATEGORIES, required: true, index: true },
    phone: { type: String, required: true, trim: true },
    whatsappNumber: { type: String, trim: true },
    companyName: { type: String, trim: true },
    email: { type: String, lowercase: true, trim: true },
    address: { type: String },
    serviceAreas: [{ type: String }],
    availability: {
      type: String,
      enum: ['AVAILABLE', 'BUSY', 'ON_LEAVE', 'INACTIVE'],
      default: 'AVAILABLE',
    },
    baseServiceChargePaise: { type: Number, default: 0, min: 0 },
    ratingAverage: { type: Number, default: 4.5, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0, min: 0 },
    contractDetails: { type: String },
    amcExpirationDate: { type: Date },
    verificationStatus: {
      type: String,
      enum: ['PENDING', 'VERIFIED', 'REJECTED'],
      default: 'VERIFIED',
    },
    isActive: { type: Boolean, default: true },
    isDemo: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export const Worker = mongoose.model<IWorker>('Worker', workerSchema, 'workers');
