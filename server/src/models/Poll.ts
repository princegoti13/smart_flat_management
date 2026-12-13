import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IPoll extends Document {
  societyId: Types.ObjectId;
  wingId?: Types.ObjectId;
  scope: 'SOCIETY' | 'WING';
  pollKind: 'INFORMAL_POLL' | 'FORMAL_RESOLUTION';
  title: string;
  description: string;
  options: Array<{ id: string; label: string }>;
  eligibleVoterRule: 'ALL_MEMBERS' | 'OWNERS_ONLY' | 'ONE_PER_FLAT';
  isAnonymous: boolean;
  startDate: Date;
  endDate: Date;
  resultsPublished: boolean;
  status: 'ACTIVE' | 'CLOSED';
  isDemo?: boolean;
  createdBy: Types.ObjectId;
  updatedBy?: Types.ObjectId;
}

const pollSchema = new Schema<IPoll>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing', index: true },
    scope: { type: String, enum: ['SOCIETY', 'WING'], default: 'SOCIETY' },
    pollKind: {
      type: String,
      enum: ['INFORMAL_POLL', 'FORMAL_RESOLUTION'],
      default: 'INFORMAL_POLL',
    },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    options: [
      {
        id: { type: String, required: true },
        label: { type: String, required: true },
      },
    ],
    eligibleVoterRule: {
      type: String,
      enum: ['ALL_MEMBERS', 'OWNERS_ONLY', 'ONE_PER_FLAT'],
      default: 'ONE_PER_FLAT',
    },
    isAnonymous: { type: Boolean, default: false },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    resultsPublished: { type: Boolean, default: true },
    status: { type: String, enum: ['ACTIVE', 'CLOSED'], default: 'ACTIVE' },
    isDemo: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export const Poll = mongoose.model<IPoll>('Poll', pollSchema, 'polls');

export interface IVote extends Document {
  societyId: Types.ObjectId;
  pollId: Types.ObjectId;
  userId: Types.ObjectId;
  flatId?: Types.ObjectId;
  voterKey: string; // flatId (when ONE_PER_FLAT) or userId
  optionId: string;
}

const voteSchema = new Schema<IVote>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    pollId: { type: Schema.Types.ObjectId, ref: 'Poll', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    flatId: { type: Schema.Types.ObjectId, ref: 'Flat' },
    voterKey: { type: String, required: true },
    optionId: { type: String, required: true },
  },
  { timestamps: true }
);

// Strictly prevent duplicate voting per poll & voterKey
voteSchema.index({ pollId: 1, voterKey: 1 }, { unique: true });

export const Vote = mongoose.model<IVote>('Vote', voteSchema, 'votes');
