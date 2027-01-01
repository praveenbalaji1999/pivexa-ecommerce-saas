import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TenantAdminApiService } from '../../core/services/tenant-admin-api.service';

@Component({
  selector: 'pvx-ta-reports',
  standalone: true,
  imports: [CurrencyPipe, DatePipe, FormsModule, MatCardModule, MatButtonModule, MatFormFieldModule, MatInputModule],
  template: `
    <div class="head">
      <div><h1>Store Sales Reports</h1><p>Online Storefront vs. Offline Counter POS sales breakdown &amp; CSV export.</p></div>
      <button mat-flat-button color="primary" (click)="exportCsv()">Export Sales CSV</button>
    </div>

    <mat-card class="panel">
      <div class="filters">
        <mat-form-field appearance="outline"><mat-label>From Date</mat-label><input matInput type="date" [(ngModel)]="fromDate" /></mat-form-field>
        <mat-form-field appearance="outline"><mat-label>To Date</mat-label><input matInput type="date" [(ngModel)]="toDate" /></mat-form-field>
        <button mat-stroked-button (click)="load()">Apply Filter</button>
      </div>

      @if (report(); as r) {
        <div class="kpis">
          <div class="kpi-box"><span>Total Orders</span><strong>{{ r.orderCount }}</strong></div>
          <div class="kpi-box"><span>Gross Sales</span><strong>{{ r.grossSales | currency: 'INR' : 'symbol' : '1.0-2' }}</strong></div>
          <div class="kpi-box"><span>Paid Revenue</span><strong>{{ r.paidRevenue | currency: 'INR' : 'symbol' : '1.0-2' }}</strong></div>
          @if (r.channelSplit; as cs) {
            <div class="kpi-box online"><span>Online Sales ({{ cs.onlineOrders }})</span><strong>{{ cs.onlineSales | currency: 'INR' : 'symbol' : '1.0-2' }}</strong></div>
            <div class="kpi-box pos"><span>Offline POS Sales ({{ cs.posOrders }})</span><strong>{{ cs.posSales | currency: 'INR' : 'symbol' : '1.0-2' }}</strong></div>
          }
        </div>

        @if (r.orders?.length) {
          <table class="tbl" style="margin-top: 20px;">
            <thead><tr><th>Bill / Order #</th><th>Sale Type</th><th>Status</th><th>Payment</th><th>Total</th><th>Date</th></tr></thead>
            <tbody>
              @for (o of r.orders; track o.id) {
                <tr>
                  <td><code>{{ o.orderNumber }}</code></td>
                  <td>
                    <span class="ch-badge" [class.ch-pos]="o.orderNumber.startsWith('POS-')" [class.ch-online]="!o.orderNumber.startsWith('POS-')">
                      {{ o.orderNumber.startsWith('POS-') ? 'OFFLINE POS' : 'ONLINE SALE' }}
                    </span>
                  </td>
                  <td>{{ o.orderStatus }}</td>
                  <td>{{ o.paymentStatus }}</td>
                  <td><strong>{{ o.totalAmount | currency: o.currency : 'symbol' : '1.0-2' }}</strong></td>
                  <td>{{ o.createdAt | date: 'short' }}</td>
                </tr>
              }
            </tbody>
          </table>
        }
      }
    </mat-card>
  `,
  styles: [
    `
      .head { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 16px; }
      .head h1 { margin: 0 0 4px; font-size: 24px; }
      .head p { margin: 0; color: #475569; font-size: 14px; }
      .panel { padding: 20px; }
      .filters { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; margin-bottom: 16px; }
      .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); gap: 12px; }
      .kpi-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px 16px; }
      .kpi-box.online { border-left: 4px solid #4f46e5; }
      .kpi-box.pos { border-left: 4px solid #059669; }
      .kpi-box span { display: block; font-size: 11.5px; font-weight: 700; color: #64748b; text-transform: uppercase; }
      .kpi-box strong { font-size: 20px; font-weight: 800; }
      .ch-badge { font-size: 10.5px; font-weight: 800; padding: 3px 9px; border-radius: 999px; }
      .ch-online { background: #eef2ff; color: #4338ca; }
      .ch-pos { background: #ecfdf5; color: #047857; }
    `,
  ],
})
export class ReportsPageComponent implements OnInit {
  private readonly api = inject(TenantAdminApiService);
  fromDate = '';
  toDate = '';
  readonly report = signal<any>(null);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.api.getSalesReport(this.fromDate || undefined, this.toDate || undefined).subscribe({
      next: (r) => this.report.set(r),
      error: () => {},
    });
  }

  exportCsv(): void {
    this.api.getSalesReport(this.fromDate || undefined, this.toDate || undefined, 'csv').subscribe({
      next: (res) => {
        const blob = new Blob([res.csv || ''], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = res.filename || 'sales-report.csv';
        a.click();
        URL.revokeObjectURL(url);
      },
      error: () => {},
    });
  }
}
