import mongoose, { Schema, Document } from 'mongoose';
import { SUPPORTED_LANGUAGES } from '../utils/constants.js';

export interface IUser extends Document {
  fullName: string;
  email: string;
  phone: string;
  passwordHash: string;
  profilePhotoUrl?: string;
  emergencyContact?: {
    name: string;
    phone: string;
    relation: string;
  };
  language: (typeof SUPPORTED_LANGUAGES)[number];
  isEmailVerified: boolean;
  emailVerificationToken?: string;
  passwordResetToken?: string;
  passwordResetExpires?: Date;
  twoFactorEnabled: boolean;
  failedLoginAttempts: number;
  lockUntil?: Date;
  lastLoginAt?: Date;
  isActive: boolean;
}

const userSchema = new Schema<IUser>(
  {
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, required: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    profilePhotoUrl: { type: String },
    emergencyContact: {
      name: String,
      phone: String,
      relation: String,
    },
    language: { type: String, enum: SUPPORTED_LANGUAGES, default: 'en' },
    isEmailVerified: { type: Boolean, default: false },
    emailVerificationToken: { type: String, select: false },
    passwordResetToken: { type: String, select: false },
    passwordResetExpires: { type: Date, select: false },
    twoFactorEnabled: { type: Boolean, default: false },
    failedLoginAttempts: { type: Number, default: 0 },
    lockUntil: { type: Date },
    lastLoginAt: { type: Date },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const User = mongoose.model<IUser>('User', userSchema, 'users');
