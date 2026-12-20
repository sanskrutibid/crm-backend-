import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DashboardService } from './dashboard.service';
import { SuperAdminDashboardService } from './dashboard-analytics.service';
import { DashboardFilterDto } from './dto/dashboard-filter.dto';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@ApiTags('Dashboard')
@Controller('dashboard')
export class DashboardController {
  constructor(
    private readonly dashboardService: DashboardService,
    private readonly superAdminService: SuperAdminDashboardService,
  ) {}

  /** Old endpoint - kept so nothing else breaks. */
  @Get('stats')
  @ApiOperation({ summary: 'Legacy dashboard statistics' })
  @ApiOkResponse({ description: 'Dashboard statistics retrieved successfully.' })
  @ResponseMessage('Dashboard stats retrieved successfully')
  async getStats() {
    return this.dashboardService.getStats();
  }

  /** Options for the Edit Dashboard form (employees, sources, statuses ...). */
  @Get('filter-options')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Dropdown options for the Edit Dashboard filters' })
  @ResponseMessage('Dashboard filter options retrieved successfully')
  async filterOptions(@Req() req: any) {
    return this.superAdminService.getFilterOptions(req.user);
  }

  /** Whole Super Admin dashboard in one call, filtered + role-scoped. */
  @Get('super-admin')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Super Admin dashboard (all widgets) with filters' })
  @ResponseMessage('Dashboard retrieved successfully')
  async superAdmin(@Query() query: DashboardFilterDto, @Req() req: any) {
    return this.superAdminService.getDashboard(query, req.user);
  }
}
