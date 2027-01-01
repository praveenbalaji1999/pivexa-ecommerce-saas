import { Injectable, inject, signal } from '@angular/core';
import { Subject } from 'rxjs';
import { environment } from '../../../environments/environment';
import { TenantAuthService } from './tenant-auth.service';

export interface TenantRealtimeEvent {
  type: 'CONNECTED' | 'ORDER_CREATED' | 'POS_SALE_CREATED' | 'ORDER_STATUS_UPDATED' | 'STOCK_UPDATED';
  orderNumber?: string;
  channel?: 'ONLINE' | 'IN_STORE_POS';
  productIds?: string[];
  timestamp?: string;
}

@Injectable({ providedIn: 'root' })
export class TenantRealtimeService {
  private readonly auth = inject(TenantAuthService);
  private controller: AbortController | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private active = false;
  private retryDelayMs = 2000;

  readonly connected = signal(false);
  readonly events$ = new Subject<TenantRealtimeEvent>();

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
    const token = this.auth.token();
    if (!token) {
      this.connected.set(false);
      return;
    }

    this.controller?.abort();
    const ctrl = new AbortController();
    this.controller = ctrl;

    try {
      const response = await fetch(`${environment.apiBaseUrl}/realtime/tenant-stream`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'text/event-stream',
        },
        signal: ctrl.signal,
      });

      if (!response.ok || !response.body) {
        throw new Error(`SSE connection failed (${response.status})`);
      }

      this.connected.set(true);
      this.retryDelayMs = 2000;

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
            const parsed = JSON.parse(dataLine.slice(5).trim()) as TenantRealtimeEvent;
            this.events$.next(parsed);
          } catch {
            // Ignore malformed keepalive frames
          }
        }
      }
    } catch {
      // Fall through to reconnect if still active
    } finally {
      this.connected.set(false);
      if (this.active) {
        const delay = this.retryDelayMs;
        this.retryDelayMs = Math.min(15_000, Math.round(this.retryDelayMs * 1.8));
        this.reconnectTimer = setTimeout(() => {
          void this.openStream();
        }, delay);
      }
    }
  }
}
