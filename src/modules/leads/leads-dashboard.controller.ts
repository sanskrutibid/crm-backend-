import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { LeadsDashboardService } from './leads-dashboard.service';
import {
  BulkDeleteLeadsDto,
  ImportCommitDto,
  MutateLeadDto,
  TransferLeadsDto,
  UpdateLeadsConfigDto,
} from './dto/leads-dashboard.dto';

/**
 * Naye "Leads" HTML dashboard ke saare APIs.
 * Base URL: /api/v1/leads-dashboard
 * Har route JWT se protected hai; role (Super Admin / Admin / Employee) aur
 * employee ka row-level access service ke andar enforce hota hai.
 * Purane /leads routes ko ye touch nahi karta.
 */
@ApiTags('Leads Dashboard')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('leads-dashboard')
export class LeadsDashboardController {
  constructor(private readonly service: LeadsDashboardService) {}

  @Get('meta')
  @ApiOperation({ summary: 'Logged-in user, role, employees, branches, config' })
  @ResponseMessage('Leads dashboard meta')
  meta(@Req() req: any) {
    return this.service.meta(req.user.id);
  }

  @Get()
  @ApiOperation({ summary: 'Leads visible to this user (employee: only assigned)' })
  @ResponseMessage('Leads retrieved successfully')
  list(@Req() req: any) {
    return this.service.list(req.user.id);
  }

  @Get('imports')
  @ApiOperation({ summary: 'Import history' })
  @ResponseMessage('Import history retrieved')
  imports(@Req() req: any) {
    return this.service.importHistory(req.user.id);
  }

  @Post('transfer')
  @ApiOperation({ summary: 'Transfer / assign leads to an employee (admin only)' })
  @ResponseMessage('Leads transferred successfully')
  transfer(@Req() req: any, @Body() dto: TransferLeadsDto) {
    return this.service.transfer(req.user.id, dto);
  }

  @Post('bulk-delete')
  @ApiOperation({ summary: 'Delete leads permanently (super admin only)' })
  @ResponseMessage('Leads deleted successfully')
  bulkDelete(@Req() req: any, @Body() dto: BulkDeleteLeadsDto) {
    return this.service.bulkDelete(req.user.id, dto);
  }

  @Post('import/commit')
  @ApiOperation({ summary: 'Validate again + create contacts/leads + assign' })
  @ResponseMessage('Leads imported successfully')
  importCommit(@Req() req: any, @Body() dto: ImportCommitDto) {
    return this.service.importCommit(req.user.id, dto);
  }

  @Put('config')
  @ApiOperation({ summary: 'Employee export toggle / custom requirement fields (super admin)' })
  @ResponseMessage('Configuration updated')
  config(@Req() req: any, @Body() dto: UpdateLeadsConfigDto) {
    return this.service.updateConfig(req.user.id, dto);
  }

  // NOTE: ye sabse neeche rahe taaki upar ke fixed routes pehle match hon.
  @Post(':id/mutate')
  @ApiOperation({ summary: 'edit | status | followup | remark | upload | docdel | call' })
  @ResponseMessage('Lead updated successfully')
  mutate(@Req() req: any, @Param('id') id: string, @Body() dto: MutateLeadDto) {
    return this.service.mutate(req.user.id, id, dto);
  }
}
