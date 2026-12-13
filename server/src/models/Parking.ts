import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IParkingSlot extends Document {
  societyId: Types.ObjectId;
  wingId?: Types.ObjectId;
  slotNumber: string;
  zone: string;
  slotType: 'TWO_WHEELER' | 'FOUR_WHEELER' | 'EV' | 'ACCESSIBLE' | 'VISITOR';
  assignedFlatId?: Types.ObjectId;
  status: 'AVAILABLE' | 'ASSIGNED' | 'MAINTENANCE';
  isActive: boolean;
}

const parkingSlotSchema = new Schema<IParkingSlot>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing', index: true },
    slotNumber: { type: String, required: true, uppercase: true, trim: true },
    zone: { type: String, default: 'Basement 1' },
    slotType: {
      type: String,
      enum: ['TWO_WHEELER', 'FOUR_WHEELER', 'EV', 'ACCESSIBLE', 'VISITOR'],
      required: true,
    },
    assignedFlatId: { type: Schema.Types.ObjectId, ref: 'Flat', index: true },
    status: { type: String, enum: ['AVAILABLE', 'ASSIGNED', 'MAINTENANCE'], default: 'AVAILABLE' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

parkingSlotSchema.index({ societyId: 1, slotNumber: 1 }, { unique: true });

export const ParkingSlot = mongoose.model<IParkingSlot>(
  'ParkingSlot',
  parkingSlotSchema,
  'parking_slots'
);

export interface IParkingReservation extends Document {
  societyId: Types.ObjectId;
  wingId?: Types.ObjectId;
  flatId: Types.ObjectId;
  slotId: Types.ObjectId;
  requestedBy: Types.ObjectId;
  guestName: string;
  vehicleNumber: string;
  startTime: Date;
  endTime: Date;
  qrToken: string;
  status: 'CONFIRMED' | 'CANCELLED' | 'COMPLETED';
}

const parkingReservationSchema = new Schema<IParkingReservation>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing' },
    flatId: { type: Schema.Types.ObjectId, ref: 'Flat', required: true },
    slotId: { type: Schema.Types.ObjectId, ref: 'ParkingSlot', required: true, index: true },
    requestedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    guestName: { type: String, required: true },
    vehicleNumber: { type: String, required: true, uppercase: true },
    startTime: { type: Date, required: true },
    endTime: { type: Date, required: true },
    qrToken: { type: String, required: true, unique: true },
    status: { type: String, enum: ['CONFIRMED', 'CANCELLED', 'COMPLETED'], default: 'CONFIRMED' },
  },
  { timestamps: true }
);

export const ParkingReservation = mongoose.model<IParkingReservation>(
  'ParkingReservation',
  parkingReservationSchema,
  'parking_reservations'
);
