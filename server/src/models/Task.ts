import mongoose, { Schema, Document, Types } from 'mongoose';

export interface ITask extends Document {
  societyId: Types.ObjectId;
  wingId?: Types.ObjectId;
  title: string;
  description?: string;
  taskType: 'SOCIETY_TASK' | 'WING_TASK' | 'APPROVAL_REQUEST';
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  assignedToUserId?: Types.ObjectId;
  dueDate?: Date;
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'REJECTED';
  createdBy: Types.ObjectId;
  completedAt?: Date;
}

const taskSchema = new Schema<ITask>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing', index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String },
    taskType: {
      type: String,
      enum: ['SOCIETY_TASK', 'WING_TASK', 'APPROVAL_REQUEST'],
      default: 'SOCIETY_TASK',
    },
    priority: { type: String, enum: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'], default: 'MEDIUM' },
    assignedToUserId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    dueDate: { type: Date },
    status: {
      type: String,
      enum: ['PENDING', 'IN_PROGRESS', 'COMPLETED', 'REJECTED'],
      default: 'PENDING',
    },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    completedAt: { type: Date },
  },
  { timestamps: true }
);

export const Task = mongoose.model<ITask>('Task', taskSchema, 'tasks');
