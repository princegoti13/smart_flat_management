import mongoose, { Schema, Document, Types } from 'mongoose';

export interface ILedgerEntry extends Document {
  societyId: Types.ObjectId;
  wingId?: Types.ObjectId;
  accountId: Types.ObjectId;
  entryType: 'CREDIT' | 'DEBIT';
  postingStage: 'EXPECTED' | 'RECEIVED' | 'APPROVED' | 'PAID' | 'REVERSAL' | 'TRANSFER';
  category: string;
  amountPaise: number;
  transactionDate: Date;
  description: string;
  referenceModel?: string;
  referenceId?: Types.ObjectId;
  reversalOfEntryId?: Types.ObjectId;
  isInternalTransfer: boolean;
  createdBy: Types.ObjectId;
}

const ledgerEntrySchema = new Schema<ILedgerEntry>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing', index: true },
    accountId: { type: Schema.Types.ObjectId, ref: 'FinancialAccount', required: true, index: true },
    entryType: { type: String, enum: ['CREDIT', 'DEBIT'], required: true },
    postingStage: {
      type: String,
      enum: ['EXPECTED', 'RECEIVED', 'APPROVED', 'PAID', 'REVERSAL', 'TRANSFER'],
      required: true,
    },
    category: { type: String, required: true },
    amountPaise: { type: Number, required: true, min: 1 },
    transactionDate: { type: Date, required: true, default: Date.now, index: true },
    description: { type: String, required: true },
    referenceModel: { type: String },
    referenceId: { type: Schema.Types.ObjectId },
    reversalOfEntryId: { type: Schema.Types.ObjectId, ref: 'LedgerEntry' },
    isInternalTransfer: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

export const LedgerEntry = mongoose.model<ILedgerEntry>(
  'LedgerEntry',
  ledgerEntrySchema,
  'ledger_entries'
);
