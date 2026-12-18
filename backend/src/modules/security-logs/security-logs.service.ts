import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { RoleCode } from '../../shared';
import {
  ActivityLog,
  ActivityLogDocument,
  LoginHistory,
  LoginHistoryDocument,
  Permission,
  PermissionDocument,
  Role,
  RoleDocument,
  RolePermission,
  RolePermissionDocument,
  User,
  UserDocument,
  UserPermissionOverride,
  UserPermissionOverrideDocument,
} from '../../database/schemas/all.schemas';
import { isValidObjectId, normalizeDoc, strId, toObjectId } from '../../database/mongo.helpers';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';

@Injectable()
export class SecurityLogsService {
  constructor(
    @InjectModel(Role.name) private readonly roleModel: Model<RoleDocument>,
    @InjectModel(Permission.name) private readonly permModel: Model<PermissionDocument>,
    @InjectModel(RolePermission.name) private readonly rolePermModel: Model<RolePermissionDocument>,
    @InjectModel(UserPermissionOverride.name)
    private readonly overrideModel: Model<UserPermissionOverrideDocument>,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(LoginHistory.name) private readonly loginHistoryModel: Model<LoginHistoryDocument>,
    @InjectModel(ActivityLog.name) private readonly activityLogModel: Model<ActivityLogDocument>,
  ) {}

  async getRolesAndPermissions() {
    const [roles, permissions, rolePerms, users, overrides] = await Promise.all([
      this.roleModel.find().sort({ name: 1 }).lean(),
      this.permModel.find().sort({ module: 1, code: 1 }).lean(),
      this.rolePermModel.find().lean(),
      this.userModel.find({ isActive: true }).sort({ employeeCode: 1 }).lean(),
      this.overrideModel.find().lean(),
    ]);

    const permById = new Map(permissions.map((p) => [strId(p._id), p.code]));
    const roleById = new Map(roles.map((r) => [strId(r._id), r]));

    const userCountByRole = new Map<string, number>();
    for (const u of users) {
      const rId = strId(u.roleId);
      userCountByRole.set(rId, (userCountByRole.get(rId) || 0) + 1);
    }

    const permsByRole = new Map<string, string[]>();
    for (const rp of rolePerms) {
      const rId = strId(rp.roleId);
      const code = permById.get(strId(rp.permissionId));
      if (!code) continue;
      const arr = permsByRole.get(rId) || [];
      arr.push(code);
      permsByRole.set(rId, arr);
    }

    const overridesByUser = new Map<string, Array<{ permissionCode: string; granted: boolean }>>();
    for (const ov of overrides) {
      const uId = strId(ov.userId);
      const code = permById.get(strId(ov.permissionId));
      if (!code) continue;
      const arr = overridesByUser.get(uId) || [];
      arr.push({ permissionCode: code, granted: ov.granted });
      overridesByUser.set(uId, arr);
    }

    return {
      roles: roles.map((r) => ({
        id: strId(r._id),
        code: r.code,
        name: r.name,
        description: r.description,
        isSystem: r.isSystem,
        userCount: userCountByRole.get(strId(r._id)) || 0,
        permissionCodes: permsByRole.get(strId(r._id)) || [],
      })),
      permissions: normalizeDoc(permissions),
      users: users.map((u) => {
        const role = roleById.get(strId(u.roleId));
        return {
          id: strId(u._id),
          employeeCode: u.employeeCode,
          fullName: u.fullName,
          email: u.email,
          roleCode: role?.code || '',
          roleName: role?.name || '',
          overrides: overridesByUser.get(strId(u._id)) || [],
        };
      }),
    };
  }

  async createRole(name: string, description: string | undefined, permissionCodes: string[]) {
    const cleanName = name.trim();
    const code = cleanName
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_|_$/g, '');

    const existing = await this.roleModel.findOne({ code }).lean();
    const finalCode = existing ? `${code}_${Date.now().toString().slice(-3)}` : code;

