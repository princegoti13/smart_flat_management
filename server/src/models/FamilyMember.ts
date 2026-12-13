import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IFamilyMember extends Document {
  societyId: Types.ObjectId;
  wingId: Types.ObjectId;
  flatId: Types.ObjectId;
  primaryResidentId: Types.ObjectId;
  linkedUserId?: Types.ObjectId;
  fullName: string;
  relationship: string;
  phone?: string;
  email?: string;
  emergencyContact?: string;
  hasAppAccess: boolean;
  isActive: boolean;
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
}

const familyMemberSchema = new Schema<IFamilyMember>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing', required: true, index: true },
    flatId: { type: Schema.Types.ObjectId, ref: 'Flat', required: true, index: true },
    primaryResidentId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    linkedUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    fullName: { type: String, required: true, trim: true },
    relationship: { type: String, required: true, trim: true },
    phone: { type: String, trim: true },
    email: { type: String, lowercase: true, trim: true },
    emergencyContact: { type: String, trim: true },
    hasAppAccess: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export const FamilyMember = mongoose.model<IFamilyMember>(
  'FamilyMember',
  familyMemberSchema,
  'family_members'
);
