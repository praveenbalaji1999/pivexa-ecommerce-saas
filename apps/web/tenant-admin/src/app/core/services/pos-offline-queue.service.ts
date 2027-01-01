import { Injectable, signal } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';

export interface PosCatalogSnapshot {
  savedAt: string;
  storeName: string;
  storePhone: string;
  currency: string;
  defaultTaxRate: number;
  products: any[];
  inventory: any[];
}

export interface QueuedOfflinePosBill {
  idempotencyKey: string;
  localBillNumber: string;
  createdAt: string;
  status: 'PENDING' | 'CONFLICT';
  errorMessage?: string;
  payload: {
    items: Array<{ productId: string; variantId?: string; quantity: number; unitPriceOverride?: number }>;
    customerName?: string;
    customerPhone?: string;
    paymentMethod: 'CASH' | 'UPI' | 'CARD';
    paymentReference?: string;
    discountAmount?: number;
    idempotencyKey: string;
  };
  receiptPreview: any;
}

@Injectable({ providedIn: 'root' })
export class PosOfflineQueueService {
  readonly isOnline = signal<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  readonly pendingBills = signal<QueuedOfflinePosBill[]>([]);
  readonly syncing = signal<boolean>(false);

  private activeTenantId = 'default';
  private listenersBound = false;
  private onReconnectCb?: () => void;

  initForTenant(tenantId: string, onReconnect?: () => void): void {
    this.activeTenantId = tenantId || 'default';
    this.onReconnectCb = onReconnect;
    this.pendingBills.set(this.readQueue(this.activeTenantId));

    if (!this.listenersBound && typeof window !== 'undefined') {
      this.listenersBound = true;
      window.addEventListener('online', () => {
        this.isOnline.set(true);
        this.onReconnectCb?.();
      });
      window.addEventListener('offline', () => {
        this.isOnline.set(false);
      });
    }
  }

  saveSnapshot(snapshot: PosCatalogSnapshot): void {
    try {
      localStorage.setItem(this.cacheKey(this.activeTenantId), JSON.stringify(snapshot));
    } catch {
      // Ignore storage quota warnings in private browsing
    }
  }

  loadSnapshot(): PosCatalogSnapshot | null {
    try {
      const raw = localStorage.getItem(this.cacheKey(this.activeTenantId));
      return raw ? (JSON.parse(raw) as PosCatalogSnapshot) : null;
    } catch {
      return null;
    }
  }

  enqueueOfflineBill(input: {
    lines: Array<{
      productId: string;
      variantId?: string;
      name: string;
      sku: string;
      unitPrice: number;
      taxRate: number;
      quantity: number;
    }>;
    customerName?: string;
    customerPhone?: string;
    paymentMethod: 'CASH' | 'UPI' | 'CARD';
    paymentReference?: string;
    discountAmount: number;
    subtotal: number;
    taxAmount: number;
    totalAmount: number;
    currency: string;
    storeName: string;
    storePhone: string;
  }): QueuedOfflinePosBill {
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const rand = Math.floor(100000 + Math.random() * 900000);
    const localBillNumber = `OFFLINE-POS-${stamp}-${rand}`;
    const idempotencyKey = `offline_pos_${this.activeTenantId}_${Date.now()}_${rand}`;
    const createdAt = new Date().toISOString();

    const receiptItems = input.lines.map((l) => {
      const lineSub = Number((l.unitPrice * l.quantity).toFixed(2));
      const lineTax = Number(((lineSub * l.taxRate) / 100).toFixed(2));
      return {
        productNameSnapshot: l.name,
        skuSnapshot: l.sku,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        taxAmount: lineTax,
        totalAmount: Number((lineSub + lineTax).toFixed(2)),
      };
    });

    const queued: QueuedOfflinePosBill = {
      idempotencyKey,
      localBillNumber,
      createdAt,
      status: 'PENDING',
      payload: {
        items: input.lines.map((l) => ({
          productId: l.productId,
          ...(l.variantId ? { variantId: l.variantId } : {}),
          quantity: l.quantity,
          unitPriceOverride: l.unitPrice,
        })),
        customerName: input.customerName || undefined,
        customerPhone: input.customerPhone || undefined,
        paymentMethod: input.paymentMethod,
        paymentReference: input.paymentReference || undefined,
        discountAmount: input.discountAmount,
        idempotencyKey,
      },
      receiptPreview: {
        offlineQueued: true,
        channel: 'OFFLINE POS (QUEUED)',
        order: {
          orderNumber: localBillNumber,
          createdAt,
          currency: input.currency,
          paymentStatus: 'PAID',
          subtotal: input.subtotal,
          discountAmount: input.discountAmount,
          taxAmount: input.taxAmount,
          totalAmount: input.totalAmount,
        },
        customer: {
          fullName: input.customerName || 'Walk-in Customer',
          phone: input.customerPhone || '',
        },
        payment: {
          providerPaymentId: input.paymentReference || `OFFLINE-${input.paymentMethod}`,
          rawResponseJson: { paymentMethod: input.paymentMethod },
        },
        items: receiptItems,
        store: {
          storeName: input.storeName,
          phone: input.storePhone,
        },
      },
    };

    const next = [queued, ...this.pendingBills()];
    this.persistQueue(next);
    return queued;
  }

