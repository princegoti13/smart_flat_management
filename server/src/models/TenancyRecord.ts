import mongoose, { Schema, Document, Types } from 'mongoose';

export interface ITenancyRecord extends Document {
  societyId: Types.ObjectId;
  wingId: Types.ObjectId;
  flatId: Types.ObjectId;
  userId: Types.ObjectId;
  ownerUserId?: Types.ObjectId;
  permanentAddress?: string;
  moveInDate: Date;
  expectedMoveOutDate?: Date;
  moveOutDate?: Date;
  agreementStartDate: Date;
  agreementEndDate: Date;
  isCurrent: boolean;
  verificationStatus: 'PENDING' | 'VERIFIED' | 'REJECTED';
  documentIds: Types.ObjectId[];
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
}

const tenancyRecordSchema = new Schema<ITenancyRecord>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing', required: true, index: true },
    flatId: { type: Schema.Types.ObjectId, ref: 'Flat', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    ownerUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    permanentAddress: { type: String },
    moveInDate: { type: Date, required: true },
    expectedMoveOutDate: { type: Date },
    moveOutDate: { type: Date },
    agreementStartDate: { type: Date, required: true },
    agreementEndDate: { type: Date, required: true },
    isCurrent: { type: Boolean, default: true },
    verificationStatus: {
      type: String,
      enum: ['PENDING', 'VERIFIED', 'REJECTED'],
      default: 'VERIFIED',
    },
    documentIds: [{ type: Schema.Types.ObjectId, ref: 'Document' }],
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

tenancyRecordSchema.index({ flatId: 1, isCurrent: 1 });
tenancyRecordSchema.index({ agreementEndDate: 1, isCurrent: 1 });

export const TenancyRecord = mongoose.model<ITenancyRecord>(
  'TenancyRecord',
  tenancyRecordSchema,
  'tenancy_records'
);
