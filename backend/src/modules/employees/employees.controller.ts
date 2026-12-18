import { Body, Controller, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { LeaveStatus, PermissionCode } from '../../shared';
import {
  AuthenticatedUser,
  CurrentUser,
  RequireAnyPermission,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import {
  AssignSitesDto,
  CheckInDto,
  CreateEmployeeDto,
  CreateLeaveDto,
  DecideLeaveDto,
  UpdateEmployeeDto,
  UpsertTargetDto,
} from './dto/employees.dto';
import { EmployeesService } from './employees.service';

@ApiTags('Employees')
@ApiBearerAuth()
@RequireAnyPermission(
  PermissionCode.LEADS_VIEW_ASSIGNED_SITES,
  PermissionCode.LEADS_VIEW_ALL_SITES,
  PermissionCode.UNITS_MANAGE,
  PermissionCode.PROJECTS_MANAGE,
  PermissionCode.EMPLOYEES_MANAGE,
  PermissionCode.ATTENDANCE_APPROVE,
  PermissionCode.TARGETS_MANAGE,
)
@Controller('employees')
export class EmployeesController {
  constructor(private readonly service: EmployeesService) {}

  @Get('roles')
  listRoles() {
    return this.service.listRoles();
  }

  @Get()
  list(@CurrentUser() user: AuthenticatedUser, @Query('projectId') projectId?: string) {
    return this.service.listEmployees(user, projectId);
  }

  @RequirePermissions(PermissionCode.EMPLOYEES_MANAGE)
  @Post()
  create(@Body() dto: CreateEmployeeDto) {
    return this.service.createEmployee(dto);
  }

  @RequirePermissions(PermissionCode.EMPLOYEES_MANAGE)
  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateEmployeeDto) {
    return this.service.updateEmployee(id, dto);
  }

  @RequirePermissions(PermissionCode.EMPLOYEES_MANAGE)
  @Put(':id/sites')
  assignSites(@Param('id') id: string, @Body() body: AssignSitesDto) {
    return this.service.assignSites(id, body.siteIds || []);
  }

  @Post('attendance/check-in')
  checkIn(@CurrentUser() user: AuthenticatedUser, @Body() dto: CheckInDto) {
    return this.service.checkIn(user.userId, dto);
  }

  @Post('attendance/check-out')
  checkOut(@CurrentUser() user: AuthenticatedUser) {
    return this.service.checkOut(user.userId);
  }

  @Get('attendance')
  listAttendance(@CurrentUser() user: AuthenticatedUser, @Query('date') date?: string) {
    return this.service.listAttendance(user, date);
  }

  @Post('leaves')
  applyLeave(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateLeaveDto) {
    return this.service.applyLeave(user.userId, dto);
  }

  @Get('leaves')
  listLeaves(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listLeaves(user);
  }

  @RequirePermissions(PermissionCode.ATTENDANCE_APPROVE)
  @Patch('leaves/:id/decision')
  decideLeave(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: DecideLeaveDto,
  ) {
    return this.service.decideLeave(id, user.userId, body.status as LeaveStatus, body.reviewNote);
  }

  @RequirePermissions(PermissionCode.TARGETS_MANAGE)
  @Post('targets')
  upsertTarget(@Body() dto: UpsertTargetDto) {
    return this.service.upsertTarget(dto);
  }

  @Get('targets')
  listTargets(@CurrentUser() user: AuthenticatedUser, @Query('month') month?: string) {
    return this.service.listTargets(user, month);
  }

  @Get(':id/performance')
  getPerformance(@Param('id') id: string) {
    return this.service.getEmployeePerformance(id);
  }
}
