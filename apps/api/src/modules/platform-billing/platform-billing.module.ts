import { Module } from '@nestjs/common';
import { PlatformBillingController } from './platform-billing.controller';
import { PlatformBillingService } from './platform-billing.service';
import { PlatformPaymentAdapter } from './providers/platform-payment.adapter';

@Module({
  controllers: [PlatformBillingController],
  providers: [PlatformBillingService, PlatformPaymentAdapter],
  exports: [PlatformBillingService, PlatformPaymentAdapter],
})
export class PlatformBillingModule {}