    const perms = await this.permModel.find({ code: { $in: permissionCodes } }).lean();
    const role = await this.roleModel.create({
      code: finalCode,
      name: cleanName,
      description: description || `${cleanName} custom role`,
      isSystem: false,
    });

    if (perms.length > 0) {
      await this.rolePermModel.insertMany(
        perms.map((p) => ({ roleId: role._id, permissionId: p._id })),
      );
    }

    return this.getRolesAndPermissions();
  }

  async updateRolePermissions(roleId: string, permissionCodes: string[]) {
    if (!isValidObjectId(roleId)) throw new NotFoundException('Role not found');
    const role = await this.roleModel.findById(roleId).lean();
    if (!role) throw new NotFoundException('Role not found');

    const perms = await this.permModel.find({ code: { $in: permissionCodes } }).lean();
    await this.rolePermModel.deleteMany({ roleId: role._id });
    if (perms.length > 0) {
      await this.rolePermModel.insertMany(
        perms.map((p) => ({ roleId: role._id, permissionId: p._id })),
      );
    }

    return { roleId, permissionCodes: perms.map((p) => p.code) };
  }

  async setUserPermissionOverride(userId: string, permissionCode: string, granted: boolean) {
    if (!isValidObjectId(userId)) throw new NotFoundException('User not found');
    const [user, perm] = await Promise.all([
      this.userModel.findById(userId).lean(),
      this.permModel.findOne({ code: permissionCode }).lean(),
    ]);
    if (!user || !perm) throw new NotFoundException('User or permission not found');

    const updated = await this.overrideModel
      .findOneAndUpdate(
        { userId: user._id, permissionId: perm._id },
        { $set: { granted } },
        { upsert: true, new: true },
      )
      .lean();

    return normalizeDoc(updated);
  }

  async getLoginHistory(user: AuthenticatedUser, limit = 50) {
    if (user.roleCode !== RoleCode.HEAD_OFFICE && !isValidObjectId(user.userId)) return [];
    const where: any =
      user.roleCode === RoleCode.HEAD_OFFICE ? {} : { userId: toObjectId(user.userId) };

    const logs = await this.loginHistoryModel
      .find(where)
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    const userIds = Array.from(new Set(logs.map((l) => l.userId).filter(Boolean))) as any[];
    const users = userIds.length
      ? await this.userModel.find({ _id: { $in: userIds } }).select('fullName employeeCode roleId').lean()
      : [];
    const roles = await this.roleModel.find().select('name').lean();
    const roleMap = new Map(roles.map((r) => [strId(r._id), r.name]));
    const userMap = new Map(
      users.map((u) => [
        strId(u._id),
        { fullName: u.fullName, employeeCode: u.employeeCode, role: { name: roleMap.get(strId(u.roleId)) || '' } },
      ]),
    );

    return logs.map((h) => ({
      ...normalizeDoc(h),
      user: h.userId ? userMap.get(strId(h.userId)) || null : null,
    }));
  }

  async getActivityLogs(user: AuthenticatedUser, limit = 100, entityType?: string) {
    const where: any = {};
    if (entityType) where.entityType = entityType;
    if (user.roleCode !== RoleCode.HEAD_OFFICE) {
      if (!isValidObjectId(user.userId)) return [];
      where.$or = [
        { userId: toObjectId(user.userId) },
        { projectId: { $in: user.siteIds } },
      ];
    }

    const logs = await this.activityLogModel
      .find(where)
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    const userIds = Array.from(new Set(logs.map((l) => l.userId).filter(Boolean))) as any[];
    const users = userIds.length
      ? await this.userModel.find({ _id: { $in: userIds } }).select('fullName employeeCode email').lean()
      : [];
    const userMap = new Map(users.map((u) => [strId(u._id), normalizeDoc(u)]));

    return logs.map((a) => ({
      ...normalizeDoc(a),
      user: a.userId ? userMap.get(strId(a.userId)) || null : null,
    }));
  }
}
