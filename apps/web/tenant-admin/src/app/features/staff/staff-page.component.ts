import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TenantAdminApiService } from '../../core/services/tenant-admin-api.service';

@Component({
  selector: 'pvx-ta-staff',
  standalone: true,
  imports: [ReactiveFormsModule, MatCardModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  template: `
    <div class="head"><h1>Staff & Role Management</h1><p>Invite store managers, inventory managers, order managers, and support staff.</p></div>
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

    <mat-card class="panel">
      <h2>Store Team ({{ staff().length }})</h2>
      <table class="tbl">
        <thead><tr><th>Name</th><th>Email</th><th>Roles</th><th>Status</th></tr></thead>
        <tbody>
          @for (s of staff(); track s.id) {
            <tr>
              <td>{{ s.user?.fullName }} @if (s.isOwner) { <small>(Owner)</small> }</td>
              <td>{{ s.user?.email }}</td>
              <td>{{ roleNames(s) }}</td>
              <td>{{ s.status }}</td>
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
      .grid-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px; }
      .full { grid-column: 1 / -1; }
      .tbl { width: 100%; border-collapse: collapse; font-size: 13px; }
      .tbl th, .tbl td { text-align: left; padding: 9px 8px; border-bottom: 1px solid #e2e8f0; }
    `,
  ],
})
export class StaffPageComponent implements OnInit {
  private readonly api = inject(TenantAdminApiService);
  private readonly fb = inject(FormBuilder);

  readonly staff = signal<any[]>([]);
  readonly roles = signal<any[]>([]);
  readonly feedback = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    fullName: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    roleId: ['', Validators.required],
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

  roleNames(member: any): string {
    return (member.roles || []).map((mr: any) => mr.role?.name).filter(Boolean).join(', ') || '-';
  }
}
