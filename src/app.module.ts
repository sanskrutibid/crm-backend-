import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';

import {
  ConfigModule,
  ConfigService,
} from '@nestjs/config';

import { MongooseModule } from '@nestjs/mongoose';

import { CrmCacheModule } from './common/cache/cache.module';

import { UsersModule } from './modules/users/users.module';
import { RolesModule } from './modules/roles/roles.module';
import { AuthModule } from './modules/auth/auth.module';
import { LeadsModule } from './modules/leads/leads.module';
import { AttendanceModule } from './modules/attendance/attendance.module';
import { PropertiesModule } from './modules/properties/properties.module';
import { TasksModule } from './modules/tasks/tasks.module';
import { ActivitiesModule } from './modules/activities/activities.module';
import { ContactsModule } from './modules/contacts/contacts.module';
import { OpportunitiesModule } from './modules/opportunities/opportunities.module';
import { ProjectsModule } from './modules/projects/projects.module';
import { SiteVisitsModule } from './modules/site-visits/site-visits.module';
import { TemplatesModule } from './modules/templates/templates.module';
import { CampaignsModule } from './modules/campaigns/campaigns.module';
import { SaleAgreementsModule } from './modules/sale-agreements/sale-agreements.module';
import { RentAgreementsModule } from './modules/rent-agreements/rent-agreements.module';
import { DocumentsModule } from './modules/documents/documents.module';
import { ReportsModule } from './modules/reports/reports.module';
import { EmailsModule } from './modules/emails/emails.module';
import { SmsModule } from './modules/sms/sms.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { HistoriesModule } from './modules/histories/histories.module';
import { LoginHistoryModule } from './modules/login-history/login-history.module';
import { DatabackupModule } from './modules/databackup/databackup.module';
import { LocationsModule } from './modules/locations/locations.module';
import { LocalitiesModule } from './modules/locality/localities.module';
import { BranchesModule } from './modules/branches/branches.module';
import { FoldersModule } from './modules/folders/folders.module';
import { SourcesModule } from './modules/sources/sources.module';
import { PropertyTypesModule } from './modules/property-types/property-types.module';
import { MatchmakingModule } from './modules/matchmaking/matchmaking.module';
import { EmployeesModule } from './modules/employees/employees.module';
import { HolidaysModule } from './modules/holidays/holidays.module';
import { EmployeeDocumentsModule } from './modules/employee-documents/employee-documents.module';
import { PayrollModule } from './modules/payroll/payroll.module';
import { LeavesModule } from './modules/leaves/leaves.module';
import { GoogleCalendarModule } from './modules/google-calendar/google-calendar.module';
import { KpiDashboardModule } from './modules/kpi-dashboard/kpi-dashboard.module';

/**
 * Cities Module
 *
 * New module for:
 * GET  /api/v1/cities
 * POST /api/v1/cities/sync
 */
import { CitiesModule } from './modules/cities/cities.module';

@Module({
  imports: [

    /**
     * Global configuration
     */
    ConfigModule.forRoot({
      isGlobal: true,
    }),

    /**
     * MongoDB connection
     */
    MongooseModule.forRootAsync({
      inject: [ConfigService],

      useFactory: (
        configService: ConfigService,
      ) => {

        return {
          uri:
            configService.get<string>(
              'MONGO_URI',
            ) ||
            'mongodb://localhost:27017/crm_app',
        };
      },
    }),

    /**
     * CRM Cache
     */
    CrmCacheModule,

    /**
     * Core modules
     */
    UsersModule,
    EmployeesModule,
    HolidaysModule,
    EmployeeDocumentsModule,
    PayrollModule,
    LeavesModule,

    /**
     * Authentication & authorization
     */
    RolesModule,
    AuthModule,

    /**
     * CRM modules
     */
    LeadsModule,
    AttendanceModule,
    PropertiesModule,
    TasksModule,
    ActivitiesModule,
    ContactsModule,
    OpportunitiesModule,
    ProjectsModule,
    SiteVisitsModule,
    TemplatesModule,
    CampaignsModule,
    SaleAgreementsModule,
    RentAgreementsModule,
    DocumentsModule,
    ReportsModule,
    EmailsModule,
    SmsModule,
    DashboardModule,
    KpiDashboardModule,
    HistoriesModule,
    LoginHistoryModule,
    DatabackupModule,

    /**
     * Location modules
     */
    LocationsModule,
    LocalitiesModule,

    /**
     * Cities module
     *
     * API:
     * GET  /api/v1/cities
     * POST /api/v1/cities/sync
     */
    CitiesModule,

    /**
     * Other modules
     */
    BranchesModule,
    FoldersModule,
    SourcesModule,
    PropertyTypesModule,
    MatchmakingModule,
    GoogleCalendarModule,
  ],

  controllers: [
    AppController,
  ],

  providers: [
    AppService,
  ],
})
export class AppModule {}