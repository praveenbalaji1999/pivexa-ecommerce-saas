import { CurrencyPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { PlanDto } from '@pivexa/api-contracts';
import { MasterAdminApiService } from '../../core/services/master-admin-api.service';
import { PivexaModalService } from '../../shared/components/pivexa-modal.service';
import { StatusPillComponent } from '../../shared/components/status-pill.component';

@Component({
  selector: 'pvx-ma-plans',
  standalone: true,
  imports: [
    CurrencyPipe,
    ReactiveFormsModule,
    MatCardModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatCheckboxModule,
    MatProgressSpinnerModule,
    StatusPillComponent,
  ],
  template: `
    <div class="page-head">
      <div>
        <h1>Subscription Plan Management</h1>
        <p>Create unlimited configurable plans with custom limits, pricing, and feature entitlements.</p>
      </div>
      <button mat-flat-button color="primary" (click)="toggleCreateBuilder()">
        {{ showForm() ? 'Close Builder' : 'Create Plan' }}
      </button>
    </div>

    @if (feedback()) { <div class="banner success">{{ feedback() }}</div> }
    @if (error()) { <div class="banner error">{{ error() }}</div> }

    @if (showForm()) {
      <mat-card class="form-card">
        <h2>{{ editingPlanId() ? 'Edit Subscription Plan' : 'New Subscription Plan' }}</h2>
        <form [formGroup]="form" (ngSubmit)="savePlan()" class="grid-form">
          <mat-form-field appearance="outline"><mat-label>Code (slug)</mat-label><input matInput formControlName="code" placeholder="growth" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Plan Name</mat-label><input matInput formControlName="name" placeholder="Growth" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Monthly Price</mat-label><input matInput type="number" formControlName="monthlyPrice" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Annual Price</mat-label><input matInput type="number" formControlName="annualPrice" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Trial Days</mat-label><input matInput type="number" formControlName="trialDays" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Max Products</mat-label><input matInput type="number" formControlName="maxProducts" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Max Staff</mat-label><input matInput type="number" formControlName="maxStaff" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Max Orders / Month</mat-label><input matInput type="number" formControlName="maxOrdersPerMonth" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Max Storage (MB)</mat-label><input matInput type="number" formControlName="maxStorageMb" /></mat-form-field>
          <mat-form-field appearance="outline" class="full"><mat-label>Description</mat-label><input matInput formControlName="description" /></mat-form-field>

          <div class="checks full">
            <mat-checkbox formControlName="featCustomDomain">Custom Domain</mat-checkbox>
            <mat-checkbox formControlName="featQr">QR Codes</mat-checkbox>
            <mat-checkbox formControlName="featAi">AI Clothing Visualisation</mat-checkbox>
            <mat-checkbox formControlName="featInstagram">Instagram Campaigns</mat-checkbox>
          </div>

          <div class="full">
            <button mat-flat-button color="primary" type="submit" [disabled]="saving() || form.invalid">
              {{ saving() ? 'Saving...' : 'Save Plan' }}
            </button>
          </div>
        </form>
      </mat-card>
    }

    <mat-card class="panel">
      @if (loading()) {
        <div class="state-row"><mat-spinner diameter="24" /><span>Loading plans...</span></div>
      } @else if (plans().length === 0) {
        <p class="empty">No plans configured yet. Click "Create Plan" to add your first tier.</p>
      } @else {
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Plan</th>
                <th>Monthly / Annual</th>
                <th>Limits (Prod / Staff / Orders / MB)</th>
                <th>Subscribers</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              @for (p of plans(); track p.id) {
                <tr>
                  <td>
                    <strong>{{ p.name }}</strong>
                    <div class="sub"><code>{{ p.code }}</code> · {{ p.trialDays }}d trial</div>
                  </td>
                  <td>
                    <div>{{ p.monthlyPrice | currency: p.currency : 'symbol' : '1.0-0' }}/mo</div>
                    <div class="sub">{{ p.annualPrice | currency: p.currency : 'symbol' : '1.0-0' }}/yr</div>
                  </td>
                  <td>{{ p.maxProducts }} / {{ p.maxStaff }} / {{ p.maxOrdersPerMonth }} / {{ p.maxStorageMb }} MB</td>
                  <td>{{ p._count?.subscriptions ?? 0 }}</td>
                  <td><pvx-ma-status-pill [label]="p.isActive ? 'ACTIVE' : 'INACTIVE'" [variant]="p.isActive ? 'ok' : 'neutral'" /></td>
                  <td class="actions">
                    <button mat-stroked-button (click)="openEditPlan(p)">Edit</button>
                    <button mat-stroked-button (click)="toggleActive(p)">{{ p.isActive ? 'Deactivate' : 'Activate' }}</button>
                    <button mat-button color="warn" (click)="deletePlan(p)">Delete</button>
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
      .grid-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px; }
      .full { grid-column: 1 / -1; }
      .checks { display: flex; flex-wrap: wrap; gap: 16px; padding: 6px 0; }
      .table-wrap { overflow-x: auto; }
      .data-table { width: 100%; border-collapse: collapse; font-size: 13px; }
      .data-table th, .data-table td { text-align: left; padding: 10px 8px; border-bottom: 1px solid #e2e8f0; }
      .data-table th { color: #64748b; font-size: 12px; font-weight: 600; }
      .sub { font-size: 12px; color: #64748b; }
      .actions { display: flex; gap: 6px; }
      .state-row { display: flex; align-items: center; gap: 10px; padding: 16px 0; }
      .empty { color: #64748b; font-size: 13px; }
    `,
  ],
})
export class PlansPageComponent implements OnInit {
  private readonly api = inject(MasterAdminApiService);
  private readonly fb = inject(FormBuilder);
  private readonly modal = inject(PivexaModalService);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly showForm = signal(false);
  readonly editingPlanId = signal<string | null>(null);
  readonly plans = signal<PlanDto[]>([]);
  readonly error = signal<string | null>(null);
  readonly feedback = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    code: ['', [Validators.required, Validators.minLength(2)]],
    name: ['', [Validators.required, Validators.minLength(2)]],
    description: [''],
    monthlyPrice: [999, [Validators.required, Validators.min(0)]],
    annualPrice: [9990, [Validators.required, Validators.min(0)]],
    trialDays: [14, [Validators.required, Validators.min(0)]],
    maxProducts: [250, [Validators.required, Validators.min(1)]],
    maxStaff: [5, [Validators.required, Validators.min(1)]],
    maxOrdersPerMonth: [1000, [Validators.required, Validators.min(1)]],
    maxStorageMb: [2048, [Validators.required, Validators.min(64)]],
    featCustomDomain: [true],
    featQr: [true],
    featAi: [false],
    featInstagram: [true],
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.api.listPlans().subscribe({
      next: (data) => {
        this.plans.set(data);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.error?.error?.message || 'Failed to load plans.');
        this.loading.set(false);
      },
    });
  }

  toggleCreateBuilder(): void {
    if (this.showForm()) {
      this.showForm.set(false);
      this.editingPlanId.set(null);
      return;
    }
    this.editingPlanId.set(null);
    this.form.controls.code.enable();
    this.form.reset({
      code: '',
      name: '',
      description: '',
      monthlyPrice: 999,
      annualPrice: 9990,
      trialDays: 14,
      maxProducts: 250,
      maxStaff: 5,
      maxOrdersPerMonth: 1000,
      maxStorageMb: 2048,
      featCustomDomain: true,
      featQr: true,
      featAi: false,
      featInstagram: true,
    });
    this.showForm.set(true);
  }

  openEditPlan(plan: PlanDto): void {
    const feat = (key: string) => Boolean(plan.features?.find((f: any) => f.featureKey === key)?.enabled);
    this.editingPlanId.set(plan.id);
    this.form.setValue({
      code: plan.code,
      name: plan.name,
      description: plan.description || '',
      monthlyPrice: Number(plan.monthlyPrice || 0),
      annualPrice: Number(plan.annualPrice || 0),
      trialDays: Number(plan.trialDays || 0),
      maxProducts: Number(plan.maxProducts || 1),
      maxStaff: Number(plan.maxStaff || 1),
      maxOrdersPerMonth: Number(plan.maxOrdersPerMonth || 1),
      maxStorageMb: Number(plan.maxStorageMb || 64),
      featCustomDomain: feat('CUSTOM_DOMAIN'),
      featQr: feat('QR_CODES'),
      featAi: feat('AI_VISUALISATION'),
      featInstagram: feat('INSTAGRAM_CAMPAIGNS'),
    });
    this.form.controls.code.disable();
    this.showForm.set(true);
  }

  savePlan(): void {
    if (this.form.invalid) return;
    this.saving.set(true);
    this.error.set(null);
    const v = this.form.getRawValue();
    const features = [
      { featureKey: 'CUSTOM_DOMAIN', enabled: v.featCustomDomain },
      { featureKey: 'QR_CODES', enabled: v.featQr },
      { featureKey: 'AI_VISUALISATION', enabled: v.featAi, limitValue: v.featAi ? 25 : 0 },
      { featureKey: 'INSTAGRAM_CAMPAIGNS', enabled: v.featInstagram },
    ];
    const editId = this.editingPlanId();
    const req$ = editId
      ? this.api.updatePlan(editId, {
          name: v.name,
          description: v.description,
          monthlyPrice: v.monthlyPrice,
          annualPrice: v.annualPrice,
          trialDays: v.trialDays,
          maxProducts: v.maxProducts,
          maxStaff: v.maxStaff,
          maxOrdersPerMonth: v.maxOrdersPerMonth,
          maxStorageMb: v.maxStorageMb,
          features,
        })
      : this.api.createPlan({
          code: v.code,
          name: v.name,
          description: v.description,
          monthlyPrice: v.monthlyPrice,
          annualPrice: v.annualPrice,
          trialDays: v.trialDays,
          maxProducts: v.maxProducts,
          maxStaff: v.maxStaff,
          maxOrdersPerMonth: v.maxOrdersPerMonth,
          maxStorageMb: v.maxStorageMb,
          features,
        });

    req$.subscribe({
      next: () => {
        this.saving.set(false);
        this.showForm.set(false);
        this.editingPlanId.set(null);
        this.form.controls.code.enable();
        this.feedback.set(`Plan "${v.name}" ${editId ? 'updated' : 'created'}.`);
        this.load();
      },
      error: (err) => {
        this.saving.set(false);
        this.error.set(err?.error?.error?.message || `Failed to ${editId ? 'update' : 'create'} plan.`);
      },
    });
  }

  toggleActive(plan: PlanDto): void {
    this.api.togglePlanActive(plan.id, !plan.isActive).subscribe({
      next: () => {
        this.feedback.set(`Plan "${plan.name}" ${plan.isActive ? 'deactivated' : 'activated'}.`);
        this.load();
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Unable to update plan status.'),
    });
  }

  async deletePlan(plan: PlanDto): Promise<void> {
    const ok = await this.modal.confirm({
      eyebrow: 'SUBSCRIPTION PLANS',
      title: `Delete "${plan.name}"?`,
      subtitle: 'Only subscription plans without active subscribers can be permanently removed.',
      tone: 'danger',
      confirmText: 'Delete Plan',
    });
    if (!ok) return;
    this.api.deletePlan(plan.id).subscribe({
      next: () => {
        this.feedback.set(`Plan "${plan.name}" deleted.`);
        this.load();
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Cannot delete plan.'),
    });
  }
}
