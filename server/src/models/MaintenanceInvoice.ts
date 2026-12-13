import mongoose, { Schema, Document, Types } from 'mongoose';
import { MAINTENANCE_STATUSES } from '../utils/constants.js';

export interface IMaintenanceInvoice extends Document {
  societyId: Types.ObjectId;
  wingId: Types.ObjectId;
  flatId: Types.ObjectId;
  ruleId?: Types.ObjectId;
  invoiceNumber: string;
  invoiceType: 'MONTHLY' | 'SPECIAL';
  billingPeriod: string; // YYYY-MM or SPECIAL-YYYY-MM-ID
  title: string;
  breakdown: Array<{ label: string; amountPaise: number }>;
  subtotalPaise: number;
  discountPaise: number;
  lateFeePaise: number;
  totalAmountPaise: number;
  paidAmountPaise: number;
  dueDate: Date;
  status: (typeof MAINTENANCE_STATUSES)[number];
  notes?: string;
  isDemo?: boolean;
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
}

const maintenanceInvoiceSchema = new Schema<IMaintenanceInvoice>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing', required: true, index: true },
    flatId: { type: Schema.Types.ObjectId, ref: 'Flat', required: true, index: true },
    ruleId: { type: Schema.Types.ObjectId, ref: 'MaintenanceRule' },
    invoiceNumber: { type: String, required: true, unique: true },
    invoiceType: { type: String, enum: ['MONTHLY', 'SPECIAL'], default: 'MONTHLY' },
    billingPeriod: { type: String, required: true, index: true },
    title: { type: String, required: true },
    breakdown: [
      {
        label: { type: String, required: true },
        amountPaise: { type: Number, required: true },
      },
    ],
    subtotalPaise: { type: Number, required: true, min: 0 },
    discountPaise: { type: Number, default: 0, min: 0 },
    lateFeePaise: { type: Number, default: 0, min: 0 },
    totalAmountPaise: { type: Number, required: true, min: 0 },
    paidAmountPaise: { type: Number, default: 0, min: 0 },
    dueDate: { type: Date, required: true },
    status: { type: String, enum: MAINTENANCE_STATUSES, default: 'Unpaid', index: true },
    notes: { type: String },
    isDemo: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

// Prevent duplicate monthly invoices for the same flat and billingPeriod unless Cancelled
maintenanceInvoiceSchema.index(
  { flatId: 1, billingPeriod: 1, invoiceType: 1 },
  {
    unique: true,
    partialFilterExpression: { invoiceType: 'MONTHLY', status: { $ne: 'Cancelled' } },
  }
);

export const MaintenanceInvoice = mongoose.model<IMaintenanceInvoice>(
  'MaintenanceInvoice',
  maintenanceInvoiceSchema,
  'maintenance_invoices'
);
