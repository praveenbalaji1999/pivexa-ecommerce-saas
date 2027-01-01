import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TenantAdminApiService } from '../../core/services/tenant-admin-api.service';
import { PaginationBarComponent } from '../../shared/components/pagination-bar.component';
import { PivexaModalService } from '../../shared/components/pivexa-modal.service';
import { StatusPillComponent } from '../../shared/components/status-pill.component';

@Component({
  selector: 'pvx-ta-customers',
  standalone: true,
  imports: [
    DatePipe,
    FormsModule,
    ReactiveFormsModule,
    MatCardModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    PaginationBarComponent,
    StatusPillComponent,
  ],
  template: `
    <div class="head">
      <h1>Customers &amp; Discount Coupons</h1>
      <p>Manage promotional coupon codes (pause, activate, delete) and control registered customer access.</p>
    </div>
    @if (feedback()) { <div class="banner ok">{{ feedback() }}</div> }
    @if (error()) { <div class="banner err">{{ error() }}</div> }

    <mat-card class="panel">
      <h2>Create Coupon</h2>
      <form [formGroup]="couponForm" (ngSubmit)="createCoupon()" class="grid-form">
        <mat-form-field appearance="outline"><mat-label>Code</mat-label><input matInput formControlName="code" placeholder="SAVE10" /></mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Type</mat-label>
          <mat-select formControlName="type">
            <mat-option value="PERCENTAGE">Percentage (%)</mat-option>
            <mat-option value="FIXED">Fixed Amount</mat-option>
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline"><mat-label>Value</mat-label><input matInput type="number" formControlName="value" /></mat-form-field>
        <div class="full"><button mat-flat-button color="primary" type="submit" [disabled]="couponForm.invalid">Add Coupon</button></div>
      </form>

      @if (coupons().length > 0) {
        <table class="tbl coupon-tbl">
          <thead>
            <tr><th>Code</th><th>Discount</th><th>Used</th><th>Status</th><th>Actions</th></tr>
          </thead>
          <tbody>
            @for (c of coupons(); track c.id) {
              <tr>
                <td><code>{{ c.code }}</code></td>
                <td>{{ c.type === 'PERCENTAGE' ? c.value + '% OFF' : '₹' + c.value + ' OFF' }}</td>
                <td>{{ c.usageCount ?? 0 }}</td>
                <td>
                  <pvx-ta-status-pill
                    [label]="c.isActive ? 'ACTIVE' : 'PAUSED'"
                    [variant]="c.isActive ? 'ok' : 'neutral'"
                  />
                </td>
                <td>
                  <div class="row-actions">
                    <button type="button" class="act-btn" (click)="toggleCoupon(c)">
                      {{ c.isActive ? 'Pause' : 'Activate' }}
                    </button>
                    <button type="button" class="act-btn danger" (click)="deleteCoupon(c)">Delete</button>
                  </div>
                </td>
              </tr>
            }
          </tbody>
        </table>
      }
    </mat-card>

    <mat-card class="panel">
      <div class="list-head">
        <h2>Customers ({{ totalCustomers() }})</h2>
        <div class="search-row">
          <input type="search" class="search-inp" [(ngModel)]="searchTerm" (keyup.enter)="onSearch()" placeholder="Search customer name or email..." />
          <button mat-stroked-button type="button" (click)="onSearch()">Search</button>
        </div>
      </div>
      @if (customers().length === 0) {
        <p class="empty">No customers found.</p>
      } @else {
        <table class="tbl">
          <thead>
            <tr><th>Name</th><th>Email</th><th>Orders</th><th>Status</th><th>Joined</th><th>Actions</th></tr>
          </thead>
          <tbody>
            @for (c of customers(); track c.id) {
              <tr>
                <td><strong>{{ c.fullName }}</strong></td>
                <td>{{ c.email }}</td>
                <td>{{ c._count?.orders ?? 0 }}</td>
                <td>
                  <pvx-ta-status-pill
                    [label]="c.status"
                    [variant]="c.status === 'ACTIVE' ? 'ok' : 'error'"
                  />
                </td>
                <td>{{ c.createdAt | date: 'mediumDate' }}</td>
                <td>
                  <button
                    type="button"
                    class="act-btn"
                    [class.danger]="c.status === 'ACTIVE'"
                    (click)="toggleCustomerStatus(c)"
                  >
                    {{ c.status === 'ACTIVE' ? 'Block' : 'Activate' }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </table>
        <pvx-ta-pagination
          label="customers"
          [page]="page()"
          [limit]="limit()"
          [total]="totalCustomers()"
          [totalPages]="totalPages()"
          (pageChange)="onPageChange($event)"
          (limitChange)="onLimitChange($event)"
        />
      }
    </mat-card>
  `,
  styles: [
    `
      .head { margin-bottom: 16px; }
      .head h1 { margin: 0 0 4px; font-size: 24px; }
      .head p { margin: 0; color: #475569; font-size: 14px; }
      .banner { padding: 10px 14px; border-radius: 8px; margin-bottom: 12px; font-size: 13px; }
      .banner.ok { background: #dcfce7; color: #166534; }
      .banner.err { background: #fee2e2; color: #991b1b; }
      .panel { padding: 20px; margin-bottom: 16px; }
      .panel h2 { margin: 0 0 12px; font-size: 16px; }
      .grid-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; }
      .full { grid-column: 1 / -1; }
      .coupon-tbl { margin-top: 14px; }
      .tbl { width: 100%; border-collapse: collapse; font-size: 13px; }
      .tbl th, .tbl td { text-align: left; padding: 9px 8px; border-bottom: 1px solid #e2e8f0; }
      .list-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 12px; }
      .list-head h2 { margin: 0; }
      .search-row { display: flex; gap: 8px; align-items: center; }
      .search-inp { border: 1px solid #cbd5e1; border-radius: 9px; padding: 7px 12px; font-size: 13px; min-width: 220px; font-family: inherit; }
      .row-actions { display: flex; gap: 6px; flex-wrap: wrap; }
      .act-btn { border: 1px solid #cbd5e1; background: #fff; color: #0f172a; border-radius: 8px; padding: 5px 10px; font-size: 12px; font-weight: 700; cursor: pointer; font-family: inherit; }
      .act-btn.danger { color: #b91c1c; border-color: #fecaca; }
      .empty { color: #64748b; font-size: 13px; }
    `,
  ],
})
export class CustomersPageComponent implements OnInit {
  private readonly api = inject(TenantAdminApiService);
  private readonly fb = inject(FormBuilder);
  private readonly modal = inject(PivexaModalService);

