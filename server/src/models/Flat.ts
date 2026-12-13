import mongoose, { Schema, Document, Types } from 'mongoose';
import { FLAT_TYPES, OCCUPANCY_STATUSES } from '../utils/constants.js';

export interface IFlat extends Document {
  societyId: Types.ObjectId;
  wingId: Types.ObjectId;
  floorId: Types.ObjectId;
  floorNumber: number;
  flatNumber: string;
  flatType: (typeof FLAT_TYPES)[number];
  carpetAreaSqFt: number;
  monthlyMaintenanceOverridePaise?: number;
  occupancyStatus: (typeof OCCUPANCY_STATUSES)[number];
  currentOwnerId?: Types.ObjectId;
  currentTenantId?: Types.ObjectId;
  familyMemberCount: number;
  isActive: boolean;
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
}

const flatSchema = new Schema<IFlat>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing', required: true, index: true },
    floorId: { type: Schema.Types.ObjectId, ref: 'Floor', required: true },
    floorNumber: { type: Number, required: true },
    flatNumber: { type: String, required: true, uppercase: true, trim: true },
    flatType: { type: String, enum: FLAT_TYPES, required: true, default: '2 BHK' },
    carpetAreaSqFt: { type: Number, required: true, min: 100 },
    monthlyMaintenanceOverridePaise: { type: Number, min: 0 },
    occupancyStatus: { type: String, enum: OCCUPANCY_STATUSES, default: 'Vacant' },
    currentOwnerId: { type: Schema.Types.ObjectId, ref: 'User' },
    currentTenantId: { type: Schema.Types.ObjectId, ref: 'User' },
    familyMemberCount: { type: Number, default: 0, min: 0 },
    isActive: { type: Boolean, default: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

flatSchema.index({ wingId: 1, flatNumber: 1 }, { unique: true });
flatSchema.index({ societyId: 1, occupancyStatus: 1 });

export const Flat = mongoose.model<IFlat>('Flat', flatSchema, 'flats');
