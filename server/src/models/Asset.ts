import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IAsset extends Document {
  societyId: Types.ObjectId;
  wingId?: Types.ObjectId;
  name: string;
  assetType:
    | 'Lift'
    | 'Water Pump'
    | 'Water Tank'
    | 'Generator'
    | 'CCTV'
    | 'Fire Safety'
    | 'Solar Panel'
    | 'Common Lighting'
    | 'Gym Equipment'
    | 'Swimming Pool Equipment'
    | 'Security Equipment'
    | 'Utility Meter';
  location: string;
  purchaseDate?: Date;
  installationDate?: Date;
  purchaseCostPaise: number;
  warrantyExpirationDate?: Date;
  amcDetails?: string;
  amcExpirationDate?: Date;
  lastServiceDate?: Date;
  nextServiceDate?: Date;
  assignedVendorId?: Types.ObjectId;
  condition: 'EXCELLENT' | 'GOOD' | 'FAIR' | 'NEEDS_SERVICE' | 'OUT_OF_ORDER';
  totalMaintenanceCostPaise: number;
  serviceHistory: Array<{
    serviceDate: Date;
    description: string;
    costPaise: number;
    vendorName?: string;
    recordedBy: Types.ObjectId;
  }>;
  meterReadings: Array<{
    readingDate: Date;
    value: number;
    unit: string;
    source: 'MANUAL' | 'IOT_API';
    recordedBy?: Types.ObjectId;
  }>;
  isActive: boolean;
  isDemo?: boolean;
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
}

const assetSchema = new Schema<IAsset>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing', index: true },
    name: { type: String, required: true, trim: true },
    assetType: {
      type: String,
      enum: [
        'Lift',
        'Water Pump',
        'Water Tank',
        'Generator',
        'CCTV',
        'Fire Safety',
        'Solar Panel',
        'Common Lighting',
        'Gym Equipment',
        'Swimming Pool Equipment',
        'Security Equipment',
        'Utility Meter',
      ],
      required: true,
    },
    location: { type: String, required: true },
    purchaseDate: { type: Date },
    installationDate: { type: Date },
    purchaseCostPaise: { type: Number, default: 0, min: 0 },
    warrantyExpirationDate: { type: Date },
    amcDetails: { type: String },
    amcExpirationDate: { type: Date },
    lastServiceDate: { type: Date },
    nextServiceDate: { type: Date, index: true },
    assignedVendorId: { type: Schema.Types.ObjectId, ref: 'Worker' },
    condition: {
      type: String,
      enum: ['EXCELLENT', 'GOOD', 'FAIR', 'NEEDS_SERVICE', 'OUT_OF_ORDER'],
      default: 'GOOD',
    },
    totalMaintenanceCostPaise: { type: Number, default: 0, min: 0 },
    serviceHistory: [
      {
        serviceDate: { type: Date, required: true },
        description: { type: String, required: true },
        costPaise: { type: Number, default: 0, min: 0 },
        vendorName: { type: String },
        recordedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
      },
    ],
    meterReadings: [
      {
        readingDate: { type: Date, required: true },
        value: { type: Number, required: true },
        unit: { type: String, default: 'kWh' },
        source: { type: String, enum: ['MANUAL', 'IOT_API'], default: 'MANUAL' },
        recordedBy: { type: Schema.Types.ObjectId, ref: 'User' },
      },
    ],
    isActive: { type: Boolean, default: true },
    isDemo: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export const Asset = mongoose.model<IAsset>('Asset', assetSchema, 'assets');
