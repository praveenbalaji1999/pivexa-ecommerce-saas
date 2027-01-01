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

@Component({
  selector: 'pvx-ta-customers',
  standalone: true,
  imports: [DatePipe, FormsModule, ReactiveFormsModule, MatCardModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule, PaginationBarComponent],
  template: `
    <div class="head"><h1>Customers & Discount Coupons</h1><p>View registered shoppers and manage promotional coupon codes.</p></div>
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
      <div class="chips">
        @for (c of coupons(); track c.id) {
          <span class="chip"><code>{{ c.code }}</code> · {{ c.type === 'PERCENTAGE' ? c.value + '%' : c.value }} ({{ c.usageCount }} used)</span>
        }
      </div>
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
          <thead><tr><th>Name</th><th>Email</th><th>Orders</th><th>Status</th><th>Joined</th></tr></thead>
          <tbody>
            @for (c of customers(); track c.id) {
              <tr><td>{{ c.fullName }}</td><td>{{ c.email }}</td><td>{{ c._count?.orders ?? 0 }}</td><td>{{ c.status }}</td><td>{{ c.createdAt | date: 'mediumDate' }}</td></tr>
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
      .chips { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
      .chip { background: #f1f5f9; padding: 4px 10px; border-radius: 999px; font-size: 12px; }
      .tbl { width: 100%; border-collapse: collapse; font-size: 13px; }
      .tbl th, .tbl td { text-align: left; padding: 9px 8px; border-bottom: 1px solid #e2e8f0; }
      .list-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 12px; }
      .list-head h2 { margin: 0; }
      .search-row { display: flex; gap: 8px; align-items: center; }
      .search-inp { border: 1px solid #cbd5e1; border-radius: 9px; padding: 7px 12px; font-size: 13px; min-width: 220px; font-family: inherit; }
      .empty { color: #64748b; font-size: 13px; }
    `,
  ],
})
export class CustomersPageComponent implements OnInit {
  private readonly api = inject(TenantAdminApiService);
  private readonly fb = inject(FormBuilder);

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
}
