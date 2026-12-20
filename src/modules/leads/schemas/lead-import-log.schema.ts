import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type LeadImportLogDocument = LeadImportLog & Document;

/** Import Leads wizard ki history table ("IMP-001 ...") ke liye. */
@Schema({ timestamps: true, collection: 'lead_import_logs' })
export class LeadImportLog {
  @Prop({ required: true, unique: true })
  importId: string; // IMP-001

  @Prop({ trim: true })
  file: string;

  @Prop({ trim: true })
  by: string;

  @Prop({ type: Number, default: 0 })
  total: number;

  @Prop({ type: Number, default: 0 })
  ok: number;

  @Prop({ type: Number, default: 0 })
  bad: number;

  @Prop({ type: Number, default: 0 })
  dup: number;

  @Prop({ type: Number, default: 0 })
  unassigned: number;
}

export const LeadImportLogSchema = SchemaFactory.createForClass(LeadImportLog);
