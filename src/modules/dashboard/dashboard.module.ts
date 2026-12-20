import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';
import { SuperAdminDashboardService } from './dashboard-analytics.service';
import { Property, PropertySchema } from '../properties/schemas/property.schema';
import { Lead, LeadSchema } from '../leads/schemas/lead.schema';
import { Contact, ContactSchema } from '../contacts/schemas/contact.schema';
import { Opportunity, OpportunitySchema } from '../opportunities/schemas/opportunity.schema';
import { Project, ProjectSchema } from '../projects/schemas/project.schema';
import { User, UserSchema } from '../users/schemas/user.schema';
import { Activity, ActivitySchema } from '../activities/schemas/activity.schema';
import { Employee, EmployeeSchema } from '../employees/schemas/employee.schema';
import { Holiday, HolidaySchema } from '../holidays/schemas/holiday.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Property.name, schema: PropertySchema },
      { name: Lead.name, schema: LeadSchema },
      { name: Contact.name, schema: ContactSchema },
      { name: Opportunity.name, schema: OpportunitySchema },
      { name: Project.name, schema: ProjectSchema },
      { name: User.name, schema: UserSchema },
      { name: Activity.name, schema: ActivitySchema },
      { name: Employee.name, schema: EmployeeSchema },
      { name: Holiday.name, schema: HolidaySchema },
    ]),
  ],
  controllers: [DashboardController],
  providers: [DashboardService, SuperAdminDashboardService],
  exports: [DashboardService, SuperAdminDashboardService],
})
export class DashboardModule {}
