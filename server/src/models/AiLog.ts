import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IAiConversation extends Document {
  societyId: Types.ObjectId;
  wingId?: Types.ObjectId;
  userId: Types.ObjectId;
  language: 'en' | 'gu' | 'hi';
  messages: Array<{
    role: 'user' | 'assistant';
    content: string;
    provider: 'OPENAI' | 'GEMINI' | 'FASTAPI' | 'RULE_BASED';
    dataRefs?: string[];
    at: Date;
  }>;
}

const aiConversationSchema = new Schema<IAiConversation>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing' },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    language: { type: String, enum: ['en', 'gu', 'hi'], default: 'en' },
    messages: [
      {
        role: { type: String, enum: ['user', 'assistant'], required: true },
        content: { type: String, required: true },
        provider: { type: String, enum: ['OPENAI', 'GEMINI', 'FASTAPI', 'RULE_BASED'], default: 'RULE_BASED' },
        dataRefs: [{ type: String }],
        at: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

export const AiConversation = mongoose.model<IAiConversation>(
  'AiConversation',
  aiConversationSchema,
  'ai_conversations'
);

export interface IAiAnalysisLog extends Document {
  societyId: Types.ObjectId;
  wingId?: Types.ObjectId;
  userId: Types.ObjectId;
  feature: 'ASSISTANT' | 'COMPLAINT_CLASSIFY' | 'BILL_OCR' | 'EXPENSE_ANALYSIS' | 'FORECAST' | 'PREDICTIVE_MAINTENANCE' | 'NOTICE_GEN' | 'MEETING_SUMMARY' | 'EVENT_PLANNER' | 'SMART_SEARCH' | 'REPORT_GEN';
  provider: string;
  inputSummary: string;
  outputSummary: string;
  fallbackUsed: boolean;
}

const aiAnalysisLogSchema = new Schema<IAiAnalysisLog>(
  {
    societyId: { type: Schema.Types.ObjectId, ref: 'Society', required: true, index: true },
    wingId: { type: Schema.Types.ObjectId, ref: 'Wing' },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    feature: { type: String, required: true },
    provider: { type: String, required: true },
    inputSummary: { type: String, required: true },
    outputSummary: { type: String, required: true },
    fallbackUsed: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const AiAnalysisLog = mongoose.model<IAiAnalysisLog>(
  'AiAnalysisLog',
  aiAnalysisLogSchema,
  'ai_analysis_logs'
);
