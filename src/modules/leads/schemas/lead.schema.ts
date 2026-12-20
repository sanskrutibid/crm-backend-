import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { User } from '../../users/schemas/user.schema';
import { Contact } from '../../contacts/schemas/contact.schema';

export type LeadDocument = Lead & Document;

export enum LeadTemperature {
  COLD = 'Cold',
  WARM = 'Warm',
  HOT = 'Hot',
}

export enum LeadStatus {
  IN_PROGRESS = 'In Progress',
  WON = 'Won',
  LOST = 'Lost',
}

export enum LeadVisibility {
  PRIVATE = 'Private',
  BRANCH = 'Branch',
}

@Schema({
  timestamps: true,
  toJSON: {
    transform: (doc, ret: any) => {
      ret.id = ret._id.toString();
      delete ret._id;
      delete ret.__v;
      return ret;
    },
  },
})
export class Lead {
  // ==========================================
  // 1. Lead Information (Step 1)
  // ==========================================
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'Contact',
    required: true,
    index: true,
  })
  contactId: Contact; // Labeled "Contact*" (links to registered contact profiles)

  @Prop({ required: true, trim: true })
  requirement: string; // "Please enter customer basic requirement..."

  @Prop({ required: true, trim: true })
  followupNote: string; // "Please enter followup note..."

  @Prop({ required: true, trim: true, index: true })
  scheduleDate: string; // e.g. "2026-05-26" or "26-May-2026"

  @Prop({ required: true, trim: true })
  scheduleTime: string; // e.g. "4:34pm"

  @Prop({ type: Number, default: 1.0 })
  score: number; // Labeled Score(%)[1.00]

  // ==========================================
  // 2. Save and Publish Settings (Step 2)
  // ==========================================
  @Prop({ trim: true })
  keywords?: string; // Labeled "Keywords"

  @Prop({ trim: true })
  folder?: string;

  @Prop({ required: true, trim: true, index: true })
  source: string; // Labeled "Source*"

  @Prop({ required: true, trim: true, index: true })
  branch: string; // Labeled "Branch*"

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'User',
    required: false,
    index: true,
  })
  assignedTo?: User; // Labeled "Assignee*"

  @Prop({ type: Boolean, default: false })
  sendWhatsAppToAssignee: boolean;

  @Prop({ type: Boolean, default: false })
  sendEmailToAssignee: boolean;

  @Prop({ type: Boolean, default: false })
  sendWhatsAppToCustomer: boolean;

  @Prop({ type: Boolean, default: false })
  sendEmailToCustomer: boolean;

  @Prop({
    required: true,
    enum: LeadVisibility,
    default: LeadVisibility.PRIVATE,
  })
  visibility: LeadVisibility;

  @Prop({ type: Boolean, default: false })
  termsShared: boolean;

  @Prop({ type: Boolean, default: false, index: true })
  isDuplicateHidden: boolean;

  // ==========================================
  // 3. Status Badges & Details (Screenshot 3 & 4)
  // ==========================================
  @Prop({
    required: true,
    enum: LeadTemperature,
    default: LeadTemperature.COLD,
    index: true,
  })
  temperature: LeadTemperature; // Labeled 'Cold', 'Warm', 'Hot'

  @Prop({
    required: true,
    enum: LeadStatus,
    default: LeadStatus.IN_PROGRESS,
    index: true,
  })
  status: LeadStatus; // Labeled 'In Progress', 'Won', 'Lost'

  @Prop({ trim: true, default: 'no response' })
  nextRemark?: string; // Labeled "Next Remark"

  @Prop({ trim: true, default: 'Said Not Looking Any Property Now' })
  outcome?: string; // Labeled "Outcome"

  @Prop({ trim: true })
  interestedIn?: string; // Labeled "Interested In"

  @Prop({ trim: true, default: 'Follow-Up Scheduled' })
  purpose?: string; // Labeled "Purpose"

  @Prop({ type: Date, default: Date.now, index: true })
  assignDate: Date; // Labeled "Assign Date"

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: false })
  createdBy?: User;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: false })
  updatedBy?: User;

  @Prop({
    type: [
      {
        visitor: { type: String, required: true },
        visitType: { type: String, required: true },
        module: { type: String, required: true },
        siteName: { type: String, required: true },
        otherName: { type: String },
        visitDate: { type: String, required: true },
        timeIn: { type: String, required: true },
        timeOut: { type: String, required: true },
        remark: { type: String },
        siteManager: { type: String, required: true },
        sourcingManager: { type: String },
        closingManager: { type: String },
        source: { type: String, required: true },
        branch: { type: String, required: true },
        assignee: { type: String, required: true },
        visitStatus: { type: String, required: true },
        sendSmsNotification: { type: Boolean, default: false },
        sendEmailNotification: { type: Boolean, default: false },
        visibility: { type: String, default: 'Private' },
        photograph: { type: String },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    default: [],
  })
  siteVisits: any[];

  @Prop({ trim: true })
  googleEventId?: string;

  // ==========================================
  // 4. LEADS DASHBOARD (NEW) — sab fields optional,
  //    purane pages / dashboard / reports par koi asar nahi.
  // ==========================================
  @Prop({ trim: true, index: true, unique: true, sparse: true })
  leadCode?: string; // "LD-10001"

  // 14-value dashboard status (New, Positive, Negative, Follow-up Required ...)
  // Purana `status` (In Progress / Won / Lost) alag rehta hai aur sync hota hai.
  @Prop({ trim: true, default: 'New', index: true })
  leadStage: string;

  @Prop({ trim: true, default: '' })
  dashOutcome?: string;

  // state, pref, req, seg, ptype, loc, prj, minB, maxB, bhk, size, purpose, poss, loan, note
  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  dashProfile: Record<string, any>;

  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  customFields: Record<string, string>;

  // { req:boolean, date:'YYYY-MM-DD', time:'HH:mm', emp:userKey, rem:string }
  @Prop({ type: MongooseSchema.Types.Mixed, default: { req: false } })
  dashFollowup: Record<string, any>;

  @Prop({ type: [MongooseSchema.Types.Mixed], default: [] })
  followupHistory: any[];

  @Prop({ type: [MongooseSchema.Types.Mixed], default: [] })
  remarks: any[];

  @Prop({ type: [MongooseSchema.Types.Mixed], default: [] })
  leadDocuments: any[];

  @Prop({
    type: [String],
    default: [
      'KYC Documents', 'Aadhaar Card', 'PAN Card', 'Property Documents',
      'Payment Proof', 'Agreement', 'Other Documents',
    ],
  })
  docFolders: string[];

  @Prop({ type: [MongooseSchema.Types.Mixed], default: [] })
  assignmentHistory: any[]; // [{d, f, t, by}]

  @Prop({ type: [MongooseSchema.Types.Mixed], default: [] })
  callLogs: any[]; // sirf telephony webhook se aayega

  @Prop({ type: [MongooseSchema.Types.Mixed], default: [] })
  activityLog: any[]; // [{type, by, ts, text}]
}

export const LeadSchema = SchemaFactory.createForClass(Lead);
