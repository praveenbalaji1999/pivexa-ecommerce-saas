import { Global, Module } from '@nestjs/common';
import { EntitlementService } from './entitlement.service';
import { SubscriptionsController } from './subscriptions.controller';
import { SubscriptionsService } from './subscriptions.service';

@Global()
@Module({
  controllers: [SubscriptionsController],
  providers: [SubscriptionsService, EntitlementService],
  exports: [SubscriptionsService, EntitlementService],
})
export class SubscriptionsModule {}
