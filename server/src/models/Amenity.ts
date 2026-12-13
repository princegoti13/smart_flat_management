import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IAmenity extends Document {
  societyId: Types.ObjectId;
  name: string;
  category:
    | 'Clubhouse'
    | 'Gym'
    | 'Swimming Pool'
    | 'Garden'
    | 'Party Hall'
    | 'Community Hall'
    | 'Indoor Games'
    | 'Sports Court'
    | 'Other';
  description?: string;
  openingHours: string;
  capacity: number;
  hourlyChargePaise: number;
  requiresApproval: boolean;
  rules: string[];
  status: 'OPEN' | 'MAINTENANCE' | 'CLOSED';
  isActive: boolean;
}

const amenitySchema = new Schema<IAmenity>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    name: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: [
        'Clubhouse',
        'Gym',
        'Swimming Pool',
        'Garden',
        'Party Hall',
        'Community Hall',
        'Indoor Games',
        'Sports Court',
        'Other',
      ],
      required: true,
    },
    description: { type: String },
    openingHours: { type: String, default: '06:00 AM - 10:00 PM' },
    capacity: { type: Number, default: 20, min: 1 },
    hourlyChargePaise: { type: Number, default: 0, min: 0 },
    requiresApproval: { type: Boolean, default: false },
    rules: [{ type: String }],
    status: { type: String, enum: ['OPEN', 'MAINTENANCE', 'CLOSED'], default: 'OPEN' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Amenity = mongoose.model<IAmenity>('Amenity', amenitySchema, 'amenities');

export interface IAmenityBooking extends Document {
  societyId: Types.ObjectId;
  wingId?: Types.ObjectId;
  flatId?: Types.ObjectId;
  amenityId: Types.ObjectId;
  userId: Types.ObjectId;
  bookingDate: string; // YYYY-MM-DD in Asia/Kolkata
  slotKey: string; // e.g. 18:00-20:00
  startTime: Date;
  endTime: Date;
  guestsCount: number;
  chargePaise: number;
  paymentStatus: 'FREE' | 'UNPAID' | 'PAID';
  status: 'PENDING_APPROVAL' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED';
  confirmationCode: string;
  feedbackRating?: number;
  feedbackComment?: string;
}

const amenityBookingSchema = new Schema<IAmenityBooking>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing' },
    flatId: { type: Schema.Types.ObjectId, ref: 'Flat' },
    amenityId: { type: Schema.Types.ObjectId, ref: 'Amenity', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    bookingDate: { type: String, required: true, index: true },
    slotKey: { type: String, required: true },
    startTime: { type: Date, required: true },
    endTime: { type: Date, required: true },
    guestsCount: { type: Number, default: 1, min: 1 },
    chargePaise: { type: Number, default: 0, min: 0 },
    paymentStatus: { type: String, enum: ['FREE', 'UNPAID', 'PAID'], default: 'FREE' },
    status: {
      type: String,
      enum: ['PENDING_APPROVAL', 'CONFIRMED', 'CANCELLED', 'COMPLETED'],
      default: 'CONFIRMED',
    },
    confirmationCode: { type: String, required: true, unique: true },
    feedbackRating: { type: Number, min: 1, max: 5 },
    feedbackComment: { type: String },
  },
  { timestamps: true }
);

// Atomic prevention of double booking for the same amenity, date, and slot when not cancelled
amenityBookingSchema.index(
  { amenityId: 1, bookingDate: 1, slotKey: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ['PENDING_APPROVAL', 'CONFIRMED'] } },
  }
);

export const AmenityBooking = mongoose.model<IAmenityBooking>(
  'AmenityBooking',
  amenityBookingSchema,
  'amenity_bookings'
);
