import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IDocumentFile extends Document {
  societyId: Types.ObjectId;
  wingId?: Types.ObjectId;
  flatId?: Types.ObjectId;
  ownerUserId?: Types.ObjectId;
  title: string;
  category:
    | 'Society Registration'
    | 'Society Rules'
    | 'Meeting Minutes'
    | 'Financial Report'
    | 'Audit Report'
    | 'Vendor Agreement'
    | 'AMC Contract'
    | 'Insurance'
    | 'Building Document'
    | 'NOC'
    | 'Invoice'
    | 'Receipt'
    | 'Identity / Tenancy'
    | 'Other';
  description?: string;
  storageFileName: string;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  accessScope: 'PUBLIC_SOCIETY' | 'WING_ONLY' | 'FLAT_PRIVATE' | 'PRESIDENTS_ONLY';
  version: number;
  versionHistory: Array<{
    version: number;
    storageFileName: string;
    uploadedBy: Types.ObjectId;
    uploadedAt: Date;
  }>;
  expiresAt?: Date;
  isActive: boolean;
  createdBy: Types.ObjectId;
  updatedBy?: Types.ObjectId;
}

const documentFileSchema = new Schema<IDocumentFile>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing', index: true },
    flatId: { type: Schema.Types.ObjectId, ref: 'Flat', index: true },
    ownerUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    title: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: [
        'Society Registration',
        'Society Rules',
        'Meeting Minutes',
        'Financial Report',
        'Audit Report',
        'Vendor Agreement',
        'AMC Contract',
        'Insurance',
        'Building Document',
        'NOC',
        'Invoice',
        'Receipt',
        'Identity / Tenancy',
        'Other',
      ],
      required: true,
    },
    description: { type: String },
    storageFileName: { type: String, required: true },
    originalFileName: { type: String, required: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    accessScope: {
      type: String,
      enum: ['PUBLIC_SOCIETY', 'WING_ONLY', 'FLAT_PRIVATE', 'PRESIDENTS_ONLY'],
      default: 'PRESIDENTS_ONLY',
    },
    version: { type: Number, default: 1 },
    versionHistory: [
      {
        version: Number,
        storageFileName: String,
        uploadedBy: { type: Schema.Types.ObjectId, ref: 'User' },
        uploadedAt: Date,
      },
    ],
    expiresAt: { type: Date },
    isActive: { type: Boolean, default: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export const DocumentFile = mongoose.model<IDocumentFile>(
  'DocumentFile',
  documentFileSchema,
  'documents'
);

export interface IDocumentRequest extends Document {
  societyId: Types.ObjectId;
  wingId?: Types.ObjectId;
  flatId?: Types.ObjectId;
  requestedBy: Types.ObjectId;
  documentType: string;
  purpose: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'ISSUED';
  issuedDocumentId?: Types.ObjectId;
  reviewedBy?: Types.ObjectId;
  reviewNotes?: string;
}

const documentRequestSchema = new Schema<IDocumentRequest>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing' },
    flatId: { type: Schema.Types.ObjectId, ref: 'Flat' },
    requestedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    documentType: { type: String, required: true },
    purpose: { type: String, required: true },
    status: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'REJECTED', 'ISSUED'],
      default: 'PENDING',
    },
    issuedDocumentId: { type: Schema.Types.ObjectId, ref: 'DocumentFile' },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reviewNotes: { type: String },
  },
  { timestamps: true }
);

export const DocumentRequest = mongoose.model<IDocumentRequest>(
  'DocumentRequest',
  documentRequestSchema,
  'document_requests'
);
