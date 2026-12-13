import mongoose, { Schema, Document, Types } from 'mongoose';

export interface ISocietyRegistrationRequest extends Document {
  societyName: string;
  registrationNumber?: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  totalWings: number;
  totalFlats: number;
  applicantName: string;
  applicantEmail: string;
  applicantPhone: string;
  notes?: string;
  status: 'PENDING' | 'CONTACTED' | 'APPROVED' | 'REJECTED';
}

const societyRegistrationRequestSchema = new Schema<ISocietyRegistrationRequest>(
  {
    societyName: { type: String, required: true, trim: true },
    registrationNumber: { type: String },
    address: { type: String, required: true },
    city: { type: String, required: true },
    state: { type: String, required: true },
    pincode: { type: String, required: true },
    totalWings: { type: Number, required: true, min: 1 },
    totalFlats: { type: Number, required: true, min: 1 },
    applicantName: { type: String, required: true },
    applicantEmail: { type: String, required: true, lowercase: true },
    applicantPhone: { type: String, required: true },
    notes: { type: String },
    status: { type: String, enum: ['PENDING', 'CONTACTED', 'APPROVED', 'REJECTED'], default: 'PENDING' },
  },
  { timestamps: true }
);

export const SocietyRegistrationRequest = mongoose.model<ISocietyRegistrationRequest>(
  'SocietyRegistrationRequest',
  societyRegistrationRequestSchema,
  'society_registration_requests'
);

export interface ISystemSetting extends Document {
  societyId: Types.ObjectId;
  key: string;
  value: unknown;
  updatedBy?: Types.ObjectId;
}

const systemSettingSchema = new Schema<ISystemSetting>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    key: { type: String, required: true },
    value: { type: Schema.Types.Mixed, required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

systemSettingSchema.index({ societyId: 1, key: 1 }, { unique: true });

export const SystemSetting = mongoose.model<ISystemSetting>(
  'SystemSetting',
  systemSettingSchema,
  'system_settings'
);
