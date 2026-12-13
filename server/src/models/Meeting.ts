import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IMeeting extends Document {
  societyId: Types.ObjectId;
  wingId?: Types.ObjectId;
  scope: 'SOCIETY_GENERAL' | 'WING_PRESIDENTS' | 'WING_MEMBERS';
  title: string;
  agenda: string[];
  scheduledAt: Date;
  location: string;
  onlineMeetingLink?: string;
  invitedUserIds: Types.ObjectId[];
  attendance: Array<{
    userId: Types.ObjectId;
    rsvpStatus: 'GOING' | 'DECLINED' | 'MAYBE';
    attended: boolean;
  }>;
  minutesText?: string;
  aiSummary?: string;
  decisions: string[];
  actionItems: Array<{
    title: string;
    assignedToUserId?: Types.ObjectId;
    dueDate?: Date;
    status: 'PENDING' | 'COMPLETED';
  }>;
  minutesPublished: boolean;
  documentUrls: string[];
  status: 'SCHEDULED' | 'COMPLETED' | 'CANCELLED';
  isDemo?: boolean;
  createdBy: Types.ObjectId;
  updatedBy?: Types.ObjectId;
}

const meetingSchema = new Schema<IMeeting>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing', index: true },
    scope: {
      type: String,
      enum: ['SOCIETY_GENERAL', 'WING_PRESIDENTS', 'WING_MEMBERS'],
      required: true,
    },
    title: { type: String, required: true, trim: true },
    agenda: [{ type: String }],
    scheduledAt: { type: Date, required: true, index: true },
    location: { type: String, required: true },
    onlineMeetingLink: { type: String },
    invitedUserIds: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    attendance: [
      {
        userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        rsvpStatus: { type: String, enum: ['GOING', 'DECLINED', 'MAYBE'], default: 'GOING' },
        attended: { type: Boolean, default: false },
      },
    ],
    minutesText: { type: String },
    aiSummary: { type: String },
    decisions: [{ type: String }],
    actionItems: [
      {
        title: { type: String, required: true },
        assignedToUserId: { type: Schema.Types.ObjectId, ref: 'User' },
        dueDate: Date,
        status: { type: String, enum: ['PENDING', 'COMPLETED'], default: 'PENDING' },
      },
    ],
    minutesPublished: { type: Boolean, default: false },
    documentUrls: [{ type: String }],
    status: { type: String, enum: ['SCHEDULED', 'COMPLETED', 'CANCELLED'], default: 'SCHEDULED' },
    isDemo: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export const Meeting = mongoose.model<IMeeting>('Meeting', meetingSchema, 'meetings');
