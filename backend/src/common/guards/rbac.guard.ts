import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionCode, RoleCode } from '../../shared';
import {
  AuthenticatedUser,
  PERMISSIONS_ANY_KEY,
  PERMISSIONS_KEY,
  ROLES_KEY,
} from '../decorators/auth.decorators';

@Injectable()
export class RbacGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<RoleCode[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const requiredPermissions = this.reflector.getAllAndOverride<PermissionCode[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    const requiredAnyPermissions = this.reflector.getAllAndOverride<PermissionCode[]>(
      PERMISSIONS_ANY_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles?.length && !requiredPermissions?.length && !requiredAnyPermissions?.length) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user as AuthenticatedUser | undefined;
    if (!user) {
      throw new ForbiddenException('Missing authenticated user context');
    }

    if (user.roleCode === RoleCode.HEAD_OFFICE) {
      return true;
    }

    if (requiredRoles?.length && !requiredRoles.includes(user.roleCode)) {
      throw new ForbiddenException('Your role does not have access to this action');
    }

    if (requiredAnyPermissions?.length) {
      const hasAny = requiredAnyPermissions.some((perm) => user.permissions.includes(perm));
      if (!hasAny) {
        throw new ForbiddenException('Missing required module access for this role');
      }
    }

    if (requiredPermissions?.length) {
      const hasAll = requiredPermissions.every((perm) => user.permissions.includes(perm));
      if (!hasAll) {
        throw new ForbiddenException('Missing required permission for this operation');
      }
    }

    return true;
  }
}
