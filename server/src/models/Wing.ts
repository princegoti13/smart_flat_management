import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IWing extends Document {
  societyId: Types.ObjectId;
  name: string;
  code: string;
  totalFloors: number;
  totalFlats: number;
  assignedPresidentId?: Types.ObjectId;
  contactEmail?: string;
  contactPhone?: string;
  status: 'ACTIVE' | 'INACTIVE';
  isActive: boolean;
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
}

const wingSchema = new Schema<IWing>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, uppercase: true, trim: true },
    totalFloors: { type: Number, required: true, min: 1, max: 200 },
    totalFlats: { type: Number, required: true, min: 1, max: 2000 },
    assignedPresidentId: { type: Schema.Types.ObjectId, ref: 'User' },
    contactEmail: { type: String, lowercase: true, trim: true },
    contactPhone: { type: String, trim: true },
    status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' },
    isActive: { type: Boolean, default: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

wingSchema.index({ societyId: 1, code: 1 }, { unique: true });

export const Wing = mongoose.model<IWing>('Wing', wingSchema, 'wings');
