import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type LeadDashboardConfigDocument = LeadDashboardConfig & Document;

/**
 * Leads Dashboard ki global settings (sirf ek document, key = 'default').
 *  - empExport    : Super Admin ne employees ko export allow kiya ya nahi
 *  - customFields : Super Admin ke banaye extra "Property requirement" fields
 */
@Schema({ timestamps: true, collection: 'lead_dashboard_config' })
export class LeadDashboardConfig {
  @Prop({ required: true, unique: true, default: 'default' })
  key: string;

  @Prop({ type: Boolean, default: false })
  empExport: boolean;

  @Prop({ type: [String], default: [] })
  customFields: string[];

  // LD-10001, LD-10002 ... agla lead code (atomic $inc se milta hai)
  @Prop({ type: Number, default: 10000 })
  leadSeq: number;
}

export const LeadDashboardConfigSchema =
  SchemaFactory.createForClass(LeadDashboardConfig);
