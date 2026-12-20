import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { KpiDashboardService } from './kpi-dashboard.service';
import { QueryKpiDto } from './dto/query-kpi.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';

@ApiTags('KPI Dashboard')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('kpi-dashboard')
export class KpiDashboardController {
  constructor(private readonly service: KpiDashboardService) {}

  @Get('filters')
  @ApiOperation({ summary: 'Employees + departments for the filter dropdowns' })
  @ResponseMessage('KPI filters retrieved successfully')
  filters() {
    return this.service.getFilters();
  }

  @Get()
  @ApiOperation({ summary: 'KPI summary, charts and employee-wise table' })
  @ApiOkResponse({ description: 'KPI dashboard data' })
  @ResponseMessage('KPI dashboard retrieved successfully')
  dashboard(@Query() q: QueryKpiDto) {
    return this.service.getDashboard(q);
  }
}
