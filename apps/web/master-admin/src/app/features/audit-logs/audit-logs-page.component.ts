import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import {
  AuditLogItem,
  MasterAdminApiService,
} from '../../core/services/master-admin-api.service';

@Component({
  selector: 'pvx-ma-audit-logs',
  standalone: true,
  imports: [DatePipe, FormsModule, MatCardModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatProgressSpinnerModule],
  template: `
    <div class="page-head">
      <div>
        <h1>Platform Audit Logs</h1>
        <p>Immutable security and administrative event trail across PIVEXA.</p>
      </div>
    </div>

    <mat-card class="panel">
      <div class="filters">
        <mat-form-field appearance="outline" class="filter-input">
          <mat-label>Filter by action</mat-label>
          <input matInput [(ngModel)]="actionFilter" (keyup.enter)="load()" placeholder="e.g. TENANT_STATUS, PLAN_CREATED" />
        </mat-form-field>
        <button mat-stroked-button (click)="load()">Filter</button>
      </div>

      @if (loading()) {
        <div class="state-row"><mat-spinner diameter="24" /><span>Loading audit trail...</span></div>
      } @else if (error()) {
        <p class="error">{{ error() }}</p>
      } @else if (logs().length === 0) {
        <p class="empty">No audit records found.</p>
      } @else {
        <table class="data-table">
          <thead>
            <tr>
              <th>Timestamp</th>
              <th>Action</th>
              <th>Actor Type</th>
              <th>Resource</th>
              <th>IP Address</th>
            </tr>
          </thead>
          <tbody>
            @for (item of logs(); track item.id) {
              <tr>
                <td>{{ item.createdAt | date: 'short' }}</td>
                <td><code>{{ item.action }}</code></td>
                <td>{{ item.actorType }}</td>
                <td>{{ item.resourceType }}</td>
                <td>{{ item.ipAddress || '-' }}</td>
              </tr>
            }
          </tbody>
        </table>
      }
    </mat-card>
  `,
  styles: [
    `
      .page-head { margin-bottom: 16px; }
      .page-head h1 { margin: 0 0 4px; font-size: 24px; }
      .page-head p { margin: 0; color: #475569; font-size: 14px; }
      .panel { padding: 20px; }
      .filters { display: flex; gap: 12px; align-items: center; margin-bottom: 12px; }
      .filter-input { flex: 1; max-width: 360px; }
      .data-table { width: 100%; border-collapse: collapse; font-size: 13px; }
      .data-table th, .data-table td { text-align: left; padding: 10px 8px; border-bottom: 1px solid #e2e8f0; }
      .data-table th { color: #64748b; font-size: 12px; font-weight: 600; }
      .state-row { display: flex; align-items: center; gap: 10px; padding: 12px 0; }
      .error { color: #991b1b; font-size: 13px; }
      .empty { color: #64748b; font-size: 13px; }
    `,
  ],
})
export class AuditLogsPageComponent implements OnInit {
  private readonly api = inject(MasterAdminApiService);

  actionFilter = '';
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly logs = signal<AuditLogItem[]>([]);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.listAuditLogs({ action: this.actionFilter || undefined }).subscribe({
      next: (res) => {
        this.logs.set(res.items);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.error?.error?.message || 'Failed to load audit logs.');
        this.loading.set(false);
      },
    });
  }
}
