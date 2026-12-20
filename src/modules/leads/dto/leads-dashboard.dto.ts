import {
  IsArray,
  IsBoolean,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

/** POST /leads-dashboard/:id/mutate — ek lead par ek action (edit/status/followup/remark/upload/docdel/call) */
export class MutateLeadDto {
  @IsString()
  action: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  type?: string; // activity timeline ka label, e.g. "Status Changed"

  @IsOptional()
  @IsString()
  @MaxLength(500)
  text?: string;

  @IsOptional()
  @IsObject()
  patch?: Record<string, any>;
}

/** POST /leads-dashboard/transfer */
export class TransferLeadsDto {
  @IsArray()
  @IsString({ each: true })
  ids: string[];

  @IsString()
  to: string; // employee key (EMP001 ya user id)
}

/** POST /leads-dashboard/bulk-delete (sirf Super Admin) */
export class BulkDeleteLeadsDto {
  @IsArray()
  @IsString({ each: true })
  ids: string[];
}

/** POST /leads-dashboard/import/commit */
export class ImportCommitDto {
  @IsString()
  file: string;

  @IsNumber()
  total: number;

  @IsArray()
  items: Record<string, any>[]; // {name, phone, email, req, ptype, loc, budget, bhk, br, src, rem, emp}
}

/** PUT /leads-dashboard/config (sirf Super Admin) */
export class UpdateLeadsConfigDto {
  @IsOptional()
  @IsBoolean()
  empExport?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  customFields?: string[];
}