  readonly customers = signal<any[]>([]);
  readonly page = signal(1);
  readonly limit = signal(15);
  readonly totalCustomers = signal(0);
  readonly totalPages = signal(1);
  searchTerm = '';
  readonly coupons = signal<any[]>([]);
  readonly feedback = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  readonly couponForm = this.fb.nonNullable.group({
    code: ['', [Validators.required, Validators.minLength(2)]],
    type: ['PERCENTAGE', Validators.required],
    value: [10, [Validators.required, Validators.min(1)]],
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.api.listCustomers(this.searchTerm.trim(), this.page(), this.limit()).subscribe({
      next: (r) => {
        this.customers.set(r.items);
        this.totalCustomers.set(r.total);
        this.totalPages.set(r.totalPages);
      },
      error: () => {},
    });
    this.api.listCoupons().subscribe({ next: (c) => this.coupons.set(c), error: () => {} });
  }

  onSearch(): void {
    this.page.set(1);
    this.load();
  }

  onPageChange(p: number): void {
    this.page.set(p);
    this.load();
  }

  onLimitChange(l: number): void {
    this.limit.set(l);
    this.page.set(1);
    this.load();
  }

  createCoupon(): void {
    if (this.couponForm.invalid) return;
    const now = new Date();
    const endsAt = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);
    this.api
      .createCoupon({
        ...this.couponForm.getRawValue(),
        startsAt: now.toISOString(),
        endsAt: endsAt.toISOString(),
      })
      .subscribe({
        next: () => {
          this.couponForm.reset({ type: 'PERCENTAGE', value: 10 });
          this.feedback.set('Coupon created.');
          this.load();
        },
        error: (err) => this.error.set(err?.error?.error?.message || 'Failed to create coupon.'),
      });
  }

  toggleCoupon(c: any): void {
    this.api.toggleCoupon(c.id, !c.isActive).subscribe({
      next: () => {
        this.feedback.set(`Coupon "${c.code}" ${c.isActive ? 'paused' : 'activated'}.`);
        this.load();
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Failed to update coupon.'),
    });
  }

  async deleteCoupon(c: any): Promise<void> {
    const ok = await this.modal.confirm({
      eyebrow: 'DELETE COUPON',
      title: `Delete coupon "${c.code}"?`,
      subtitle: 'Customers will no longer be able to apply this promo code at checkout.',
      tone: 'danger',
      confirmText: 'Delete Coupon',
    });
    if (!ok) return;
    this.api.deleteCoupon(c.id).subscribe({
      next: () => {
        this.feedback.set(`Coupon "${c.code}" deleted.`);
        this.load();
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Failed to delete coupon.'),
    });
  }

  async toggleCustomerStatus(c: any): Promise<void> {
    const nextStatus = c.status === 'ACTIVE' ? 'BLOCKED' : 'ACTIVE';
    const ok = await this.modal.confirm({
      eyebrow: 'CUSTOMER ACCESS',
      title: `${nextStatus === 'BLOCKED' ? 'Block' : 'Activate'} ${c.fullName}?`,
      subtitle:
        nextStatus === 'BLOCKED'
          ? 'Blocked customers cannot place new orders, while their past order & invoice history stays intact.'
          : 'This customer will be able to sign in and place orders again.',
      tone: nextStatus === 'BLOCKED' ? 'danger' : 'info',
      confirmText: nextStatus === 'BLOCKED' ? 'Block Customer' : 'Activate Customer',
    });
    if (!ok) return;
    this.api.updateCustomerStatus(c.id, nextStatus).subscribe({
      next: () => {
        this.feedback.set(`Customer ${c.fullName} is now ${nextStatus}.`);
        this.load();
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Failed to update customer status.'),
    });
  }
}
