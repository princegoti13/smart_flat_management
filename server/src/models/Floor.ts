import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IFloor extends Document {
  societyId: Types.ObjectId;
  wingId: Types.ObjectId;
  floorNumber: number;
  label: string;
  isActive: boolean;
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
}

const floorSchema = new Schema<IFloor>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing', required: true, index: true },
    floorNumber: { type: Number, required: true, min: -5, max: 200 },
    label: { type: String, required: true, trim: true },
    isActive: { type: Boolean, default: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

floorSchema.index({ wingId: 1, floorNumber: 1 }, { unique: true });

export const Floor = mongoose.model<IFloor>('Floor', floorSchema, 'floors');
