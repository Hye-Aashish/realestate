import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { LoginDto } from './dto/auth.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async login(dto: LoginDto, ipAddress?: string, userAgent?: string) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: {
        role: { include: { permissions: { include: { permission: true } } } },
        permissionOverrides: { include: { permission: true } },
        siteAccesses: { include: { project: { select: { id: true, code: true, name: true } } } },
      },
    });

    if (!user || !user.isActive) {
      await this.prisma.loginHistory.create({
        data: {
          userId: user?.id ?? null,
          emailAttempted: email,
          success: false,
          ipAddress,
          userAgent,
          failureReason: !user ? 'USER_NOT_FOUND' : 'ACCOUNT_INACTIVE',
        },
      });
      throw new UnauthorizedException('Invalid email or password');
    }

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) {
      await this.prisma.loginHistory.create({
        data: {
          userId: user.id,
          emailAttempted: email,
          success: false,
          ipAddress,
          userAgent,
          failureReason: 'INVALID_PASSWORD',
        },
      });
      throw new UnauthorizedException('Invalid email or password');
    }

    await Promise.all([
      this.prisma.loginHistory.create({
        data: {
          userId: user.id,
          emailAttempted: email,
          success: true,
          ipAddress,
          userAgent,
        },
      }),
      this.prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      }),
    ]);

    const tokens = await this.issueTokens(user.id, user.email, user.role.code);

    const permSet = new Set(user.role.permissions.map((rp) => rp.permission.code));
    for (const ov of user.permissionOverrides) {
      if (ov.granted) permSet.add(ov.permission.code);
      else permSet.delete(ov.permission.code);
    }

    return {
      ...tokens,
      user: {
        id: user.id,
        employeeCode: user.employeeCode,
        fullName: user.fullName,
        email: user.email,
        designation: user.designation,
        roleCode: user.role.code,
        roleName: user.role.name,
        permissions: Array.from(permSet),
        sites: user.siteAccesses.map((sa) => sa.project),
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

    const tokenHash = this.hashToken(rawRefreshToken);
    const stored = await this.prisma.refreshToken.findFirst({
      where: {
        userId: decoded.sub,
        tokenHash,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      include: { user: { include: { role: true } } },
    });

    if (!stored || !stored.user.isActive) {
      throw new UnauthorizedException('Refresh token revoked or user inactive');
    }

    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    return this.issueTokens(stored.user.id, stored.user.email, stored.user.role.code);
  }

  async logout(userId: string, rawRefreshToken?: string) {
    if (rawRefreshToken) {
      await this.prisma.refreshToken.updateMany({
        where: { userId, tokenHash: this.hashToken(rawRefreshToken), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    } else {
      await this.prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    return { success: true };
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        role: { include: { permissions: { include: { permission: true } } } },
        permissionOverrides: { include: { permission: true } },
        siteAccesses: { include: { project: { select: { id: true, code: true, name: true, city: true } } } },
      },
    });
    if (!user) throw new UnauthorizedException();

    const permSet = new Set(user.role.permissions.map((rp) => rp.permission.code));
    for (const ov of user.permissionOverrides) {
      if (ov.granted) permSet.add(ov.permission.code);
      else permSet.delete(ov.permission.code);
    }

    return {
      id: user.id,
      employeeCode: user.employeeCode,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      designation: user.designation,
      roleCode: user.role.code,
      roleName: user.role.name,
      permissions: Array.from(permSet),
      sites: user.siteAccesses.map((s) => s.project),
    };
  }

  async getDemoAccounts() {
    const users = await this.prisma.user.findMany({
      where: { isActive: true },
      select: {
        id: true,
        employeeCode: true,
        fullName: true,
        email: true,
        designation: true,
        role: { select: { code: true, name: true } },
        _count: { select: { siteAccesses: true } },
      },
      orderBy: { employeeCode: 'asc' },
    });
    return users.map((u) => ({
      id: u.id,
      employeeCode: u.employeeCode,
      fullName: u.fullName,
      email: u.email,
      designation: u.designation,
      roleCode: u.role.code,
      roleName: u.role.name,
      sitesCount: u._count.siteAccesses,
    }));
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

    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash: this.hashToken(refreshToken),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    return { accessToken, refreshToken };
  }

  private hashToken(token: string) {
    return crypto.createHash('sha256').update(token).digest('hex');
  }
}
