import { Body, Controller, Get, Param, Put, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OwnerGuard } from '../auth/guards/owner.guard';
import { TabAccessService } from './tab-access.service';

@ApiTags('Tab Access')
@ApiBearerAuth('bearer')
@Controller('tab-access')
export class TabAccessController {
  constructor(private readonly tabAccessService: TabAccessService) {}

  @Get('me')
  @UseGuards(JwtAuthGuard)
  getMine(@Req() req: any) {
    return this.tabAccessService.getMine(req.user.email);
  }

  @Get('employees')
  @UseGuards(JwtAuthGuard, OwnerGuard)
  listEmployees() {
    return this.tabAccessService.listEmployees();
  }

  @Put('employees/:id')
  @UseGuards(JwtAuthGuard, OwnerGuard)
  save(@Param('id') id: string, @Body() body: { tabs: string[] }) {
    return this.tabAccessService.save(id, body?.tabs);
  }
}