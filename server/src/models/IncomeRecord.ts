import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IIncomeRecord extends Document {
  societyId: Types.ObjectId;
  wingId?: Types.ObjectId;
  accountId?: Types.ObjectId;
  title: string;
  category: 'Maintenance' | 'Donation' | 'Special Contribution' | 'Event Contribution' | 'Amenity Fee' | 'Interest' | 'Other';
  amountPaise: number;
  receivedDate: Date;
  paymentMethod: string;
  payerName?: string;
  referenceNumber?: string;
  description?: string;
  status: 'EXPECTED' | 'RECEIVED' | 'REVERSED';
  isDemo?: boolean;
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
}

const incomeRecordSchema = new Schema<IIncomeRecord>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing', index: true },
    accountId: { type: Schema.Types.ObjectId, ref: 'FinancialAccount' },
    title: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['Maintenance', 'Donation', 'Special Contribution', 'Event Contribution', 'Amenity Fee', 'Interest', 'Other'],
      required: true,
    },
    amountPaise: { type: Number, required: true, min: 1 },
    receivedDate: { type: Date, required: true, default: Date.now, index: true },
    paymentMethod: { type: String, required: true },
    payerName: { type: String },
    referenceNumber: { type: String },
    description: { type: String },
    status: { type: String, enum: ['EXPECTED', 'RECEIVED', 'REVERSED'], default: 'RECEIVED' },
    isDemo: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export const IncomeRecord = mongoose.model<IIncomeRecord>(
  'IncomeRecord',
  incomeRecordSchema,
  'income_records'
);
