import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  UseGuards,
  BadRequestException,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OwnerGuard } from '../auth/guards/owner.guard';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';

@ApiTags('Users')
@ApiBearerAuth('bearer')
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Retrieve all users with their permissions load' })
  @ResponseMessage('Users retrieved successfully')
  async findAll() {
    return this.usersService.findAll();
  }

  // ===== Tab access (owner permission screen) =====

  @Get('me/access')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Logged-in user ka owner flag aur allowed tabs' })
  @ResponseMessage('Access retrieved successfully')
  async myAccess(@Req() req: any) {
    return this.usersService.getMyAccess(req.user?.email);
  }

  @Get('permissions/list')
  @UseGuards(JwtAuthGuard, OwnerGuard)
  @ApiOperation({ summary: 'Owner: employees (with employee ID) aur unka tab access' })
  @ResponseMessage('Permissions retrieved successfully')
  async listPermissions() {
    return this.usersService.listEmployeesWithAccess();
  }

  @Put('permissions/employee/:employeeId')
  @UseGuards(JwtAuthGuard, OwnerGuard)
  @ApiOperation({ summary: 'Owner: kisi employee ko modules/sub-modules ka access dena' })
  @ResponseMessage('Tab access saved successfully')
  async saveEmployeeTabs(
    @Req() req: any,
    @Param('employeeId') employeeId: string,
    @Body() body: { tabs: string[] },
  ) {
    return this.usersService.setEmployeeTabAccess(req.user?.email, employeeId, body.tabs);
  }

  @Post()
  @UseGuards(JwtAuthGuard, OwnerGuard)
  @ApiOperation({ summary: 'Create a new system user' })
  @ResponseMessage('User created successfully')
  async create(
    @Body()
    body: {
      email: string;
      firstName: string;
      lastName?: string;
      role: string;
      password?: string;
      customPermissions?: Record<string, boolean>;
    },
  ) {
    if (!body.password || body.password.length < 8) {
      throw new BadRequestException('Password must be at least 8 characters');
    }
    return this.usersService.create({ ...body, password: body.password });
  }

  @Put(':id')
  @UseGuards(JwtAuthGuard, OwnerGuard)
  @ApiOperation({ summary: 'Modify an existing user details or permissions' })
  @ResponseMessage('User updated successfully')
  async update(
    @Param('id') id: string,
    @Body()
    body: {
      email?: string;
      firstName?: string;
      lastName?: string;
      role?: string;
      password?: string;
      customPermissions?: Record<string, boolean>;
      isActive?: boolean;
    },
  ) {
    return this.usersService.update(id, body);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, OwnerGuard)
  @ApiOperation({ summary: 'De-register a system user' })
  @ResponseMessage('User deleted successfully')
  async delete(@Param('id') id: string) {
    await this.usersService.delete(id);
    return { success: true };
  }

  @Get('agents')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Retrieve all users with AGENT role' })
  @ResponseMessage('Agents retrieved successfully')
  async getAgents() {
    return this.usersService.findAllAgents();
  }
}