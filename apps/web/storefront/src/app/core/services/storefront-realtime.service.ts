import { Injectable, inject, signal } from '@angular/core';
import { Subject } from 'rxjs';
import { environment } from '../../../environments/environment';
import { StoreContextService } from './store-context.service';

export interface StorefrontStockEvent {
  type: 'CONNECTED' | 'STOCK_UPDATED' | 'STORE_SETTINGS_UPDATED';
  productIds?: string[];
  timestamp?: string;
}

/**
 * Single zero-polling SSE stream per open storefront tab.
 * Receives privacy-safe STOCK_UPDATED pings whenever in-store POS or online sales change inventory.
 */
@Injectable({ providedIn: 'root' })
export class StorefrontRealtimeService {
  private readonly storeCtx = inject(StoreContextService);
  private controller: AbortController | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private active = false;
  private retryDelayMs = 2500;

  readonly connected = signal(false);
  readonly stockUpdated$ = new Subject<StorefrontStockEvent>();
  readonly storeSettingsUpdated$ = new Subject<StorefrontStockEvent>();

  connect(): void {
    if (this.active || typeof fetch === 'undefined') return;
    this.active = true;
    void this.openStream();
  }

  disconnect(): void {
    this.active = false;
    this.connected.set(false);
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.controller?.abort();
    this.controller = null;
  }

  private async openStream(): Promise<void> {
    if (!this.active) return;
    const domain = this.storeCtx.getStoreDomain();

    this.controller?.abort();
    const ctrl = new AbortController();
    this.controller = ctrl;

    try {
      const response = await fetch(`${environment.apiBaseUrl}/realtime/storefront-stream`, {
        method: 'GET',
        headers: {
          'X-Store-Domain': domain,
          Accept: 'text/event-stream',
        },
        signal: ctrl.signal,
      });

      if (!response.ok || !response.body) {
        throw new Error(`Storefront SSE failed (${response.status})`);
      }

      this.connected.set(true);
      this.retryDelayMs = 2500;

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (this.active) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split('\n\n');
        buffer = parts.pop() || '';

        for (const chunk of parts) {
          const dataLine = chunk
            .split('\n')
            .find((l) => l.startsWith('data:'));
          if (!dataLine) continue;
          try {
            const parsed = JSON.parse(dataLine.slice(5).trim()) as StorefrontStockEvent;
            if (parsed.type === 'STOCK_UPDATED') {
              this.stockUpdated$.next(parsed);
            } else if (parsed.type === 'STORE_SETTINGS_UPDATED') {
              this.storeSettingsUpdated$.next(parsed);
            }
          } catch {
            // Ignore heartbeat comments
          }
        }
      }
    } catch {
      // Auto-reconnect below if active
    } finally {
      this.connected.set(false);
      if (this.active) {
        const delay = this.retryDelayMs;
        this.retryDelayMs = Math.min(20_000, Math.round(this.retryDelayMs * 1.8));
        this.reconnectTimer = setTimeout(() => {
          void this.openStream();
        }, delay);
      }
    }
  }
}
