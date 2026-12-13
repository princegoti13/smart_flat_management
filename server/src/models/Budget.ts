import mongoose, { Schema, Document, Types } from 'mongoose';
import { EXPENSE_CATEGORIES } from '../utils/constants.js';

export interface IBudget extends Document {
  societyId: Types.ObjectId;
  wingId?: Types.ObjectId;
  financialYear: string;
  category: (typeof EXPENSE_CATEGORIES)[number];
  allocatedAmountPaise: number;
  notes?: string;
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
}

const budgetSchema = new Schema<IBudget>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing', index: true },
    financialYear: { type: String, required: true },
    category: { type: String, enum: EXPENSE_CATEGORIES, required: true },
    allocatedAmountPaise: { type: Number, required: true, min: 0 },
    notes: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

budgetSchema.index({ societyId: 1, wingId: 1, financialYear: 1, category: 1 }, { unique: true });

export const Budget = mongoose.model<IBudget>('Budget', budgetSchema, 'budgets');
