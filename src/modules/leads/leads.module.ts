import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Lead, LeadSchema } from './schemas/lead.schema';
import { Contact, ContactSchema } from '../contacts/schemas/contact.schema';
import { User, UserSchema } from '../users/schemas/user.schema';
import {
  SiteVisit,
  SiteVisitSchema,
} from '../site-visits/schemas/site-visit.schema';
import {
  LeadConversionLog,
  LeadConversionLogSchema,
} from './schemas/lead-conversion-log.schema';
import { Employee, EmployeeSchema } from '../employees/schemas/employee.schema';
import { Branch, BranchSchema } from '../branches/schemas/branch.schema';
import {
  LeadDashboardConfig,
  LeadDashboardConfigSchema,
} from './schemas/lead-dashboard-config.schema';
import {
  LeadImportLog,
  LeadImportLogSchema,
} from './schemas/lead-import-log.schema';
import { UsersModule } from '../users/users.module';
import { LeadsDashboardController } from './leads-dashboard.controller';
import { LeadsDashboardService } from './leads-dashboard.service';
import { LeadsController } from './leads.controller';
import { LeadsService } from './leads.service';
import { LeadsAIService } from './leads-ai.service';
import { AuthModule } from '../auth/auth.module';
import { ConfigModule } from '@nestjs/config';
import { ActivitiesModule } from '../activities/activities.module';
import { EmailsModule } from '../emails/emails.module';
import { SmsModule } from '../sms/sms.module';
import { GoogleCalendarModule } from '../google-calendar/google-calendar.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Lead.name, schema: LeadSchema },
      { name: Contact.name, schema: ContactSchema },
      { name: User.name, schema: UserSchema },
      { name: SiteVisit.name, schema: SiteVisitSchema },
      { name: LeadConversionLog.name, schema: LeadConversionLogSchema },
      { name: Employee.name, schema: EmployeeSchema },
      { name: Branch.name, schema: BranchSchema },
      { name: LeadDashboardConfig.name, schema: LeadDashboardConfigSchema },
      { name: LeadImportLog.name, schema: LeadImportLogSchema },
    ]),
    AuthModule,
    ConfigModule,
    ActivitiesModule,
    EmailsModule,
    SmsModule,
    GoogleCalendarModule,
    UsersModule,
  ],
  controllers: [LeadsController, LeadsDashboardController],
  providers: [LeadsService, LeadsAIService, LeadsDashboardService],
  exports: [LeadsService, LeadsAIService],
})
export class LeadsModule {}
