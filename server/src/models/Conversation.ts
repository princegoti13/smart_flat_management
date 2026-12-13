import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IConversation extends Document {
  societyId: Types.ObjectId;
  wingId?: Types.ObjectId;
  conversationType: 'DIRECT' | 'MEETING_GROUP';
  title?: string;
  meetingId?: Types.ObjectId;
  participantIds: Types.ObjectId[];
  lastMessageAt?: Date;
  lastMessagePreview?: string;
  isActive: boolean;
}

const conversationSchema = new Schema<IConversation>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing' },
    conversationType: { type: String, enum: ['DIRECT', 'MEETING_GROUP'], default: 'DIRECT' },
    title: { type: String },
    meetingId: { type: Schema.Types.ObjectId, ref: 'Meeting' },
    participantIds: [{ type: Schema.Types.ObjectId, ref: 'User', required: true, index: true }],
    lastMessageAt: { type: Date },
    lastMessagePreview: { type: String },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Conversation = mongoose.model<IConversation>(
  'Conversation',
  conversationSchema,
  'conversations'
);

export interface IMessage extends Document {
  societyId: Types.ObjectId;
  conversationId: Types.ObjectId;
  senderId: Types.ObjectId;
  text?: string;
  attachmentUrl?: string;
  attachmentType?: 'IMAGE' | 'DOCUMENT';
  readByUserIds: Types.ObjectId[];
  isReported: boolean;
  reportReason?: string;
}

const messageSchema = new Schema<IMessage>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    conversationId: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true, index: true },
    senderId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String },
    attachmentUrl: { type: String },
    attachmentType: { type: String, enum: ['IMAGE', 'DOCUMENT'] },
    readByUserIds: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    isReported: { type: Boolean, default: false },
    reportReason: { type: String },
  },
  { timestamps: true }
);

export const Message = mongoose.model<IMessage>('Message', messageSchema, 'messages');
