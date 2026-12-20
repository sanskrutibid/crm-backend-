import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';

export const DATE_PRESETS = [
  'today',
  'yesterday',
  'week',
  'lastweek',
  'month',
  'lastmonth',
  'quarter',
  'year',
  'custom',
] as const;

/**
 * Filters of the "Edit Dashboard" section (header -> settings -> Edit Dashboard).
 * Every field is optional; an empty value means "All".
 */
export class DashboardFilterDto {
  @ApiPropertyOptional({ enum: DATE_PRESETS, default: 'year' })
  @IsOptional()
  @IsIn(DATE_PRESETS as unknown as string[])
  preset?: (typeof DATE_PRESETS)[number];

  @ApiPropertyOptional({ example: '2026-01-01', description: 'custom range start (YYYY-MM-DD)' })
  @IsOptional()
  @IsString()
  from?: string;

  @ApiPropertyOptional({ example: '2026-12-31', description: 'custom range end (YYYY-MM-DD)' })
  @IsOptional()
  @IsString()
  to?: string;

  @ApiPropertyOptional({ description: 'Employee (User) id' })
  @IsOptional()
  @IsString()
  employee?: string;

  @ApiPropertyOptional({ description: 'Lead source, e.g. Facebook' })
  @IsOptional()
  @IsString()
  source?: string;

  @ApiPropertyOptional({ description: 'Lead status, e.g. Interested' })
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional({ description: 'Project id' })
  @IsOptional()
  @IsString()
  project?: string;

  @ApiPropertyOptional({ description: 'Property type, e.g. Residential' })
  @IsOptional()
  @IsString()
  propertyType?: string;

  @ApiPropertyOptional({ description: 'Opportunity stage, e.g. Negotiation' })
  @IsOptional()
  @IsString()
  stage?: string;

  @ApiPropertyOptional({
    example: 330,
    description: 'Client UTC offset in minutes (IST = 330). Used for "today" boundaries.',
  })
  @IsOptional()
  @IsString()
  tz?: string;
}
