import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import {
  MasterAdminApiService,
  TenantListItem,
} from '../../core/services/master-admin-api.service';
import { StatusPillComponent } from '../../shared/components/status-pill.component';

@Component({
  selector: 'pvx-ma-tenants',
  standalone: true,
  imports: [
    DatePipe,
    ReactiveFormsModule,
    MatCardModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatProgressSpinnerModule,
    StatusPillComponent,
  ],
  template: `
    <div class="page-head">
      <div>
        <h1>Tenant Management</h1>
        <p>Approve, activate, suspend, block, or initiate audited support access for businesses.</p>
      </div>
      <button mat-flat-button color="primary" (click)="showCreate.set(!showCreate())">
        {{ showCreate() ? 'Close Form' : 'Register Tenant' }}
      </button>
    </div>

    @if (feedback()) {
      <div class="banner success">{{ feedback() }}</div>
    }
    @if (error()) {
      <div class="banner error">{{ error() }}</div>
    }

    @if (showCreate()) {
      <mat-card class="form-card">
        <h2>Register New Tenant</h2>
        <form [formGroup]="createForm" (ngSubmit)="createTenant()" class="grid-form">
          <mat-form-field appearance="outline"><mat-label>Business Name</mat-label><input matInput formControlName="businessName" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Owner Name</mat-label><input matInput formControlName="ownerName" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Email</mat-label><input matInput type="email" formControlName="email" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Phone</mat-label><input matInput formControlName="phone" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Initial Password</mat-label><input matInput type="password" formControlName="password" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Business Category</mat-label><input matInput formControlName="businessCategory" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Address</mat-label><input matInput formControlName="addressLine1" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>City</mat-label><input matInput formControlName="city" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>State</mat-label><input matInput formControlName="state" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Country</mat-label><input matInput formControlName="country" /></mat-form-field>
          <div class="form-actions">
            <button mat-flat-button color="primary" type="submit" [disabled]="saving() || createForm.invalid">
              {{ saving() ? 'Creating...' : 'Create Tenant' }}
            </button>
          </div>
        </form>
      </mat-card>
    }

    <mat-card class="panel">
      <div class="filters" [formGroup]="filterForm">
        <mat-form-field appearance="outline" class="search-field">
          <mat-label>Search business, slug or email</mat-label>
          <input matInput formControlName="search" (keyup.enter)="load()" />
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Status</mat-label>
          <mat-select formControlName="status" (selectionChange)="load()">
            <mat-option value="">All Statuses</mat-option>
            <mat-option value="TRIAL">TRIAL</mat-option>
            <mat-option value="ACTIVE">ACTIVE</mat-option>
            <mat-option value="GRACE_PERIOD">GRACE_PERIOD</mat-option>
            <mat-option value="SUSPENDED">SUSPENDED</mat-option>
            <mat-option value="BLOCKED">BLOCKED</mat-option>
            <mat-option value="EXPIRED">EXPIRED</mat-option>
          </mat-select>
        </mat-form-field>
        <button mat-stroked-button (click)="load()">Apply</button>
      </div>

      @if (loading()) {
        <div class="state-row"><mat-spinner diameter="24" /><span>Loading tenants...</span></div>
      } @else if (tenants().length === 0) {
        <p class="empty">No tenants match the current filter.</p>
      } @else {
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Business & Domain</th>
                <th>Contact</th>
                <th>Plan</th>
                <th>Status</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              @for (t of tenants(); track t.id) {
                <tr>
                  <td>
                    <strong>{{ t.businessName }}</strong>
                    <div class="sub">{{ t.domains?.[0]?.domain || t.slug }}</div>
                  </td>
                  <td>
                    <div>{{ t.email }}</div>
                    <div class="sub">{{ t.city }}, {{ t.country }}</div>
                  </td>
                  <td>{{ t.subscriptions?.[0]?.plan?.name || 'None' }}</td>
                  <td><pvx-ma-status-pill [label]="t.status" [variant]="statusVariant(t.status)" /></td>
                  <td>{{ t.createdAt | date: 'mediumDate' }}</td>
                  <td class="actions">
                    @if (t.status !== 'ACTIVE') {
                      <button mat-stroked-button (click)="changeStatus(t, 'activate')">Activate</button>
                    }
                    @if (t.status !== 'SUSPENDED') {
                      <button mat-stroked-button (click)="changeStatus(t, 'suspend')">Suspend</button>
                    }
                    @if (t.status !== 'BLOCKED') {
                      <button mat-stroked-button color="warn" (click)="changeStatus(t, 'block')">Block</button>
                    }
                    <button mat-button (click)="impersonate(t)">Support Access</button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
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
      .form-card, .panel { padding: 20px; margin-bottom: 16px; }
      .grid-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px; }
      .form-actions { grid-column: 1 / -1; }
      .filters { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; margin-bottom: 12px; }
      .search-field { flex: 1; min-width: 240px; }
      .table-wrap { overflow-x: auto; }
      .data-table { width: 100%; border-collapse: collapse; font-size: 13px; }
      .data-table th, .data-table td { text-align: left; padding: 10px 8px; border-bottom: 1px solid #e2e8f0; vertical-align: middle; }
      .data-table th { color: #64748b; font-size: 12px; font-weight: 600; }
      .sub { font-size: 12px; color: #64748b; }
      .actions { display: flex; flex-wrap: wrap; gap: 6px; }
      .state-row { display: flex; align-items: center; gap: 10px; padding: 16px 0; }
      .empty { color: #64748b; font-size: 13px; }
    `,
  ],
})
export class TenantsPageComponent implements OnInit {
  private readonly api = inject(MasterAdminApiService);
  private readonly fb = inject(FormBuilder);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly showCreate = signal(false);
  readonly tenants = signal<TenantListItem[]>([]);
  readonly error = signal<string | null>(null);
  readonly feedback = signal<string | null>(null);

