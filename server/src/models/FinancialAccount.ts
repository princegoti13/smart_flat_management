import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IFinancialAccount extends Document {
  societyId: Types.ObjectId;
  wingId?: Types.ObjectId;
  name: string;
  accountType: 'SOCIETY_MAIN' | 'WING_OPERATING' | 'RESERVE_FUND' | 'SINKING_FUND' | 'EMERGENCY_FUND' | 'FESTIVAL_FUND';
  openingBalancePaise: number;
  currentBalancePaise: number;
  bankName?: string;
  maskedAccountNumber?: string;
  isActive: boolean;
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
}

const financialAccountSchema = new Schema<IFinancialAccount>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing', index: true },
    name: { type: String, required: true, trim: true },
    accountType: {
      type: String,
      enum: ['SOCIETY_MAIN', 'WING_OPERATING', 'RESERVE_FUND', 'SINKING_FUND', 'EMERGENCY_FUND', 'FESTIVAL_FUND'],
      required: true,
    },
    openingBalancePaise: { type: Number, default: 0 },
    currentBalancePaise: { type: Number, default: 0 },
    bankName: { type: String },
    maskedAccountNumber: { type: String },
    isActive: { type: Boolean, default: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export const FinancialAccount = mongoose.model<IFinancialAccount>(
  'FinancialAccount',
  financialAccountSchema,
  'financial_accounts'
);
