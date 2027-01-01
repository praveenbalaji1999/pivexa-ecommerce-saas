import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { MasterShellComponent } from './layouts/master-shell.component';
import { LoginPageComponent } from './features/auth/login-page.component';
import { OverviewPageComponent } from './features/dashboard/overview-page.component';
import { TenantsPageComponent } from './features/tenants/tenants-page.component';
import { PlansPageComponent } from './features/plans/plans-page.component';
import { BillingPageComponent } from './features/billing/billing-page.component';
import { AuditLogsPageComponent } from './features/audit-logs/audit-logs-page.component';

export const routes: Routes = [
  { path: 'login', component: LoginPageComponent },
  {
    path: '',
    component: MasterShellComponent,
    canActivate: [authGuard],
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', component: OverviewPageComponent },
      { path: 'tenants', component: TenantsPageComponent },
      { path: 'plans', component: PlansPageComponent },
      { path: 'billing', component: BillingPageComponent },
      { path: 'audit-logs', component: AuditLogsPageComponent },
    ],
  },
  { path: '**', redirectTo: 'dashboard' },
];
