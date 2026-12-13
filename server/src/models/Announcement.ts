import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IAnnouncement extends Document {
  societyId: Types.ObjectId;
  wingId?: Types.ObjectId;
  title: string;
  body: string;
  translations?: {
    en?: { title: string; body: string };
    gu?: { title: string; body: string };
    hi?: { title: string; body: string };
  };
  category: string;
  priority: 'NORMAL' | 'HIGH' | 'URGENT';
  targetAudience:
    | 'ALL_SOCIETY'
    | 'SELECTED_WINGS'
    | 'WING_PRESIDENTS'
    | 'ALL_WING'
    | 'SELECTED_FLATS'
    | 'OWNERS_ONLY'
    | 'TENANTS_ONLY';
  targetWingIds: Types.ObjectId[];
  targetFlatIds: Types.ObjectId[];
  attachments: string[];
  scheduledPublishAt: Date;
  expiresAt?: Date;
  requireAcknowledgment: boolean;
  readByUserIds: Types.ObjectId[];
  acknowledgedByUserIds: Types.ObjectId[];
  isPublished: boolean;
  isDemo?: boolean;
  createdBy: Types.ObjectId;
  updatedBy?: Types.ObjectId;
}

const announcementSchema = new Schema<IAnnouncement>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing', index: true },
    title: { type: String, required: true, trim: true },
    body: { type: String, required: true },
    translations: {
      en: { title: String, body: String },
      gu: { title: String, body: String },
      hi: { title: String, body: String },
    },
    category: { type: String, default: 'General Notice' },
    priority: { type: String, enum: ['NORMAL', 'HIGH', 'URGENT'], default: 'NORMAL' },
    targetAudience: {
      type: String,
      enum: [
        'ALL_SOCIETY',
        'SELECTED_WINGS',
        'WING_PRESIDENTS',
        'ALL_WING',
        'SELECTED_FLATS',
        'OWNERS_ONLY',
        'TENANTS_ONLY',
      ],
      default: 'ALL_SOCIETY',
    },
    targetWingIds: [{ type: Schema.Types.ObjectId, ref: 'Wing' }],
    targetFlatIds: [{ type: Schema.Types.ObjectId, ref: 'Flat' }],
    attachments: [{ type: String }],
    scheduledPublishAt: { type: Date, default: Date.now },
    expiresAt: { type: Date },
    requireAcknowledgment: { type: Boolean, default: false },
    readByUserIds: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    acknowledgedByUserIds: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    isPublished: { type: Boolean, default: true },
    isDemo: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export const Announcement = mongoose.model<IAnnouncement>(
  'Announcement',
  announcementSchema,
  'announcements'
);
