import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { DatabaseModule } from './database/database.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RbacGuard } from './common/guards/rbac.guard';
import { SiteScopeGuard } from './common/guards/site-scope.guard';
import { ActivityLogInterceptor } from './common/interceptors/activity-log.interceptor';
import { AuthModule } from './modules/auth/auth.module';
import { SecurityLogsModule } from './modules/security-logs/security-logs.module';
import { EmployeesModule } from './modules/employees/employees.module';
import { ProjectsModule } from './modules/projects/projects.module';
import { CrmModule } from './modules/crm/crm.module';
import { PipelineModule } from './modules/pipeline/pipeline.module';
import { BookingsModule } from './modules/bookings/bookings.module';
import { OperationsModule } from './modules/operations/operations.module';

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    SecurityLogsModule,
    EmployeesModule,
    ProjectsModule,
    CrmModule,
    PipelineModule,
    BookingsModule,
    OperationsModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RbacGuard },
    { provide: APP_GUARD, useClass: SiteScopeGuard },
    { provide: APP_INTERCEPTOR, useClass: ActivityLogInterceptor },
  ],
})
export class AppModule {}
