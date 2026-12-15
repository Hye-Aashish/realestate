import { Body, Controller, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PermissionCode } from '@realestate/shared';
import {
  AuthenticatedUser,
  CurrentUser,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import { SecurityLogsService } from './security-logs.service';

@ApiTags('Security & RBAC')
@ApiBearerAuth()
@Controller('security')
export class SecurityLogsController {
  constructor(private readonly service: SecurityLogsService) {}

  @RequirePermissions(PermissionCode.ROLES_MANAGE)
  @Get('roles')
  getRoles() {
    return this.service.getRolesAndPermissions();
  }

  @RequirePermissions(PermissionCode.ROLES_MANAGE)
  @Post('roles')
  createRole(
    @Body() body: { name: string; description?: string; permissionCodes?: string[] },
  ) {
    return this.service.createRole(body.name, body.description, body.permissionCodes || []);
  }

  @RequirePermissions(PermissionCode.ROLES_MANAGE)
  @Put('roles/:roleId/permissions')
  updateRolePermissions(
    @Param('roleId') roleId: string,
    @Body() body: { permissionCodes: string[] },
  ) {
    return this.service.updateRolePermissions(roleId, body.permissionCodes || []);
  }

  @RequirePermissions(PermissionCode.ROLES_MANAGE)
  @Put('users/:userId/permission-override')
  setUserOverride(
    @Param('userId') userId: string,
    @Body() body: { permissionCode: string; granted: boolean },
  ) {
    return this.service.setUserPermissionOverride(userId, body.permissionCode, body.granted);
  }

  @RequirePermissions(PermissionCode.SECURITY_LOGS_VIEW)
  @Get('login-history')
  getLoginHistory(@CurrentUser() user: AuthenticatedUser, @Query('limit') limit?: string) {
    return this.service.getLoginHistory(user, limit ? Number(limit) : 50);
  }

  @RequirePermissions(PermissionCode.SECURITY_LOGS_VIEW)
  @Get('activity-logs')
  getActivityLogs(
    @CurrentUser() user: AuthenticatedUser,
    @Query('limit') limit?: string,
    @Query('entityType') entityType?: string,
  ) {
    return this.service.getActivityLogs(user, limit ? Number(limit) : 100, entityType);
  }
}
