import { Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Model } from 'mongoose';
import { RoleCode } from '@realestate/shared';
import {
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
  UserSiteAccess,
  UserSiteAccessDocument,
} from '../../database/schemas/all.schemas';
import { isValidObjectId, strId } from '../../database/mongo.helpers';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(Role.name) private readonly roleModel: Model<RoleDocument>,
    @InjectModel(RolePermission.name) private readonly rolePermModel: Model<RolePermissionDocument>,
    @InjectModel(Permission.name) private readonly permModel: Model<PermissionDocument>,
    @InjectModel(UserPermissionOverride.name)
    private readonly overrideModel: Model<UserPermissionOverrideDocument>,
    @InjectModel(UserSiteAccess.name) private readonly siteAccessModel: Model<UserSiteAccessDocument>,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: process.env.JWT_SECRET || 'dev-jwt-secret',
    });
  }

  async validate(payload: { sub: string }): Promise<AuthenticatedUser> {
    if (!isValidObjectId(payload.sub)) {
      throw new UnauthorizedException('Invalid session');
    }
    const user = await this.userModel.findById(payload.sub).lean();
    if (!user || !user.isActive) {
      throw new UnauthorizedException('Account inactive or not found');
    }

    const [role, rolePerms, overrides, siteAccesses] = await Promise.all([
      this.roleModel.findById(user.roleId).lean(),
      this.rolePermModel.find({ roleId: user.roleId }).lean(),
      this.overrideModel.find({ userId: user._id }).lean(),
      this.siteAccessModel.find({ userId: user._id }).lean(),
    ]);
    if (!role) throw new UnauthorizedException('User role missing');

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

    return {
      userId: strId(user._id),
      email: user.email,
      fullName: user.fullName,
      employeeCode: user.employeeCode,
      roleCode: role.code as RoleCode,
      permissions: Array.from(permSet),
      siteIds: siteAccesses.map((s) => strId(s.projectId)),
    };
  }
}
