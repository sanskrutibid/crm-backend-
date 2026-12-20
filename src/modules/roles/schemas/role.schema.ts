// [REPLACE] roles/schemas/role.schema.ts  -> accessPerms + description add hua hai
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type RoleDocument = Role & Document;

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
export class Role {
  @Prop({ required: true, unique: true, trim: true })
  name: string;

  /** Purana action matrix (lead_view, lead_add ...) - jaisa tha waisa */
  @Prop({ type: Map, of: Boolean, default: {} })
  permissions: Map<string, boolean>;

  /** [NEW] Admin Access: owner ne is role ko jo tabs/features diye. e.g. ['data.leads.leads', 'data.leads.leads#delete'] */
  @Prop({ type: [String], default: [] })
  accessPerms: string[];

  @Prop({ default: '' })
  description: string;

  @Prop({ default: false })
  isSystem: boolean;
}

export const RoleSchema = SchemaFactory.createForClass(Role);
