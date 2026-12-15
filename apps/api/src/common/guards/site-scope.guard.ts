import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { PermissionCode, RoleCode } from '@realestate/shared';
import { AuthenticatedUser } from '../decorators/auth.decorators';

/**
 * Enforces Project/Site-Based Access Control (Module 21 & 23).
 * Non-Head-Office users cannot inspect or mutate resources scoped to projects
 * outside their assigned UserSiteAccess list.
 */
@Injectable()
export class SiteScopeGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const user = request.user as AuthenticatedUser | undefined;
    if (!user) return true;
    if (user.roleCode === RoleCode.HEAD_OFFICE) return true;
    if (
      user.permissions?.includes(PermissionCode.PROJECTS_VIEW_ALL) ||
      user.permissions?.includes(PermissionCode.LEADS_VIEW_ALL_SITES)
    ) {
      return true;
    }

    const projectId =
      request.params?.projectId ||
      request.query?.projectId ||
      request.body?.projectId;

    if (projectId && !user.siteIds.includes(projectId)) {
      throw new ForbiddenException('Access denied for the requested project/site');
    }

    return true;
  }
}
