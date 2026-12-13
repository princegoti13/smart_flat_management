import mongoose, { Schema, Document, Types } from 'mongoose';
import { COMPLAINT_CATEGORIES, COMPLAINT_STATUSES } from '../utils/constants.js';

export interface IComplaint extends Document {
  societyId: Types.ObjectId;
  wingId?: Types.ObjectId;
  flatId?: Types.ObjectId;
  reportedBy: Types.ObjectId;
  ticketNumber: string;
  title: string;
  description: string;
  category: (typeof COMPLAINT_CATEGORIES)[number];
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'EMERGENCY';
  visibility: 'PRIVATE' | 'WING' | 'SOCIETY';
  scopeLevel: 'WING' | 'SOCIETY';
  status: (typeof COMPLAINT_STATUSES)[number];
  assignedToUserId?: Types.ObjectId;
  assignedWorkerId?: Types.ObjectId;
  attachments: string[];
  completionAttachments: string[];
  estimatedCostPaise?: number;
  actualCostPaise?: number;
  aiSuggestion?: {
    suggestedCategory?: string;
    suggestedPriority?: string;
    suggestedWorkerCategory?: string;
    isEmergencyRuleTriggered?: boolean;
    confidence?: number;
  };
  updates: Array<{
    status: string;
    message: string;
    by: Types.ObjectId;
    at: Date;
  }>;
  escalatedToMainPresident: boolean;
  escalatedAt?: Date;
  resolvedAt?: Date;
  rating?: number;
  feedbackText?: string;
  isDemo?: boolean;
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
}

const complaintSchema = new Schema<IComplaint>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing', index: true },
    flatId: { type: Schema.Types.ObjectId, ref: 'Flat', index: true },
    reportedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    ticketNumber: { type: String, required: true, unique: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    category: { type: String, enum: COMPLAINT_CATEGORIES, required: true, index: true },
    priority: {
      type: String,
      enum: ['LOW', 'MEDIUM', 'HIGH', 'EMERGENCY'],
      default: 'MEDIUM',
      index: true,
    },
    visibility: { type: String, enum: ['PRIVATE', 'WING', 'SOCIETY'], default: 'WING' },
    scopeLevel: { type: String, enum: ['WING', 'SOCIETY'], default: 'WING' },
    status: { type: String, enum: COMPLAINT_STATUSES, default: 'Open', index: true },
    assignedToUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    assignedWorkerId: { type: Schema.Types.ObjectId, ref: 'Worker' },
    attachments: [{ type: String }],
    completionAttachments: [{ type: String }],
    estimatedCostPaise: { type: Number, min: 0 },
    actualCostPaise: { type: Number, min: 0 },
    aiSuggestion: {
      suggestedCategory: String,
      suggestedPriority: String,
      suggestedWorkerCategory: String,
      isEmergencyRuleTriggered: Boolean,
      confidence: Number,
    },
    updates: [
      {
        status: { type: String, required: true },
        message: { type: String, required: true },
        by: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        at: { type: Date, default: Date.now },
      },
    ],
    escalatedToMainPresident: { type: Boolean, default: false },
    escalatedAt: { type: Date },
    resolvedAt: { type: Date },
    rating: { type: Number, min: 1, max: 5 },
    feedbackText: { type: String },
    isDemo: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

complaintSchema.index({ societyId: 1, status: 1, createdAt: -1 });

export const Complaint = mongoose.model<IComplaint>('Complaint', complaintSchema, 'complaints');
