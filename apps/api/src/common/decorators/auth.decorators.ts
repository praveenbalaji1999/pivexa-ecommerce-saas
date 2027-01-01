import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { AuthenticatedActor, PivexaRequest } from '../types/request-context.type';

export const IS_PUBLIC_KEY = 'pivexa:isPublic';
export const IS_PLATFORM_ONLY_KEY = 'pivexa:isPlatformOnly';
export const TENANT_SCOPED_KEY = 'pivexa:tenantScoped';
export const REQUIRED_PERMISSIONS_KEY = 'pivexa:requiredPermissions';

export interface TenantScopedOptions {
  allowSuspended?: boolean;
}

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const PlatformOnly = () => SetMetadata(IS_PLATFORM_ONLY_KEY, true);

export const TenantScoped = (options: TenantScopedOptions = {}) =>
  SetMetadata(TENANT_SCOPED_KEY, options);

export const RequirePermissions = (...permissions: string[]) =>
  SetMetadata(REQUIRED_PERMISSIONS_KEY, permissions);

export const CurrentActor = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedActor | undefined => {
    const request = ctx.switchToHttp().getRequest<PivexaRequest>();
    return request.actor;
  },
);
