import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { Model } from 'mongoose';
import {
  LoginHistory,
  LoginHistoryDocument,
  Permission,
  PermissionDocument,
  Project,
  ProjectDocument,
  RefreshToken,
  RefreshTokenDocument,
  Role,
  RoleDocument,
  RolePermission,
  RolePermissionDocument,
  User,
  UserDocument,
  UserPermissionOverride,
  UserPermissionOverrideDocument,
  UserSiteAccess,
  UserSiteAccessDocument,
} from '../../database/schemas/all.schemas';
import { isValidObjectId, normalizeDoc, strId, toObjectId } from '../../database/mongo.helpers';
import { LoginDto } from './dto/auth.dto';

@Injectable()
export class AuthService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(Role.name) private readonly roleModel: Model<RoleDocument>,
    @InjectModel(RolePermission.name) private readonly rolePermModel: Model<RolePermissionDocument>,
    @InjectModel(Permission.name) private readonly permModel: Model<PermissionDocument>,
    @InjectModel(UserPermissionOverride.name)
    private readonly overrideModel: Model<UserPermissionOverrideDocument>,
    @InjectModel(UserSiteAccess.name) private readonly siteAccessModel: Model<UserSiteAccessDocument>,
    @InjectModel(Project.name) private readonly projectModel: Model<ProjectDocument>,
    @InjectModel(RefreshToken.name) private readonly refreshModel: Model<RefreshTokenDocument>,
    @InjectModel(LoginHistory.name) private readonly loginHistoryModel: Model<LoginHistoryDocument>,
    private readonly jwtService: JwtService,
  ) {}

  private async resolvePermissionsAndSites(userId: any, roleId: any) {
    const [rolePerms, overrides, accesses] = await Promise.all([
      this.rolePermModel.find({ roleId }).lean(),
      this.overrideModel.find({ userId }).lean(),
      this.siteAccessModel.find({ userId }).lean(),
    ]);

    const permIds = Array.from(
      new Set([
        ...rolePerms.map((rp) => rp.permissionId),
        ...overrides.map((ov) => ov.permissionId),
      ]),
    );
    const perms = permIds.length
      ? await this.permModel.find({ _id: { $in: permIds } }).lean()
      : [];
    const permById = new Map(perms.map((p) => [strId(p._id), p.code]));

    const permSet = new Set<string>();
    for (const rp of rolePerms) {
      const code = permById.get(strId(rp.permissionId));
      if (code) permSet.add(code);
    }
    for (const ov of overrides) {
      const code = permById.get(strId(ov.permissionId));
      if (!code) continue;
      if (ov.granted) permSet.add(code);
      else permSet.delete(code);
    }

    const projectIds = accesses.map((a) => a.projectId);
    const sites = projectIds.length
      ? await this.projectModel
          .find({ _id: { $in: projectIds } })
          .select('code name city')
          .lean()
      : [];

    return {
      permissions: Array.from(permSet),
      sites: normalizeDoc<Array<{ id: string; code: string; name: string; city?: string }>>(sites),
    };
  }

  async login(dto: LoginDto, ipAddress?: string, userAgent?: string) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.userModel.findOne({ email }).lean();

    if (!user || !user.isActive) {
      await this.loginHistoryModel.create({
        userId: user ? user._id : null,
        emailAttempted: email,
        success: false,
        ipAddress,
        userAgent,
        failureReason: !user ? 'USER_NOT_FOUND' : 'ACCOUNT_INACTIVE',
      });
      throw new UnauthorizedException('Invalid email or password');
    }

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) {
      await this.loginHistoryModel.create({
        userId: user._id,
        emailAttempted: email,
        success: false,
        ipAddress,
        userAgent,
        failureReason: 'INVALID_PASSWORD',
      });
      throw new UnauthorizedException('Invalid email or password');
    }

    const role = await this.roleModel.findById(user.roleId).lean();
    if (!role) throw new UnauthorizedException('User role missing');

    await Promise.all([
      this.loginHistoryModel.create({
        userId: user._id,
        emailAttempted: email,
        success: true,
        ipAddress,
        userAgent,
      }),
      this.userModel.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } }),
    ]);

    const userIdStr = strId(user._id);
    const tokens = await this.issueTokens(userIdStr, user.email, role.code);
    const { permissions, sites } = await this.resolvePermissionsAndSites(user._id, user.roleId);

    return {
      ...tokens,
      user: {
        id: userIdStr,
        employeeCode: user.employeeCode,
        fullName: user.fullName,
        email: user.email,
        designation: user.designation,
        roleCode: role.code,
        roleName: role.name,
        permissions,
        sites,
      },
    };
  }

  async refresh(rawRefreshToken: string) {
    let decoded: { sub: string; jti?: string };
    try {
      decoded = this.jwtService.verify(rawRefreshToken, {
        secret: process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret',
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    if (!isValidObjectId(decoded.sub)) {
      throw new UnauthorizedException('Invalid token subject');
    }

    const tokenHash = this.hashToken(rawRefreshToken);
    const stored = await this.refreshModel
      .findOne({
        userId: toObjectId(decoded.sub),
        tokenHash,
        revokedAt: null,
        expiresAt: { $gt: new Date() },
      })
      .lean();

    if (!stored) {
      throw new UnauthorizedException('Refresh token revoked or expired');
    }

    const user = await this.userModel.findById(stored.userId).lean();
    if (!user || !user.isActive) {
      throw new UnauthorizedException('User inactive');
    }
    const role = await this.roleModel.findById(user.roleId).lean();
    if (!role) throw new UnauthorizedException('Role not found');

    await this.refreshModel.updateOne({ _id: stored._id }, { $set: { revokedAt: new Date() } });
    return this.issueTokens(strId(user._id), user.email, role.code);
  }

  async logout(userId: string, rawRefreshToken?: string) {
    if (!isValidObjectId(userId)) return { success: true };
    const filter: any = { userId: toObjectId(userId), revokedAt: null };
    if (rawRefreshToken) {
      filter.tokenHash = this.hashToken(rawRefreshToken);
    }
    await this.refreshModel.updateMany(filter, { $set: { revokedAt: new Date() } });
    return { success: true };
  }

  async getProfile(userId: string) {
    if (!isValidObjectId(userId)) throw new UnauthorizedException();
    const user = await this.userModel.findById(userId).lean();
    if (!user) throw new UnauthorizedException();
    const role = await this.roleModel.findById(user.roleId).lean();
    if (!role) throw new UnauthorizedException();

    const { permissions, sites } = await this.resolvePermissionsAndSites(user._id, user.roleId);
    return {
      id: strId(user._id),
      employeeCode: user.employeeCode,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      designation: user.designation,
      roleCode: role.code,
      roleName: role.name,
      permissions,
      sites,
    };
  }

  async getDemoAccounts() {
    const [users, roles, accessCounts] = await Promise.all([
      this.userModel
        .find({ isActive: true })
        .select('employeeCode fullName email designation roleId')
        .sort({ employeeCode: 1 })
        .lean(),
      this.roleModel.find().select('code name').lean(),
      this.siteAccessModel.aggregate([
        { $group: { _id: '$userId', count: { $sum: 1 } } },
      ]),
    ]);

    const roleMap = new Map(roles.map((r) => [strId(r._id), r]));
    const countMap = new Map(accessCounts.map((c) => [strId(c._id), c.count]));

    return users.map((u) => {
      const role = roleMap.get(strId(u.roleId));
      return {
        id: strId(u._id),
        employeeCode: u.employeeCode,
        fullName: u.fullName,
        email: u.email,
        designation: u.designation,
        roleCode: role?.code || '',
        roleName: role?.name || '',
        sitesCount: countMap.get(strId(u._id)) || 0,
      };
    });
  }

  private async issueTokens(userId: string, email: string, roleCode: string) {
    const payload = { sub: userId, email, role: roleCode, jti: crypto.randomUUID() };
    const accessToken = this.jwtService.sign(payload, {
      secret: process.env.JWT_SECRET || 'dev-jwt-secret',
      expiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    });
    const refreshToken = this.jwtService.sign(payload, {
      secret: process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret',
      expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
    });

    await this.refreshModel.create({
      userId: toObjectId(userId),
      tokenHash: this.hashToken(refreshToken),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    return { accessToken, refreshToken };
  }

  private hashToken(token: string) {
    return crypto.createHash('sha256').update(token).digest('hex');
  }
}
