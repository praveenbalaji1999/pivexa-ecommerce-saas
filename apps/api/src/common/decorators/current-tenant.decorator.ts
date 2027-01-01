import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { PivexaRequest, TenantContext } from '../types/request-context.type';

export const CurrentTenant = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): TenantContext | undefined => {
    const request = ctx.switchToHttp().getRequest<PivexaRequest>();
    return request.tenantContext;
  },
);
