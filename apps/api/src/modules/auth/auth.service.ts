import { STARTER_PLAN } from '@dispenco/types';
import { Injectable, Logger, Optional, UnauthorizedException, ConflictException, ServiceUnavailableException, BadRequestException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Response, Request } from 'express';
import * as bcrypt from 'bcryptjs';
import { ALL_PERMISSIONS, DEFAULT_STAFF_PERMISSIONS } from '@dispenco/types';
import { PrismaService } from '../prisma/prisma.service';
import { RedisCacheService } from '../cache/redis-cache.service';
import { NotificationsService } from '../notifications/notifications.service';
import { SignupDto } from './dtos/signup.dto';
import { LoginDto } from './dtos/login.dto';
import { ChangePasswordDto, UpdateProfileDto } from './dtos/account.dto';
import { sessionProfile, sessionUserInclude, type SessionUser } from './session-user';
import { JwtPayload, AuthenticatedUser } from './interfaces/jwt-payload.interface';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    @Optional() private readonly cache?: RedisCacheService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  async signup(dto: SignupDto, res: Response) {
    const email = dto.email.toLowerCase().trim();
    const existingUser = await this.prisma.user.findFirst({ where: { email } });

    if (existingUser) {
      throw new ConflictException('An account with this email address already exists');
    }

    // Ensure all system permissions exist in database
    await this.ensurePermissionsExist();

    const saltRounds = 12;
    const passwordHash = await bcrypt.hash(dto.password, saltRounds);
    const tenantName = dto.storeName || `${dto.name}'s Workspace`;

    const result = await this.prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: { name: tenantName },
      });

      let standardPlan = await tx.plan.findUnique({
        where: { code: STARTER_PLAN.code },
      });

      if (!standardPlan) {
        standardPlan = await tx.plan.create({
          data: {
            code: STARTER_PLAN.code,
            name: STARTER_PLAN.name,
            priceMinor: STARTER_PLAN.priceMinor,
            currency: STARTER_PLAN.currency,
            intervalDays: STARTER_PLAN.intervalDays,
            isActive: true,
          },
        });
      }

      const trialEndsAt = new Date();
      trialEndsAt.setDate(trialEndsAt.getDate() + STARTER_PLAN.trialDays);

      await tx.subscription.create({
        data: {
          tenantId: tenant.id,
          planId: standardPlan.id,
          status: 'TRIALING',
          trialEndsAt,
        },
      });

      let store = null;
      if (dto.storeName) {
        store = await tx.store.create({
          data: {
            tenantId: tenant.id,
            name: dto.storeName,
          },
        });
      }

      // 1. Create Owner Role (All Permissions)
      const ownerRole = await tx.role.create({
        data: {
          tenantId: tenant.id,
          name: 'Owner',
          isDefault: true,
        },
      });

      const allPermissionRecords = await tx.permission.findMany({
        where: { name: { in: ALL_PERMISSIONS } },
      });

      await tx.rolePermission.createMany({
        data: allPermissionRecords.map((perm) => ({
          roleId: ownerRole.id,
          permissionId: perm.id,
        })),
      });

      // 2. Create Staff Role (Limited Default Operational Permissions)
      const staffRole = await tx.role.create({
        data: {
          tenantId: tenant.id,
          name: 'Staff',
          isDefault: false,
        },
      });

      const staffPermissionRecords = await tx.permission.findMany({
        where: { name: { in: DEFAULT_STAFF_PERMISSIONS } },
      });

      await tx.rolePermission.createMany({
        data: staffPermissionRecords.map((perm) => ({
          roleId: staffRole.id,
          permissionId: perm.id,
        })),
      });

      // 3. Create Owner User
      const user = await tx.user.create({
        data: {
          tenantId: tenant.id,
          email,
          passwordHash,
          name: dto.name,
          tokenVersion: 1,
        },
      });

      await tx.userRole.create({
        data: {
          userId: user.id,
          roleId: ownerRole.id,
        },
      });

      return { tenant, store, user, ownerRole };
    });

    const userPermissions = ALL_PERMISSIONS;

    const payload: JwtPayload = {
      sub: result.user.id,
      email: result.user.email,
      tenantId: result.tenant.id,
      tokenVersion: result.user.tokenVersion,
      role: 'Owner',
      permissions: userPermissions,
    };

    const { accessToken, refreshToken } = this.generateTokens(payload);
    this.setAuthCookies(res, accessToken, refreshToken);

    // Non-blocking welcome email so signup never fails if email delivery has a transient error
    this.notifications
      ?.sendWelcomeEmail(
        result.user.email,
        result.user.name,
        result.store?.name || result.tenant.name,
      )
      .catch((err) =>
        this.logger.warn(`Failed to send welcome email to ${result.user.email}: ${err?.message || err}`),
      );

    return {
      success: true,
      accessToken,
      user: {
        id: result.user.id,
        email: result.user.email,
        name: result.user.name,
        tenantId: result.tenant.id,
        storeId: result.store?.id || null,
        storeName: result.store?.name || null,
        role: 'Owner',
        permissions: userPermissions,
      },
    };
  }

  async login(dto: LoginDto, res: Response) {
    const email = dto.email.toLowerCase().trim();
    const user = await this.prisma.user.findFirst({
      where: { email },
      include: sessionUserInclude,
    });

    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('User account has been deactivated');
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const profile = sessionProfile(user);
    const { role: roleName, permissions: userPermissions, storeId, storeName } = profile;

    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      tenantId: user.tenantId,
      tokenVersion: user.tokenVersion,
      role: roleName,
      permissions: userPermissions,
    };

    const { accessToken, refreshToken } = this.generateTokens(payload);
    this.setAuthCookies(res, accessToken, refreshToken);

    return {
      success: true,
      accessToken,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        phone: profile.phone,
        tenantId: user.tenantId,
        storeId,
        storeName,
        role: roleName,
        isPlatformAdmin: profile.isPlatformAdmin,
        permissions: userPermissions,
      },
    };
  }

  async refresh(req: Request, res: Response) {
    const refreshToken = req.cookies?.refresh_token || req.body?.refreshToken;
    if (!refreshToken) {
      throw new UnauthorizedException('Refresh token missing');
    }

    try {
      const secret = this.configService.getOrThrow<string>('REFRESH_TOKEN_SECRET');
      const payload = this.jwtService.verify<JwtPayload>(refreshToken, { secret, algorithms: ['HS256'] });
      if (payload.tokenUse !== 'refresh' || !payload.sub || !payload.tenantId) {
        throw new UnauthorizedException('Invalid refresh token');
      }

      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        include: sessionUserInclude,
      });

      if (!user || !user.isActive) {
        throw new UnauthorizedException('User account invalid or inactive');
      }

      if (user.tokenVersion !== payload.tokenVersion || user.tenantId !== payload.tenantId) {
        throw new UnauthorizedException('Token has been revoked');
      }

      const { role: roleName, permissions: userPermissions } = sessionProfile(user);

      const newPayload: JwtPayload = {
        sub: user.id,
        email: user.email,
        tenantId: user.tenantId,
        tokenVersion: user.tokenVersion,
        role: roleName,
        permissions: userPermissions,
      };

      const { accessToken, refreshToken: newRefreshToken } = this.generateTokens(newPayload);
      this.setAuthCookies(res, accessToken, newRefreshToken);

      return {
        success: true,
        accessToken,
        refreshToken: newRefreshToken,
      };
    } catch (error) {
      if (error instanceof UnauthorizedException || (error instanceof Error && ['JsonWebTokenError', 'TokenExpiredError', 'NotBeforeError'].includes(error.name))) {
        throw new UnauthorizedException('Invalid or expired refresh token');
      }
      throw new ServiceUnavailableException('Authentication service is temporarily unavailable');
    }
  }

  async logout(user: AuthenticatedUser, res: Response) {
    if (user?.userId) {
      await this.prisma.user.update({
        where: { id: user.userId },
        data: {
          tokenVersion: { increment: 1 },
          refreshTokenHash: null,
        },
      });

      // Invalidate active session cache immediately
      if (this.cache) {
        await this.cache.delByPattern(`auth:session:${user.userId}:*`);
      }
    }

    res.clearCookie('refresh_token', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
    });

    res.clearCookie('dispenco_access_token', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
    });

    return {
      success: true,
      message: 'Logged out successfully',
    };
  }

  private async rotateUserSession(user: SessionUser, res: Response): Promise<string> {
    if (this.cache) {
      await this.cache.delByPattern(`auth:session:${user.id}:*`);
    }

    const profile = sessionProfile(user);
    const { accessToken, refreshToken } = this.generateTokens({
      sub: user.id,
      email: user.email,
      tenantId: user.tenantId,
      tokenVersion: user.tokenVersion,
      role: profile.role,
      permissions: profile.permissions,
    });
    this.setAuthCookies(res, accessToken, refreshToken);
    return accessToken;
  }

  async updateProfile(authUser: AuthenticatedUser, dto: UpdateProfileDto) {
    if (dto.name === undefined && dto.phone === undefined) {
      throw new BadRequestException('Provide at least one profile field to update');
    }

    const existing = await this.prisma.user.findFirst({
      where: { id: authUser.userId, tenantId: authUser.tenantId },
      select: { id: true, isActive: true },
    });

    if (!existing || !existing.isActive) {
      throw new UnauthorizedException('User account is inactive or invalid');
    }

    const updateResult = await this.prisma.user.updateMany({
      where: { id: existing.id, tenantId: authUser.tenantId, isActive: true },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone || null } : {}),
      },
    });

    if (updateResult.count === 0) {
      throw new UnauthorizedException('User account is inactive or invalid');
    }

    const updated = await this.prisma.user.findFirst({
      where: { id: existing.id, tenantId: authUser.tenantId },
      include: sessionUserInclude,
    });

    if (!updated) {
      throw new UnauthorizedException('User account is inactive or invalid');
    }

    if (this.cache) {
      await this.cache.delByPattern(`auth:session:${existing.id}:*`);
    }

    return {
      success: true,
      user: sessionProfile(updated),
      message: 'Profile updated successfully',
    };
  }

  async changePassword(authUser: AuthenticatedUser, dto: ChangePasswordDto, res: Response) {
    const user = await this.prisma.user.findFirst({
      where: { id: authUser.userId, tenantId: authUser.tenantId },
      include: sessionUserInclude,
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('User account is inactive or invalid');
    }

    const isCurrentValid = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!isCurrentValid) {
      throw new BadRequestException('Current password is incorrect');
    }

    if (dto.newPassword === dto.currentPassword) {
      throw new BadRequestException('New password must be different from your current password');
    }

    const newPasswordHash = await bcrypt.hash(dto.newPassword, 12);
    const updateResult = await this.prisma.user.updateMany({
      where: {
        id: user.id,
        tenantId: authUser.tenantId,
        isActive: true,
        tokenVersion: authUser.tokenVersion,
        passwordHash: user.passwordHash,
      },
      data: {
        passwordHash: newPasswordHash,
        tokenVersion: { increment: 1 },
        refreshTokenHash: null,
      },
    });

    if (updateResult.count === 0) {
      throw new UnauthorizedException('Session has expired or been superseded. Please sign in again.');
    }

    const updated = await this.prisma.user.findFirst({
      where: { id: user.id, tenantId: authUser.tenantId },
      include: sessionUserInclude,
    });

    if (!updated) {
      throw new UnauthorizedException('User account is inactive or invalid');
    }

    const accessToken = await this.rotateUserSession(updated, res);

    return {
      success: true,
      accessToken,
      message: 'Password updated. All other devices have been signed out.',
    };
  }

  async revokeOtherSessions(authUser: AuthenticatedUser, res: Response) {
    const existing = await this.prisma.user.findFirst({
      where: { id: authUser.userId, tenantId: authUser.tenantId },
      select: { id: true, isActive: true },
    });

    if (!existing || !existing.isActive) {
      throw new UnauthorizedException('User account is inactive or invalid');
    }

    const updateResult = await this.prisma.user.updateMany({
      where: {
        id: existing.id,
        tenantId: authUser.tenantId,
        isActive: true,
        tokenVersion: authUser.tokenVersion,
      },
      data: {
        tokenVersion: { increment: 1 },
        refreshTokenHash: null,
      },
    });

    if (updateResult.count === 0) {
      throw new UnauthorizedException('Session has expired or been superseded. Please sign in again.');
    }

    const updated = await this.prisma.user.findFirst({
      where: { id: existing.id, tenantId: authUser.tenantId },
      include: sessionUserInclude,
    });

    if (!updated) {
      throw new UnauthorizedException('User account is inactive or invalid');
    }

    const accessToken = await this.rotateUserSession(updated, res);

    return {
      success: true,
      accessToken,
      message: 'All other active sessions have been signed out.',
    };
  }

  private async ensurePermissionsExist() {
    for (const permName of ALL_PERMISSIONS) {
      await this.prisma.permission.upsert({
        where: { name: permName },
        update: {},
        create: { name: permName },
      });
    }
  }

  /**
   * Generate short-lived Access Token (15 minutes) and long-lived Refresh Token (30 days / 1 month)
   */
  private generateTokens(payload: JwtPayload) {
    const accessToken = this.jwtService.sign({ ...payload, tokenUse: 'access' }, { expiresIn: '1d', algorithm: 'HS256' });
    const refreshToken = this.jwtService.sign({ ...payload, tokenUse: 'refresh' }, { secret: this.configService.getOrThrow<string>('REFRESH_TOKEN_SECRET'), expiresIn: '30d', algorithm: 'HS256' });
    return { accessToken, refreshToken };
  }

  /**
   * Set HTTP cookies: Access token expires in 15 minutes; Refresh token expires in 30 days
   */
  private setAuthCookies(res: Response, accessToken: string, refreshToken: string) {
    // Short-lived access token cookie
    res.cookie('dispenco_access_token', accessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 24 * 60 * 60 * 1000,
    });

    // 30-Day (1 Month) Refresh Token HTTP-Only Cookie
    res.cookie('refresh_token', refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 30 * 24 * 3600 * 1000, // 30 days (1 month)
    });
  }
}
