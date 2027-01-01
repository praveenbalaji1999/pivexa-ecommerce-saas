import { Injectable } from '@nestjs/common';
import { Observable, Subject, filter } from 'rxjs';

export type TenantRealtimeEventType =
  | 'ORDER_CREATED'
  | 'POS_SALE_CREATED'
  | 'ORDER_STATUS_UPDATED'
  | 'STOCK_UPDATED'
  | 'STORE_SETTINGS_UPDATED';

export interface TenantRealtimeEvent {
  tenantId: string;
  type: TenantRealtimeEventType;
  orderNumber?: string;
  channel?: 'ONLINE' | 'IN_STORE_POS';
  productIds?: string[];
  timestamp: string;
}

/**
 * In-process tenant-isolated real-time event bus.
 * Ready to bridge via Redis Pub/Sub when scaling horizontally across multiple API instances.
 */
@Injectable()
export class RealtimeEventsService {
  private readonly stream$ = new Subject<TenantRealtimeEvent>();

  emitOrderAndStockChange(
    tenantId: string,
    payload: {
      type: 'ORDER_CREATED' | 'POS_SALE_CREATED' | 'ORDER_STATUS_UPDATED';
      orderNumber?: string;
      channel?: 'ONLINE' | 'IN_STORE_POS';
      productIds?: string[];
    },
  ): void {
    this.stream$.next({
      tenantId,
      type: payload.type,
      orderNumber: payload.orderNumber,
      channel: payload.channel,
      productIds: payload.productIds,
      timestamp: new Date().toISOString(),
    });
  }

  emitStockChange(tenantId: string, productIds: string[]): void {
    this.stream$.next({
      tenantId,
      type: 'STOCK_UPDATED',
      productIds,
      timestamp: new Date().toISOString(),
    });
  }

  emitStoreSettingsUpdated(tenantId: string): void {
    this.stream$.next({
      tenantId,
      type: 'STORE_SETTINGS_UPDATED',
      timestamp: new Date().toISOString(),
    });
  }

  forTenant(tenantId: string): Observable<TenantRealtimeEvent> {
    return this.stream$.asObservable().pipe(filter((evt) => evt.tenantId === tenantId));
  }
}
