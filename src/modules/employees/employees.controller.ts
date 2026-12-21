import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  UseGuards,
  Query,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { EmployeesService } from './employees.service';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OwnerGuard } from '../auth/guards/owner.guard';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';

@ApiTags('Employees')
@ApiBearerAuth('bearer')
@Controller('employees')
export class EmployeesController {
  constructor(private readonly employeesService: EmployeesService) {}

  @Post()
  @UseGuards(JwtAuthGuard, OwnerGuard)
  @ApiOperation({ summary: 'Create a new employee' })
  @ResponseMessage('Employee created successfully')
  async create(@Body() createEmployeeDto: CreateEmployeeDto) {
    return this.employeesService.create(createEmployeeDto);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Retrieve all employees' })
  @ResponseMessage('Employees retrieved successfully')
  async findAll() {
    return this.employeesService.findAll();
  }

  // [NEW] Employee reads ONLY his own work location (read-only).
  // Must stay above @Get(':id').
  @Get('me/work-location')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Logged-in employee: read own work location' })
  @ResponseMessage('Work location retrieved successfully')
  async getMyWorkLocation(@Req() req: any) {
    return this.employeesService.getMyWorkLocation(req.user?.email);
  }

  @Get('next-id')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Retrieve the next auto-generated Employee ID' })
  @ResponseMessage('Next Employee ID retrieved successfully')
  async getNextEmployeeId(
    @Query('firstName') firstName?: string,
    @Query('lastName') lastName?: string,
    @Query('designation') designation?: string,
    @Query('dob') dob?: string,
    @Query('joiningDate') joiningDate?: string,
  ) {
    const nextId = await this.employeesService.generateNextEmployeeId({
      firstName,
      lastName,
      designation,
      dob,
      joiningDate,
    });

    return { nextId };
  }

  // Ye route @Get(':id') se upar hi rehna chahiye
  @Get('source-options')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Retrieve employees for the Source dropdown' })
  @ResponseMessage('Employee source options retrieved successfully')
  async findSourceOptions() {
    return this.employeesService.findSourceOptions();
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: 'Retrieve specific employee details by ID or Employee ID',
  })
  @ResponseMessage('Employee retrieved successfully')
  async findOne(@Param('id') id: string) {
    return this.employeesService.findOne(id);
  }

  @Put(':id')
  @UseGuards(JwtAuthGuard, OwnerGuard)
  @ApiOperation({ summary: 'Update employee details' })
  @ResponseMessage('Employee updated successfully')
  async update(
    @Param('id') id: string,
    @Body() updateEmployeeDto: UpdateEmployeeDto,
  ) {
    const dto: any = { ...updateEmployeeDto };

    // Password khali ho to purana password hi rahega
    if (!dto.password) {
      delete dto.password;
      delete dto.confirmPassword;
    }

    return this.employeesService.update(id, dto);
  }

  // [NEW] ONLY the owner can set On Job / Off Job for an employee.
  @Put(':id/work-location')
  @UseGuards(JwtAuthGuard, OwnerGuard)
  @ApiOperation({ summary: 'Owner only: set employee work location' })
  @ResponseMessage('Work location updated successfully')
  async updateWorkLocation(
    @Param('id') id: string,
    @Body('workLocation') workLocation: string,
  ) {
    return this.employeesService.updateWorkLocation(id, workLocation);
  }

  @Put(':id/status')
  @UseGuards(JwtAuthGuard, OwnerGuard)
  @ApiOperation({ summary: 'Update employee status (Active/Inactive)' })
  @ResponseMessage('Employee status updated successfully')
  async updateStatus(
    @Param('id') id: string,
    @Body('status') status: string,
  ) {
    return this.employeesService.updateStatus(id, status);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, OwnerGuard)
  @ApiOperation({ summary: 'Delete/Remove an employee' })
  @ResponseMessage('Employee deleted successfully')
  async remove(@Param('id') id: string) {
    return this.employeesService.remove(id);
  }
}