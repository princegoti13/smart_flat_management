import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IPayment extends Document {
  societyId: Types.ObjectId;
  wingId?: Types.ObjectId;
  flatId?: Types.ObjectId;
  userId: Types.ObjectId;
  purpose: 'MAINTENANCE' | 'SPECIAL_CONTRIBUTION' | 'EVENT' | 'AMENITY_BOOKING' | 'PROJECT';
  referenceId?: Types.ObjectId;
  allocations: Array<{
    invoiceId: Types.ObjectId;
    amountPaise: number;
  }>;
  amountPaise: number;
  currency: string;
  paymentMethod: 'RAZORPAY_ONLINE' | 'UPI' | 'DEBIT_CARD' | 'CREDIT_CARD' | 'NET_BANKING' | 'BANK_TRANSFER' | 'CASH';
  provider: 'RAZORPAY' | 'OFFLINE';
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
  webhookEventId?: string;
  offlineReferenceNumber?: string;
  proofDocumentUrl?: string;
  status: 'CREATED' | 'PENDING_VERIFICATION' | 'VERIFIED' | 'FAILED' | 'CANCELLED' | 'REFUNDED';
  verifiedBy?: Types.ObjectId;
  verifiedAt?: Date;
  rejectionReason?: string;
  receiptNumber?: string;
  paidAt?: Date;
  notes?: string;
  isDemo?: boolean;
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
}

const paymentSchema = new Schema<IPayment>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing', index: true },
    flatId: { type: Schema.Types.ObjectId, ref: 'Flat', index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    purpose: {
      type: String,
      enum: ['MAINTENANCE', 'SPECIAL_CONTRIBUTION', 'EVENT', 'AMENITY_BOOKING', 'PROJECT'],
      required: true,
    },
    referenceId: { type: Schema.Types.ObjectId },
    allocations: [
      {
        invoiceId: { type: Schema.Types.ObjectId, ref: 'MaintenanceInvoice', required: true },
        amountPaise: { type: Number, required: true, min: 1 },
      },
    ],
    amountPaise: { type: Number, required: true, min: 1 },
    currency: { type: String, default: 'INR' },
    paymentMethod: {
      type: String,
      enum: ['RAZORPAY_ONLINE', 'UPI', 'DEBIT_CARD', 'CREDIT_CARD', 'NET_BANKING', 'BANK_TRANSFER', 'CASH'],
      required: true,
    },
    provider: { type: String, enum: ['RAZORPAY', 'OFFLINE'], required: true },
    razorpayOrderId: { type: String, index: true },
    razorpayPaymentId: { type: String, sparse: true, unique: true },
    razorpaySignature: { type: String },
    webhookEventId: { type: String, sparse: true, unique: true },
    offlineReferenceNumber: { type: String },
    proofDocumentUrl: { type: String },
    status: {
      type: String,
      enum: ['CREATED', 'PENDING_VERIFICATION', 'VERIFIED', 'FAILED', 'CANCELLED', 'REFUNDED'],
      default: 'CREATED',
      index: true,
    },
    verifiedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    verifiedAt: { type: Date },
    rejectionReason: { type: String },
    receiptNumber: { type: String, sparse: true, unique: true },
    paidAt: { type: Date },
    notes: { type: String },
    isDemo: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export const Payment = mongoose.model<IPayment>('Payment', paymentSchema, 'payments');
