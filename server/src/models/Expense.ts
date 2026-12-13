import mongoose, { Schema, Document, Types } from 'mongoose';
import { EXPENSE_CATEGORIES } from '../utils/constants.js';

export interface IExpense extends Document {
  societyId: Types.ObjectId;
  wingId?: Types.ObjectId;
  accountId?: Types.ObjectId;
  transactionCode: string;
  title: string;
  category: (typeof EXPENSE_CATEGORIES)[number];
  amountPaise: number;
  expenseDate: Date;
  description: string;
  paymentMethod: 'CASH' | 'BANK_TRANSFER' | 'UPI' | 'CHEQUE' | 'ONLINE';
  vendorName?: string;
  vendorId?: Types.ObjectId;
  invoiceNumber?: string;
  billAttachmentUrl?: string;
  redactedBillUrl?: string;
  fileHash?: string;
  approvalStatus: 'DRAFT' | 'PENDING_APPROVAL' | 'CLARIFICATION_REQUESTED' | 'APPROVED' | 'REJECTED' | 'PAID' | 'REVERSED';
  requiresIndependentApproval: boolean;
  approvedBy?: Types.ObjectId;
  approvedAt?: Date;
  paidAt?: Date;
  clarificationNote?: string;
  rejectionReason?: string;
  reversalOfExpenseId?: Types.ObjectId;
  modificationHistory: Array<{
    action: string;
    note?: string;
    by: Types.ObjectId;
    at: Date;
  }>;
  isPublishedToMembers: boolean;
  isDemo?: boolean;
  createdBy: Types.ObjectId;
  updatedBy?: Types.ObjectId;
}

const expenseSchema = new Schema<IExpense>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing', index: true },
    accountId: { type: Schema.Types.ObjectId, ref: 'FinancialAccount' },
    transactionCode: { type: String, required: true, unique: true },
    title: { type: String, required: true, trim: true },
    category: { type: String, enum: EXPENSE_CATEGORIES, required: true, index: true },
    amountPaise: { type: Number, required: true },
    expenseDate: { type: Date, required: true, default: Date.now, index: true },
    description: { type: String, required: true },
    paymentMethod: {
      type: String,
      enum: ['CASH', 'BANK_TRANSFER', 'UPI', 'CHEQUE', 'ONLINE'],
      default: 'BANK_TRANSFER',
    },
    vendorName: { type: String },
    vendorId: { type: Schema.Types.ObjectId, ref: 'Worker' },
    invoiceNumber: { type: String, index: true },
    billAttachmentUrl: { type: String },
    redactedBillUrl: { type: String },
    fileHash: { type: String, index: true },
    approvalStatus: {
      type: String,
      enum: ['DRAFT', 'PENDING_APPROVAL', 'CLARIFICATION_REQUESTED', 'APPROVED', 'REJECTED', 'PAID', 'REVERSED'],
      default: 'PENDING_APPROVAL',
      index: true,
    },
    requiresIndependentApproval: { type: Boolean, default: false },
    approvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    approvedAt: { type: Date },
    paidAt: { type: Date },
    clarificationNote: { type: String },
    rejectionReason: { type: String },
    reversalOfExpenseId: { type: Schema.Types.ObjectId, ref: 'Expense' },
    modificationHistory: [
      {
        action: { type: String, required: true },
        note: { type: String },
        by: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        at: { type: Date, default: Date.now },
      },
    ],
    isPublishedToMembers: { type: Boolean, default: true },
    isDemo: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export const Expense = mongoose.model<IExpense>('Expense', expenseSchema, 'expenses');
