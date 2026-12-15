import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

export const PUBLIC_SHARE_KEY = 'isPublicShare';
export const ALLOW_SHARE_TOKEN_KEY = 'allowShareToken';

export const PublicShare = () => SetMetadata(PUBLIC_SHARE_KEY, true);
export const AllowShareToken = () => SetMetadata(ALLOW_SHARE_TOKEN_KEY, true);

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUuidV4(value: unknown): value is string {
  return typeof value === 'string' && UUID_V4_REGEX.test(value.trim());
}

export interface RequestWithOwner {
  headers: Record<string, string | string[] | undefined>;
  ownerId?: string;
}

export const OwnerId = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string | undefined => {
    const req = ctx.switchToHttp().getRequest<RequestWithOwner>();
    return req.ownerId;
  },
);

@Injectable()
export class WorkspaceAuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublicShare = this.reflector.getAllAndOverride<boolean>(PUBLIC_SHARE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublicShare) {
      return true;
    }

    const allowShareToken = this.reflector.getAllAndOverride<boolean>(ALLOW_SHARE_TOKEN_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const req = context.switchToHttp().getRequest<RequestWithOwner>();
    const rawShareToken = req.headers['x-share-token'];
    const shareToken = Array.isArray(rawShareToken) ? rawShareToken[0] : rawShareToken;

    if (shareToken && shareToken.trim().length > 0) {
      if (!allowShareToken) {
        throw new ForbiddenException(
          'Operasi ini hanya tersedia bagi pemilik workspace utama.',
        );
      }
      return true;
    }

    const rawOwnerId = req.headers['x-owner-id'];
    const ownerId = Array.isArray(rawOwnerId) ? rawOwnerId[0] : rawOwnerId;
    if (!isValidUuidV4(ownerId)) {
      throw new UnauthorizedException(
        'Header x-owner-id (UUID v4 valid) wajib disertakan.',
      );
    }

    req.ownerId = ownerId.trim().toLowerCase();
    return true;
  }
}
