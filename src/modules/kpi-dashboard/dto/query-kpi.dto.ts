import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, Matches } from 'class-validator';

export class QueryKpiDto {
  @ApiPropertyOptional({
    enum: ['today', 'week', 'month', 'year', 'custom'],
    default: 'month',
  })
  @IsOptional()
  @IsIn(['today', 'week', 'month', 'year', 'custom'])
  range?: 'today' | 'week' | 'month' | 'year' | 'custom' = 'month';

  @ApiPropertyOptional({ example: '2026-12-01', description: 'Only for range=custom' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'from must be YYYY-MM-DD' })
  from?: string;

  @ApiPropertyOptional({ example: '2026-12-20', description: 'Only for range=custom' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'to must be YYYY-MM-DD' })
  to?: string;

  @ApiPropertyOptional({ description: 'Employee _id, or "all"', default: 'all' })
  @IsOptional()
  @IsString()
  employee?: string = 'all';

  @ApiPropertyOptional({ description: 'Department name, or "all"', default: 'all' })
  @IsOptional()
  @IsString()
  department?: string = 'all';
}
