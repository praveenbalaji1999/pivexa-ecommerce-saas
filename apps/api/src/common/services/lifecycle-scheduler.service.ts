import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InventoryService } from '../../modules/inventory/inventory.service';
import { SubscriptionsService } from '../../modules/subscriptions/subscriptions.service';

/**
 * Automatic background lifecycle sweeper:
 * - Releases expired unpaid checkout stock reservations every 5 minutes
 * - Runs SaaS trial/grace-period/suspension lifecycle sweeps every 60 minutes
 * Automatically disabled in NODE_ENV=test to keep unit tests deterministic.
 */
@Injectable()
export class LifecycleSchedulerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LifecycleSchedulerService.name);
  private reservationTimer: ReturnType<typeof setInterval> | null = null;
  private subscriptionTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly inventoryService: InventoryService,
    private readonly subscriptionsService: SubscriptionsService,
  ) {}

  onModuleInit(): void {
    if (process.env.NODE_ENV === 'test') return;

    this.reservationTimer = setInterval(() => {
      void this.sweepExpiredReservations();
    }, 5 * 60 * 1000);
    this.reservationTimer.unref?.();

    this.subscriptionTimer = setInterval(() => {
      void this.sweepSubscriptions();
    }, 60 * 60 * 1000);
    this.subscriptionTimer.unref?.();

    this.logger.log(
      'Background sweeps active: stock reservations (5m), subscription lifecycle (60m)',
    );
  }

  onModuleDestroy(): void {
    if (this.reservationTimer) clearInterval(this.reservationTimer);
    if (this.subscriptionTimer) clearInterval(this.subscriptionTimer);
  }

  private async sweepExpiredReservations(): Promise<void> {
    try {
      const res = await this.inventoryService.releaseExpiredReservations();
      if (res.releasedCount > 0) {
        this.logger.log(`Auto-released ${res.releasedCount} expired stock reservation(s)`);
      }
    } catch (err) {
      this.logger.warn(`Reservation sweep skipped: ${(err as Error).message}`);
    }
  }

  private async sweepSubscriptions(): Promise<void> {
    try {
      const res = await this.subscriptionsService.runLifecycleSweep();
      if (res.expiredTrials || res.movedToGrace || res.suspendedAfterGrace) {
        this.logger.log(`Subscription sweep processed: ${JSON.stringify(res)}`);
      }
    } catch (err) {
      this.logger.warn(`Subscription sweep skipped: ${(err as Error).message}`);
    }
  }
}
