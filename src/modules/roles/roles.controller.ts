// [REPLACE] roles/roles.controller.ts
import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { RolesService } from './roles.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OwnerGuard } from '../auth/guards/owner.guard';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { ACCESS_TREE } from './access-tree';

@ApiTags('Roles')
@ApiBearerAuth('bearer')
@Controller('roles')
@UseGuards(JwtAuthGuard)
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  @ApiOperation({ summary: 'Retrieve all roles and their permissions matrix' })
  @ResponseMessage('Roles retrieved successfully')
  async findAll() {
    return this.rolesService.findAll();
  }

  // ===== [NEW] Admin Access Management - SIRF OWNER =====

  @Get('access/tree')
  @UseGuards(OwnerGuard)
  @ApiOperation({ summary: 'Owner: heading > sub-heading > feature > action tree' })
  @ResponseMessage('Access tree retrieved successfully')
  accessTree() {
    return { tree: ACCESS_TREE };
  }

  @Get('access/list')
  @UseGuards(OwnerGuard)
  @ApiOperation({ summary: 'Owner: saare roles aur unka access' })
  @ResponseMessage('Role access retrieved successfully')
  async accessList() {
    return { roles: await this.rolesService.listWithAccess() };
  }

  @Put('access/:name')
  @UseGuards(OwnerGuard)
  @ApiOperation({ summary: 'Owner: role banao ya uska access save karo' })
  @ResponseMessage('Role access saved successfully')
  async saveAccess(
    @Param('name') name: string,
    @Body() body: { perms: string[]; description?: string },
  ) {
    return this.rolesService.saveAccess(name, body.perms, body.description);
  }

  @Put('access/:name/rename')
  @UseGuards(OwnerGuard)
  @ApiOperation({ summary: 'Owner: role ka naam badlo' })
  @ResponseMessage('Role renamed successfully')
  async rename(@Param('name') name: string, @Body() body: { newName: string }) {
    return this.rolesService.renameRole(name, body.newName);
  }

  // ===== Purane endpoints - ab sirf owner (pehle koi bhi logged-in user role badal sakta tha) =====

  @Post()
  @UseGuards(OwnerGuard)
  @ApiOperation({ summary: 'Create or update a roles permissions map' })
  @ResponseMessage('Role configuration saved successfully')
  async createOrUpdate(
    @Body()
    body: {
      name: string;
      permissions: Record<string, boolean>;
    },
  ) {
    return this.rolesService.createOrUpdate(body);
  }

  @Delete(':name')
  @UseGuards(OwnerGuard)
  @ApiOperation({ summary: 'Delete a customized user role' })
  @ResponseMessage('Role deleted successfully')
  async delete(@Param('name') name: string) {
    await this.rolesService.delete(name);
    return { success: true };
  }
}
