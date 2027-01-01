import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TenantAdminApiService } from '../../core/services/tenant-admin-api.service';
import { PivexaModalService } from '../../shared/components/pivexa-modal.service';
import { StatusPillComponent } from '../../shared/components/status-pill.component';

@Component({
  selector: 'pvx-ta-staff',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatCardModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    StatusPillComponent,
  ],
  template: `
    <div class="head">
      <h1>Staff &amp; Role Management</h1>
      <p>Invite store managers, cashiers, inventory managers, and support staff — edit roles or remove access anytime.</p>
    </div>
    @if (feedback()) { <div class="banner ok">{{ feedback() }}</div> }
    @if (error()) { <div class="banner err">{{ error() }}</div> }

    <mat-card class="panel">
      <h2>Invite Staff Member</h2>
      <form [formGroup]="form" (ngSubmit)="invite()" class="grid-form">
        <mat-form-field appearance="outline"><mat-label>Full Name</mat-label><input matInput formControlName="fullName" /></mat-form-field>
        <mat-form-field appearance="outline"><mat-label>Email</mat-label><input matInput type="email" formControlName="email" /></mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Role</mat-label>
          <mat-select formControlName="roleId">
            @for (r of roles(); track r.id) { <mat-option [value]="r.id">{{ r.name }}</mat-option> }
          </mat-select>
        </mat-form-field>
        <div class="full"><button mat-flat-button color="primary" type="submit" [disabled]="form.invalid">Add Staff Member</button></div>
      </form>
    </mat-card>

    @if (editingMember(); as em) {
      <mat-card class="panel edit-card">
        <div class="edit-head">
          <h2>Edit Staff — {{ em.user?.fullName }} ({{ em.user?.email }})</h2>
          <button mat-stroked-button type="button" (click)="editingMember.set(null)">Close</button>
        </div>
        <form [formGroup]="editForm" (ngSubmit)="saveStaffEdit()" class="grid-form">
          <mat-form-field appearance="outline">
            <mat-label>Assigned Role</mat-label>
            <mat-select formControlName="roleId">
              @for (r of roles(); track r.id) { <mat-option [value]="r.id">{{ r.name }}</mat-option> }
            </mat-select>
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Status</mat-label>
            <mat-select formControlName="status">
              <mat-option value="ACTIVE">ACTIVE</mat-option>
              <mat-option value="SUSPENDED">SUSPENDED</mat-option>
            </mat-select>
          </mat-form-field>
          <div class="full">
            <button mat-flat-button color="primary" type="submit" [disabled]="editForm.invalid">Save Staff Changes</button>
          </div>
        </form>
      </mat-card>
    }

    <mat-card class="panel">
      <h2>Store Team ({{ staff().length }})</h2>
      <table class="tbl">
        <thead>
          <tr><th>Name</th><th>Email</th><th>Roles</th><th>Status</th><th>Actions</th></tr>
        </thead>
        <tbody>
          @for (s of staff(); track s.id) {
            <tr>
              <td>
                <strong>{{ s.user?.fullName }}</strong>
                @if (s.isOwner) { <span class="owner-tag">Owner</span> }
              </td>
              <td>{{ s.user?.email }}</td>
              <td>{{ roleNames(s) }}</td>
              <td>
                <pvx-ta-status-pill
                  [label]="s.status"
                  [variant]="s.status === 'ACTIVE' ? 'ok' : 'error'"
                />
              </td>
              <td>
                @if (s.isOwner) {
                  <span class="sub">Primary Owner</span>
                } @else {
                  <div class="row-actions">
                    <button type="button" class="act-btn" (click)="openEdit(s)">Edit Role / Status</button>
                    <button type="button" class="act-btn danger" (click)="removeStaff(s)">Remove</button>
                  </div>
                }
              </td>
            </tr>
          }
        </tbody>
      </table>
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
      .edit-card { border: 2px solid #0f172a !important; }
      .edit-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
      .grid-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px; }
      .full { grid-column: 1 / -1; }
      .tbl { width: 100%; border-collapse: collapse; font-size: 13px; }
      .tbl th, .tbl td { text-align: left; padding: 9px 8px; border-bottom: 1px solid #e2e8f0; }
      .owner-tag { margin-left: 6px; font-size: 10.5px; font-weight: 800; background: #eef2ff; color: #3730a3; padding: 2px 7px; border-radius: 999px; }
      .sub { font-size: 12px; color: #64748b; }
      .row-actions { display: flex; gap: 6px; flex-wrap: wrap; }
      .act-btn { border: 1px solid #cbd5e1; background: #fff; color: #0f172a; border-radius: 8px; padding: 5px 10px; font-size: 12px; font-weight: 700; cursor: pointer; font-family: inherit; }
      .act-btn.danger { color: #b91c1c; border-color: #fecaca; }
    `,
  ],
})
export class StaffPageComponent implements OnInit {
  private readonly api = inject(TenantAdminApiService);
  private readonly fb = inject(FormBuilder);
  private readonly modal = inject(PivexaModalService);

  readonly staff = signal<any[]>([]);
  readonly roles = signal<any[]>([]);
  readonly editingMember = signal<any | null>(null);
  readonly feedback = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    fullName: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    roleId: ['', Validators.required],
  });

  readonly editForm = this.fb.nonNullable.group({
    roleId: ['', Validators.required],
    status: ['ACTIVE', Validators.required],
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.api.listStaff().subscribe({ next: (s) => this.staff.set(s), error: () => {} });
    this.api.listRoles().subscribe({ next: (r) => this.roles.set(r), error: () => {} });
  }

  invite(): void {
    if (this.form.invalid) return;
    this.error.set(null);
    const { fullName, email, roleId } = this.form.getRawValue();
    this.api.inviteStaff({ fullName, email, roleIds: [roleId] }).subscribe({
      next: () => {
        this.form.reset();
        this.feedback.set('Staff member added.');
        this.load();
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Unable to add staff member.'),
    });
  }

  openEdit(member: any): void {
    this.error.set(null);
    this.editingMember.set(member);
    const firstRoleId = member.roles?.[0]?.role?.id || member.roles?.[0]?.roleId || this.roles()[0]?.id || '';
    this.editForm.setValue({
      roleId: firstRoleId,
      status: member.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE',
    });
  }

  saveStaffEdit(): void {
    const member = this.editingMember();
    if (!member || this.editForm.invalid) return;
    const { roleId, status } = this.editForm.getRawValue();
    this.api.updateStaff(member.id, { roleIds: [roleId], status }).subscribe({
      next: () => {
        this.editingMember.set(null);
        this.feedback.set(`Updated ${member.user?.fullName || 'staff member'}.`);
        this.load();
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Unable to update staff member.'),
    });
  }

  async removeStaff(member: any): Promise<void> {
    const ok = await this.modal.confirm({
      eyebrow: 'REMOVE STAFF ACCESS',
      title: `Remove ${member.user?.fullName || 'this staff member'}?`,
      subtitle: 'They will immediately lose access to your store admin dashboard and POS counter.',
      tone: 'danger',
      confirmText: 'Remove Staff',
    });
    if (!ok) return;
    this.api.removeStaff(member.id).subscribe({
      next: () => {
        this.feedback.set(`Removed ${member.user?.fullName || 'staff member'} from store team.`);
        this.load();
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Unable to remove staff member.'),
    });
  }

  roleNames(member: any): string {
    return (member.roles || []).map((mr: any) => mr.role?.name).filter(Boolean).join(', ') || '-';
  }
}
