import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IVehicle extends Document {
  societyId: Types.ObjectId;
  wingId: Types.ObjectId;
  flatId: Types.ObjectId;
  ownerUserId: Types.ObjectId;
  registrationNumber: string;
  vehicleType: 'TWO_WHEELER' | 'FOUR_WHEELER' | 'EV' | 'OTHER';
  makeModel: string;
  color?: string;
  parkingSlotId?: Types.ObjectId;
  isActive: boolean;
}

const vehicleSchema = new Schema<IVehicle>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing', required: true, index: true },
    flatId: { type: Schema.Types.ObjectId, ref: 'Flat', required: true, index: true },
    ownerUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    registrationNumber: { type: String, required: true, uppercase: true, trim: true },
    vehicleType: {
      type: String,
      enum: ['TWO_WHEELER', 'FOUR_WHEELER', 'EV', 'OTHER'],
      required: true,
    },
    makeModel: { type: String, required: true },
    color: { type: String },
    parkingSlotId: { type: Schema.Types.ObjectId, ref: 'ParkingSlot' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

vehicleSchema.index({ societyId: 1, registrationNumber: 1 }, { unique: true });

export const Vehicle = mongoose.model<IVehicle>('Vehicle', vehicleSchema, 'vehicles');
