import mongoose, { Schema, Document, Types } from 'mongoose';
import { FLAT_TYPES } from '../utils/constants.js';

export interface IMaintenanceRule extends Document {
  societyId: Types.ObjectId;
  wingId?: Types.ObjectId;
  name: string;
  ruleType: 'FIXED' | 'AREA_BASED' | 'FLAT_TYPE_BASED' | 'WING_SPECIFIC';
  fixedAmountPaise: number;
  ratePerSqFtPaise: number;
  flatTypeRatesPaise: Map<string, number>;
  dueDayOfMonth: number;
  lateFeePaise: number;
  discountPercent: number;
  isActive: boolean;
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
}

const maintenanceRuleSchema = new Schema<IMaintenanceRule>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing', index: true },
    name: { type: String, required: true, trim: true },
    ruleType: {
      type: String,
      enum: ['FIXED', 'AREA_BASED', 'FLAT_TYPE_BASED', 'WING_SPECIFIC'],
      required: true,
    },
    fixedAmountPaise: { type: Number, default: 0, min: 0 },
    ratePerSqFtPaise: { type: Number, default: 0, min: 0 },
    flatTypeRatesPaise: {
      type: Map,
      of: Number,
      default: () =>
        new Map(FLAT_TYPES.map((ft) => [ft, 250000])),
    },
    dueDayOfMonth: { type: Number, default: 10, min: 1, max: 28 },
    lateFeePaise: { type: Number, default: 10000, min: 0 },
    discountPercent: { type: Number, default: 0, min: 0, max: 100 },
    isActive: { type: Boolean, default: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export const MaintenanceRule = mongoose.model<IMaintenanceRule>(
  'MaintenanceRule',
  maintenanceRuleSchema,
  'maintenance_rules'
);
