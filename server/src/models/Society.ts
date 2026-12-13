import mongoose, { Schema, Document, Types } from 'mongoose';

export interface ISociety extends Document {
  name: string;
  code: string;
  registrationNumber: string;
  establishmentYear: number;
  logoUrl?: string;
  photos: string[];
  address: {
    line1: string;
    line2?: string;
    city: string;
    state: string;
    pincode: string;
  };
  contact: {
    email: string;
    phone: string;
    website?: string;
  };
  bankDisplayInfo?: {
    bankName: string;
    accountHolderName: string;
    maskedAccountNumber: string;
    ifscCode: string;
    upiId?: string;
  };
  emergencyContacts: Array<{
    label: string;
    phone: string;
    category: string;
  }>;
  rules: string[];
  maintenancePolicy: {
    dueDayOfMonth: number;
    gracePeriodDays: number;
    lateFeePaise: number;
    allowPartialPayment: boolean;
    highValueExpenseApprovalLimitPaise: number;
  };
  financialYearStartMonth: number;
  waterSchedule?: string;
  isActive: boolean;
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
}

const societySchema = new Schema<ISociety>(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    registrationNumber: { type: String, required: true, trim: true },
    establishmentYear: { type: Number, required: true, min: 1900, max: 2100 },
    logoUrl: { type: String },
    photos: [{ type: String }],
    address: {
      line1: { type: String, required: true },
      line2: { type: String },
      city: { type: String, required: true },
      state: { type: String, required: true },
      pincode: { type: String, required: true },
    },
    contact: {
      email: { type: String, required: true, lowercase: true, trim: true },
      phone: { type: String, required: true, trim: true },
      website: { type: String },
    },
    bankDisplayInfo: {
      bankName: String,
      accountHolderName: String,
      maskedAccountNumber: String,
      ifscCode: String,
      upiId: String,
    },
    emergencyContacts: [
      {
        label: { type: String, required: true },
        phone: { type: String, required: true },
        category: { type: String, default: 'General' },
      },
    ],
    rules: [{ type: String }],
    maintenancePolicy: {
      dueDayOfMonth: { type: Number, default: 10, min: 1, max: 28 },
      gracePeriodDays: { type: Number, default: 5, min: 0 },
      lateFeePaise: { type: Number, default: 10000, min: 0 },
      allowPartialPayment: { type: Boolean, default: true },
      highValueExpenseApprovalLimitPaise: { type: Number, default: 1000000, min: 0 }, // Rs 10,000
    },
    financialYearStartMonth: { type: Number, default: 4, min: 1, max: 12 },
    waterSchedule: { type: String, default: 'Morning 6:30 AM - 8:30 AM, Evening 6:00 PM - 7:30 PM' },
    isActive: { type: Boolean, default: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

societySchema.index({ isActive: 1 });

export const Society = mongoose.model<ISociety>('Society', societySchema, 'societies');
