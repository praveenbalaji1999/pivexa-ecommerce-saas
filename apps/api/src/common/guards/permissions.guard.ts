import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { REQUIRED_PERMISSIONS_KEY } from '../decorators/auth.decorators';
import { PivexaRequest } from '../types/request-context.type';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<string[] | undefined>(
      REQUIRED_PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!required || required.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<PivexaRequest>();
    const actor = request.actor;
    if (!actor) {
      throw new ForbiddenException({
        code: 'PERMISSION_DENIED',
        message: 'Missing authenticated actor.',
      });
    }

    const granted = new Set(actor.permissions);
    const hasAll = required.every((perm) => {
      if (granted.has(perm)) {
        return true;
      }
      if (perm.startsWith('platform:') && granted.has('platform:*')) {
        return true;
      }
      if (perm.startsWith('tenant:') && granted.has('tenant:*')) {
        return true;
      }
      return false;
    });

    if (!hasAll) {
      throw new ForbiddenException({
        code: 'INSUFFICIENT_PERMISSIONS',
        message: `Missing required permission(s): ${required.join(', ')}`,
      });
    }

    return true;
  }
}