  queuedQtyFor(productId: string, variantId?: string): number {
    return this.pendingBills()
      .filter((b) => b.status === 'PENDING')
      .reduce((sum, bill) => {
        const matched = bill.payload.items.filter(
          (i) => i.productId === productId && (variantId ? i.variantId === variantId : true),
        );
        return sum + matched.reduce((s, i) => s + i.quantity, 0);
      }, 0);
  }

  discardBill(idempotencyKey: string): void {
    const next = this.pendingBills().filter((b) => b.idempotencyKey !== idempotencyKey);
    this.persistQueue(next);
  }

  async syncAll(
    submitFn: (payload: QueuedOfflinePosBill['payload']) => Observable<any>,
  ): Promise<{ synced: number; conflicts: number; networkDropped: boolean }> {
    const current = this.pendingBills();
    if (this.syncing() || current.length === 0 || !this.isOnline()) {
      return { synced: 0, conflicts: 0, networkDropped: false };
    }

    this.syncing.set(true);
    let synced = 0;
    let conflicts = 0;
    let networkDropped = false;

    // Replay oldest bill first (FIFO) to preserve accurate stock order
    const ordered = [...current].reverse();
    const remaining: QueuedOfflinePosBill[] = [];

    for (const bill of ordered) {
      if (networkDropped) {
        remaining.unshift(bill);
        continue;
      }
      try {
        await firstValueFrom(submitFn(bill.payload));
        synced += 1;
      } catch (err: any) {
        if (!err?.status || err.status === 0 || err.status >= 502) {
          networkDropped = true;
          this.isOnline.set(false);
          remaining.unshift(bill);
        } else {
          conflicts += 1;
          remaining.unshift({
            ...bill,
            status: 'CONFLICT',
            errorMessage:
              err?.error?.error?.message || `Server rejected bill (HTTP ${err.status}). Check stock & retry.`,
          });
        }
      }
    }

    this.persistQueue(remaining);
    this.syncing.set(false);
    return { synced, conflicts, networkDropped };
  }

  private cacheKey(tenantId: string): string {
    return `pvx_pos_cache_${tenantId}`;
  }

  private queueKey(tenantId: string): string {
    return `pvx_pos_queue_${tenantId}`;
  }

  private readQueue(tenantId: string): QueuedOfflinePosBill[] {
    try {
      const raw = localStorage.getItem(this.queueKey(tenantId));
      return raw ? (JSON.parse(raw) as QueuedOfflinePosBill[]) : [];
    } catch {
      return [];
    }
  }

  private persistQueue(list: QueuedOfflinePosBill[]): void {
    this.pendingBills.set(list);
    try {
      localStorage.setItem(this.queueKey(this.activeTenantId), JSON.stringify(list));
    } catch {
      // Ignore storage quota errors
    }
  }
}