  readonly filterForm = this.fb.nonNullable.group({
    search: [''],
    status: [''],
  });

  readonly createForm = this.fb.nonNullable.group({
    businessName: ['', [Validators.required, Validators.minLength(2)]],
    ownerName: ['', [Validators.required, Validators.minLength(2)]],
    email: ['', [Validators.required, Validators.email]],
    phone: ['', [Validators.required, Validators.minLength(7)]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    businessCategory: ['Apparel', Validators.required],
    addressLine1: ['', Validators.required],
    city: ['', Validators.required],
    state: ['', Validators.required],
    country: ['India', Validators.required],
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    const { search, status } = this.filterForm.getRawValue();
    this.api.listTenants({ search, status }).subscribe({
      next: (res) => {
        this.tenants.set(res.items);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.error?.error?.message || 'Failed to load tenants.');
        this.loading.set(false);
      },
    });
  }

  createTenant(): void {
    if (this.createForm.invalid) return;
    this.saving.set(true);
    this.error.set(null);
    this.feedback.set(null);
    this.api.createTenant(this.createForm.getRawValue()).subscribe({
      next: () => {
        this.saving.set(false);
        this.showCreate.set(false);
        this.createForm.reset({ businessCategory: 'Apparel', country: 'India' });
        this.feedback.set('Tenant registered successfully.');
        this.load();
      },
      error: (err) => {
        this.saving.set(false);
        this.error.set(err?.error?.error?.message || 'Failed to register tenant.');
      },
    });
  }

  changeStatus(tenant: TenantListItem, action: 'approve' | 'activate' | 'suspend' | 'block'): void {
    let reason: string | undefined;
    if (action === 'suspend' || action === 'block') {
      const entered = window.prompt(`Enter mandatory audit reason to ${action} ${tenant.businessName}:`);
      if (!entered || entered.trim().length < 5) {
        return;
      }
      reason = entered.trim();
    }
    this.api.transitionTenantStatus(tenant.id, action, reason).subscribe({
      next: () => {
        this.feedback.set(`Tenant ${tenant.businessName} updated (${action}).`);
        this.load();
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Status update failed.'),
    });
  }

  impersonate(tenant: TenantListItem): void {
    const reason = window.prompt(`Enter audited support ticket / reason to access ${tenant.businessName} (min 10 chars):`);
    if (!reason || reason.trim().length < 10) return;

    this.api.startImpersonation(tenant.id, reason.trim(), 15).subscribe({
      next: (session) => {
        this.feedback.set(
          `Audited support session ${session.impersonationSessionId} started (expires ${new Date(session.expiresAt).toLocaleTimeString()}).`,
        );
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Unable to start support access.'),
    });
  }

  statusVariant(status: string): 'neutral' | 'ok' | 'warn' | 'error' {
    if (status === 'ACTIVE') return 'ok';
    if (status === 'TRIAL' || status === 'GRACE_PERIOD' || status === 'PENDING') return 'warn';
    return 'error';
  }
}
