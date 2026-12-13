import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IEvent extends Document {
  societyId: Types.ObjectId;
  wingId?: Types.ObjectId;
  scope: 'SOCIETY' | 'WING';
  targetWingIds: Types.ObjectId[];
  title: string;
  description: string;
  category: string;
  bannerUrl?: string;
  photos: string[];
  startDate: Date;
  endDate: Date;
  venue: string;
  budgetPaise: number;
  contributionAmountPaise: number;
  actualExpensePaise: number;
  status: 'UPCOMING' | 'ONGOING' | 'COMPLETED' | 'CANCELLED';
  registrations: Array<{
    userId: Types.ObjectId;
    flatId?: Types.ObjectId;
    guestsCount: number;
    attended: boolean;
    paidContribution: boolean;
    registeredAt: Date;
  }>;
  feedbacks: Array<{
    userId: Types.ObjectId;
    rating: number;
    comment: string;
    at: Date;
  }>;
  isDemo?: boolean;
  createdBy: Types.ObjectId;
  updatedBy?: Types.ObjectId;
}

const eventSchema = new Schema<IEvent>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing', index: true },
    scope: { type: String, enum: ['SOCIETY', 'WING'], default: 'SOCIETY' },
    targetWingIds: [{ type: Schema.Types.ObjectId, ref: 'Wing' }],
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    category: { type: String, default: 'Cultural' },
    bannerUrl: { type: String },
    photos: [{ type: String }],
    startDate: { type: Date, required: true, index: true },
    endDate: { type: Date, required: true },
    venue: { type: String, required: true },
    budgetPaise: { type: Number, default: 0, min: 0 },
    contributionAmountPaise: { type: Number, default: 0, min: 0 },
    actualExpensePaise: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ['UPCOMING', 'ONGOING', 'COMPLETED', 'CANCELLED'],
      default: 'UPCOMING',
    },
    registrations: [
      {
        userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        flatId: { type: Schema.Types.ObjectId, ref: 'Flat' },
        guestsCount: { type: Number, default: 1, min: 1 },
        attended: { type: Boolean, default: false },
        paidContribution: { type: Boolean, default: false },
        registeredAt: { type: Date, default: Date.now },
      },
    ],
    feedbacks: [
      {
        userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        rating: { type: Number, min: 1, max: 5, required: true },
        comment: { type: String },
        at: { type: Date, default: Date.now },
      },
    ],
    isDemo: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export const Event = mongoose.model<IEvent>('Event', eventSchema, 'events');
