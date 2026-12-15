import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { RoleCode } from '@realestate/shared';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: process.env.JWT_SECRET || 'dev-jwt-secret',
    });
  }

  async validate(payload: { sub: string }): Promise<AuthenticatedUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: {
        role: { include: { permissions: { include: { permission: true } } } },
        permissionOverrides: { include: { permission: true } },
        siteAccesses: true,
      },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Account inactive or not found');
    }

    const permSet = new Set(user.role.permissions.map((rp) => rp.permission.code));
    for (const ov of user.permissionOverrides) {
      if (ov.granted) {
        permSet.add(ov.permission.code);
      } else {
        permSet.delete(ov.permission.code);
      }
    }

    return {
      userId: user.id,
      email: user.email,
      fullName: user.fullName,
      employeeCode: user.employeeCode,
      roleCode: user.role.code as RoleCode,
      permissions: Array.from(permSet),
      siteIds: user.siteAccesses.map((s) => s.projectId),
    };
  }
}
