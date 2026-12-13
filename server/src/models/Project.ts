import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IProject extends Document {
  societyId: Types.ObjectId;
  wingId?: Types.ObjectId;
  title: string;
  category: string;
  description: string;
  estimatedBudgetPaise: number;
  actualSpentPaise: number;
  quotations: Array<{
    vendorName: string;
    amountPaise: number;
    notes?: string;
    attachmentUrl?: string;
  }>;
  milestones: Array<{
    title: string;
    dueDate?: Date;
    status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';
  }>;
  beforePhotos: string[];
  afterPhotos: string[];
  approvalStatus: 'PROPOSED' | 'VOTING' | 'APPROVED' | 'IN_PROGRESS' | 'COMPLETED' | 'REJECTED';
  approvedBy?: Types.ObjectId;
  progressPercent: number;
  completionReport?: string;
  createdBy: Types.ObjectId;
  updatedBy?: Types.ObjectId;
}

const projectSchema = new Schema<IProject>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing', index: true },
    title: { type: String, required: true, trim: true },
    category: { type: String, required: true },
    description: { type: String, required: true },
    estimatedBudgetPaise: { type: Number, required: true, min: 0 },
    actualSpentPaise: { type: Number, default: 0, min: 0 },
    quotations: [
      {
        vendorName: { type: String, required: true },
        amountPaise: { type: Number, required: true, min: 0 },
        notes: String,
        attachmentUrl: String,
      },
    ],
    milestones: [
      {
        title: { type: String, required: true },
        dueDate: Date,
        status: { type: String, enum: ['PENDING', 'IN_PROGRESS', 'COMPLETED'], default: 'PENDING' },
      },
    ],
    beforePhotos: [{ type: String }],
    afterPhotos: [{ type: String }],
    approvalStatus: {
      type: String,
      enum: ['PROPOSED', 'VOTING', 'APPROVED', 'IN_PROGRESS', 'COMPLETED', 'REJECTED'],
      default: 'PROPOSED',
    },
    approvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    progressPercent: { type: Number, default: 0, min: 0, max: 100 },
    completionReport: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export const Project = mongoose.model<IProject>('Project', projectSchema, 'projects');
