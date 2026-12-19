import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedUser } from '../../auth/interfaces/jwt-payload.interface';

export function parsePlatformAdminEmails(raw: string | undefined | null): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Authoritative double-lock guard for /api/v1/admin/* endpoints:
 * 1. Performs a fresh PostgreSQL lookup on user.id (never trusts cached Redis sessions or JWT claims).
 * 2. Requires user.isActive === true AND user.isPlatformAdmin === true.
 * 3. In production, requires PLATFORM_ADMIN_EMAILS to be configured and include user.email (fail-closed).
 *    In non-production, if PLATFORM_ADMIN_EMAILS is configured, it must also include user.email.
 */
@Injectable()
export class PlatformAdminGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
    const authUser = request.user;

    if (!authUser?.userId) {
      throw new UnauthorizedException('Authentication required');
    }

    const dbUser = await this.prisma.user.findUnique({
      where: { id: authUser.userId },
      select: {
        id: true,
        email: true,
        isActive: true,
        isPlatformAdmin: true,
        tokenVersion: true,
      },
    });

    if (!dbUser || !dbUser.isActive || !dbUser.isPlatformAdmin) {
      throw new ForbiddenException('Platform admin access required');
    }

    if (
      authUser.tokenVersion !== undefined &&
      dbUser.tokenVersion !== authUser.tokenVersion
    ) {
      throw new UnauthorizedException('Session has been revoked');
    }

    const nodeEnv =
      this.configService.get<string>('NODE_ENV') ?? process.env.NODE_ENV ?? 'development';
    const allowlist = parsePlatformAdminEmails(
      this.configService.get<string>('PLATFORM_ADMIN_EMAILS') ?? process.env.PLATFORM_ADMIN_EMAILS,
    );

    if (nodeEnv === 'production' && allowlist.length === 0) {
      throw new ForbiddenException('Platform admin allowlist is not configured');
    }

    if (allowlist.length > 0 && !allowlist.includes(dbUser.email.toLowerCase())) {
      throw new ForbiddenException('Account email is not authorized for platform admin access');
    }

    return true;
  }
}
