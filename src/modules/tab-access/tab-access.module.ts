import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Employee, EmployeeSchema } from '../employees/schemas/employee.schema';
import { TabAccessController } from './tab-access.controller';
import { TabAccessService } from './tab-access.service';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Employee.name, schema: EmployeeSchema }]),
  ],
  controllers: [TabAccessController],
  providers: [TabAccessService],
})
export class TabAccessModule {}