import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IOwnershipRecord extends Document {
  societyId: Types.ObjectId;
  wingId: Types.ObjectId;
  flatId: Types.ObjectId;
  userId: Types.ObjectId;
  startDate: Date;
  endDate?: Date;
  isCurrent: boolean;
  verificationStatus: 'PENDING' | 'VERIFIED' | 'REJECTED';
  transferNotes?: string;
  documentIds: Types.ObjectId[];
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
}

const ownershipRecordSchema = new Schema<IOwnershipRecord>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing', required: true, index: true },
    flatId: { type: Schema.Types.ObjectId, ref: 'Flat', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    startDate: { type: Date, required: true, default: Date.now },
    endDate: { type: Date },
    isCurrent: { type: Boolean, default: true },
    verificationStatus: {
      type: String,
      enum: ['PENDING', 'VERIFIED', 'REJECTED'],
      default: 'VERIFIED',
    },
    transferNotes: { type: String },
    documentIds: [{ type: Schema.Types.ObjectId, ref: 'Document' }],
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

ownershipRecordSchema.index({ flatId: 1, isCurrent: 1 });

export const OwnershipRecord = mongoose.model<IOwnershipRecord>(
  'OwnershipRecord',
  ownershipRecordSchema,
  'ownership_records'
);
