import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PLATFORM_ONLY_KEY } from '../decorators/auth.decorators';
import { PivexaRequest } from '../types/request-context.type';

@Injectable()
export class PlatformOnlyGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const platformOnly = this.reflector.getAllAndOverride<boolean>(IS_PLATFORM_ONLY_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!platformOnly) {
      return true;
    }

    const request = context.switchToHttp().getRequest<PivexaRequest>();
    const actor = request.actor;
    if (!actor || actor.actorType !== 'PLATFORM_USER' || !actor.isPlatformAdmin) {
      throw new ForbiddenException({
        code: 'PLATFORM_ADMIN_REQUIRED',
        message: 'This endpoint is restricted to PIVEXA Master Admin users.',
      });
    }
    return true;
  }
}
