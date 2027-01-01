import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import {
  InvoiceListItem,
  MasterAdminApiService,
  SubscriptionListItem,
} from '../../core/services/master-admin-api.service';
import { PivexaModalService } from '../../shared/components/pivexa-modal.service';
import { StatusPillComponent } from '../../shared/components/status-pill.component';

@Component({
  selector: 'pvx-ma-billing',
  standalone: true,
  imports: [CurrencyPipe, DatePipe, MatCardModule, MatButtonModule, MatProgressSpinnerModule, StatusPillComponent],
  template: `
    <div class="page-head">
      <div>
        <h1>Platform Billing & Subscriptions</h1>
        <p>Manage tenant subscriptions, run renewal/grace lifecycle sweeps, and settle invoices.</p>
      </div>
      <button mat-flat-button color="primary" (click)="runSweep()" [disabled]="sweeping()">
        {{ sweeping() ? 'Running Sweep...' : 'Run Lifecycle Sweep' }}
      </button>
    </div>

    @if (feedback()) { <div class="banner success">{{ feedback() }}</div> }
    @if (error()) { <div class="banner error">{{ error() }}</div> }

    <mat-card class="panel">
      <h2>Tenant Subscriptions</h2>
      @if (loading()) {
        <div class="state-row"><mat-spinner diameter="24" /><span>Loading subscriptions...</span></div>
      } @else if (subscriptions().length === 0) {
        <p class="empty">No subscriptions recorded yet.</p>
      } @else {
        <table class="data-table">
          <thead>
            <tr>
              <th>Tenant</th>
              <th>Plan</th>
              <th>Cycle</th>
              <th>Status</th>
              <th>Period Ends</th>
            </tr>
          </thead>
          <tbody>
            @for (s of subscriptions(); track s.id) {
              <tr>
                <td><strong>{{ s.tenant.businessName }}</strong></td>
                <td>{{ s.plan.name }}</td>
                <td>{{ s.billingCycle }}</td>
                <td><pvx-ma-status-pill [label]="s.status" [variant]="s.status === 'ACTIVE' ? 'ok' : s.status === 'TRIAL' ? 'warn' : 'error'" /></td>
                <td>{{ s.currentPeriodEnd | date: 'mediumDate' }}</td>
              </tr>
            }
          </tbody>
        </table>
      }
    </mat-card>

    <mat-card class="panel">
      <h2>Subscription Invoices</h2>
      @if (invoices().length === 0) {
        <p class="empty">No invoices generated yet.</p>
      } @else {
        <table class="data-table">
          <thead>
            <tr>
              <th>Invoice #</th>
              <th>Tenant</th>
              <th>Amount</th>
              <th>Status</th>
              <th>Due Date</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            @for (inv of invoices(); track inv.id) {
              <tr>
                <td><code>{{ inv.invoiceNumber }}</code></td>
                <td>{{ inv.tenant.businessName }}</td>
                <td>{{ inv.totalAmount | currency: inv.currency : 'symbol' : '1.0-2' }}</td>
                <td><pvx-ma-status-pill [label]="inv.status" [variant]="inv.status === 'PAID' ? 'ok' : 'warn'" /></td>
                <td>{{ inv.dueDate | date: 'mediumDate' }}</td>
                <td>
                  @if (inv.status !== 'PAID') {
                    <button mat-stroked-button (click)="markPaid(inv)">Mark Paid (Manual)</button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      }
    </mat-card>
  `,
  styles: [
    `
      .page-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 16px; }
      .page-head h1 { margin: 0 0 4px; font-size: 24px; }
      .page-head p { margin: 0; color: #475569; font-size: 14px; }
      .banner { padding: 10px 14px; border-radius: 8px; margin-bottom: 14px; font-size: 13px; }
      .banner.success { background: #dcfce7; color: #166534; }
      .banner.error { background: #fee2e2; color: #991b1b; }
      .panel { padding: 20px; margin-bottom: 16px; }
      .panel h2 { margin: 0 0 12px; font-size: 16px; }
      .data-table { width: 100%; border-collapse: collapse; font-size: 13px; }
      .data-table th, .data-table td { text-align: left; padding: 10px 8px; border-bottom: 1px solid #e2e8f0; }
      .data-table th { color: #64748b; font-size: 12px; font-weight: 600; }
      .state-row { display: flex; align-items: center; gap: 10px; padding: 12px 0; }
      .empty { color: #64748b; font-size: 13px; }
    `,
  ],
})
export class BillingPageComponent implements OnInit {
  private readonly api = inject(MasterAdminApiService);
  private readonly modal = inject(PivexaModalService);

  readonly loading = signal(true);
  readonly sweeping = signal(false);
  readonly subscriptions = signal<SubscriptionListItem[]>([]);
  readonly invoices = signal<InvoiceListItem[]>([]);
  readonly feedback = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.api.listSubscriptions().subscribe({
      next: (res) => {
        this.subscriptions.set(res.items);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.error?.error?.message || 'Failed to load subscriptions.');
        this.loading.set(false);
      },
    });
    this.api.listInvoices().subscribe({
      next: (res) => this.invoices.set(res.items),
      error: () => {},
    });
  }

  runSweep(): void {
    this.sweeping.set(true);
    this.api.runLifecycleSweep().subscribe({
      next: (res) => {
        this.sweeping.set(false);
        this.feedback.set(`Lifecycle sweep completed: ${JSON.stringify(res)}`);
        this.load();
      },
      error: (err) => {
        this.sweeping.set(false);
        this.error.set(err?.error?.error?.message || 'Sweep failed.');
      },
    });
  }

  async markPaid(inv: InvoiceListItem): Promise<void> {
    const res = await this.modal.open({
      eyebrow: 'PLATFORM BILLING',
      title: `Settle Invoice ${inv.invoiceNumber}`,
      subtitle: `Mark this invoice as PAID and activate the tenant's subscription.`,
      tone: 'success',
      confirmText: 'Mark as Paid',
      fields: [
        {
          key: 'note',
          label: 'Reference / Bank Transfer Note',
          type: 'text',
          defaultValue: 'Offline settlement',
          placeholder: 'UTR / NEFT / UPI transaction reference',
        },
      ],
    });
    if (!res) return;
    this.api.markInvoicePaid(inv.id, res['note'] || undefined).subscribe({
      next: () => {
        this.feedback.set(`Invoice ${inv.invoiceNumber} marked PAID and tenant subscription activated.`);
        this.load();
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Failed to settle invoice.'),
    });
  }
}
