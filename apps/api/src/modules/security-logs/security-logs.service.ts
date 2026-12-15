import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { RoleCode } from '@realestate/shared';

@Injectable()
export class SecurityLogsService {
  constructor(private readonly prisma: PrismaService) {}

  async getRolesAndPermissions() {
    const [roles, permissions, users] = await Promise.all([
      this.prisma.role.findMany({
        include: {
          permissions: { include: { permission: true } },
          _count: { select: { users: true } },
        },
        orderBy: { name: 'asc' },
      }),
      this.prisma.permission.findMany({ orderBy: [{ module: 'asc' }, { code: 'asc' }] }),
      this.prisma.user.findMany({
        where: { isActive: true },
        select: {
          id: true,
          employeeCode: true,
          fullName: true,
          email: true,
          role: { select: { code: true, name: true } },
          permissionOverrides: { include: { permission: true } },
        },
        orderBy: { employeeCode: 'asc' },
      }),
    ]);

    return {
      roles: roles.map((r) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        description: r.description,
        isSystem: r.isSystem,
        userCount: r._count.users,
        permissionCodes: r.permissions.map((p) => p.permission.code),
      })),
      permissions,
      users: users.map((u) => ({
        id: u.id,
        employeeCode: u.employeeCode,
        fullName: u.fullName,
        email: u.email,
        roleCode: u.role.code,
        roleName: u.role.name,
        overrides: u.permissionOverrides.map((ov) => ({
          permissionCode: ov.permission.code,
          granted: ov.granted,
        })),
      })),
    };
  }

  async createRole(name: string, description: string | undefined, permissionCodes: string[]) {
    const cleanName = name.trim();
    const code = cleanName
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_|_$/g, '');

    const existing = await this.prisma.role.findUnique({ where: { code } });
    const finalCode = existing ? `${code}_${Date.now().toString().slice(-3)}` : code;

    const perms = await this.prisma.permission.findMany({
      where: { code: { in: permissionCodes } },
    });

    const role = await this.prisma.role.create({
      data: {
        code: finalCode,
        name: cleanName,
        description: description || `${cleanName} custom role`,
        isSystem: false,
      },
    });

    if (perms.length > 0) {
      await Promise.all(
        perms.map((p) =>
          this.prisma.rolePermission.create({
            data: { roleId: role.id, permissionId: p.id },
          }),
        ),
      );
    }

    return this.getRolesAndPermissions();
  }

  async updateRolePermissions(roleId: string, permissionCodes: string[]) {
    const role = await this.prisma.role.findUnique({ where: { id: roleId } });
    if (!role) throw new NotFoundException('Role not found');

    const perms = await this.prisma.permission.findMany({
      where: { code: { in: permissionCodes } },
    });

    await this.prisma.$transaction([
      this.prisma.rolePermission.deleteMany({ where: { roleId } }),
      ...perms.map((p) =>
        this.prisma.rolePermission.create({
          data: { roleId, permissionId: p.id },
        }),
      ),
    ]);

    return { roleId, permissionCodes: perms.map((p) => p.code) };
  }

  async setUserPermissionOverride(userId: string, permissionCode: string, granted: boolean) {
    const [user, perm] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId } }),
      this.prisma.permission.findUnique({ where: { code: permissionCode } }),
    ]);
    if (!user || !perm) throw new NotFoundException('User or permission not found');

    return this.prisma.userPermissionOverride.upsert({
      where: { userId_permissionId: { userId, permissionId: perm.id } },
      update: { granted },
      create: { userId, permissionId: perm.id, granted },
    });
  }

  async getLoginHistory(user: AuthenticatedUser, limit = 50) {
    const where =
      user.roleCode === RoleCode.HEAD_OFFICE
        ? {}
        : { userId: user.userId };

    return this.prisma.loginHistory.findMany({
      where,
      include: {
        user: { select: { fullName: true, employeeCode: true, role: { select: { name: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }

  async getActivityLogs(user: AuthenticatedUser, limit = 100, entityType?: string) {
    const where: any = {};
    if (entityType) where.entityType = entityType;
    if (user.roleCode !== RoleCode.HEAD_OFFICE) {
      where.OR = [
        { userId: user.userId },
        { projectId: { in: user.siteIds } },
      ];
    }

    return this.prisma.activityLog.findMany({
      where,
      include: {
        user: { select: { fullName: true, employeeCode: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }
}
