import mongoose, { Schema, Document, Types } from 'mongoose';

export interface INotification extends Document {
  societyId: Types.ObjectId;
  wingId?: Types.ObjectId;
  recipientUserId: Types.ObjectId;
  title: string;
  message: string;
  type: 'MAINTENANCE' | 'PAYMENT' | 'COMPLAINT' | 'EXPENSE' | 'EVENT' | 'MEETING' | 'ANNOUNCEMENT' | 'EMERGENCY' | 'SYSTEM';
  linkUrl?: string;
  isRead: boolean;
  channels: {
    inApp: 'SENT';
    email?: 'SENT' | 'SKIPPED_NOT_CONFIGURED' | 'FAILED';
    whatsapp?: 'SENT' | 'SKIPPED_NOT_CONFIGURED' | 'FAILED';
  };
}

const notificationSchema = new Schema<INotification>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing' },
    recipientUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    type: {
      type: String,
      enum: ['MAINTENANCE', 'PAYMENT', 'COMPLAINT', 'EXPENSE', 'EVENT', 'MEETING', 'ANNOUNCEMENT', 'EMERGENCY', 'SYSTEM'],
      default: 'SYSTEM',
    },
    linkUrl: { type: String },
    isRead: { type: Boolean, default: false, index: true },
    channels: {
      inApp: { type: String, default: 'SENT' },
      email: { type: String, enum: ['SENT', 'SKIPPED_NOT_CONFIGURED', 'FAILED'] },
      whatsapp: { type: String, enum: ['SENT', 'SKIPPED_NOT_CONFIGURED', 'FAILED'] },
    },
  },
  { timestamps: true }
);

export const Notification = mongoose.model<INotification>(
  'Notification',
  notificationSchema,
  'notifications'
);
