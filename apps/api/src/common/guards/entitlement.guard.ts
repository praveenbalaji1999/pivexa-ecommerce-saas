import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  QuotaResource,
  REQUIRE_FEATURE_KEY,
  REQUIRE_QUOTA_KEY,
} from '../decorators/entitlement.decorators';
import { PivexaRequest } from '../types/request-context.type';
import { EntitlementService } from '../../modules/subscriptions/entitlement.service';

@Injectable()
export class EntitlementGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly entitlementService: EntitlementService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredFeature = this.reflector.getAllAndOverride<string | undefined>(
      REQUIRE_FEATURE_KEY,
      [context.getHandler(), context.getClass()],
    );
    const requiredQuota = this.reflector.getAllAndOverride<QuotaResource | undefined>(
      REQUIRE_QUOTA_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredFeature && !requiredQuota) {
      return true;
    }

    const request = context.switchToHttp().getRequest<PivexaRequest>();
    const tenantId = request.tenantContext?.tenantId;
    if (!tenantId) {
      return true;
    }

    if (requiredFeature) {
      await this.entitlementService.assertFeatureEnabled(tenantId, requiredFeature);
    }
    if (requiredQuota) {
      await this.entitlementService.assertQuotaAvailable(tenantId, requiredQuota, 1);
    }

    return true;
  }
}
