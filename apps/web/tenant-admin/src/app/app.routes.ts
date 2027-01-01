import { Routes } from '@angular/router';
import { tenantAuthGuard } from './core/guards/tenant-auth.guard';
import { TenantShellComponent } from './layouts/tenant-shell.component';
import { TenantLoginPageComponent } from './features/auth/tenant-login-page.component';
import { TenantRegisterPageComponent } from './features/auth/tenant-register-page.component';
import { TenantLegalPageComponent } from './features/legal/tenant-legal-page.component';
import { StoreDashboardPageComponent } from './features/dashboard/store-dashboard-page.component';
import { ProductsPageComponent } from './features/products/products-page.component';
import { InventoryPageComponent } from './features/inventory/inventory-page.component';
import { OrdersPageComponent } from './features/orders/orders-page.component';
import { CustomersPageComponent } from './features/customers/customers-page.component';
import { ReviewsPageComponent } from './features/reviews/reviews-page.component';
import { StaffPageComponent } from './features/staff/staff-page.component';
import { ReportsPageComponent } from './features/reports/reports-page.component';
import { OnlineReportsPageComponent } from './features/reports/online-reports-page.component';
import { StoreReportsPageComponent } from './features/reports/store-reports-page.component';
import { GrowthStudioPageComponent } from './features/growth/growth-studio-page.component';
import { OnlineStorePageComponent } from './features/online-store/online-store-page.component';
import { PosBillingPageComponent } from './features/billing/pos-billing-page.component';
import { SettingsPageComponent } from './features/settings/settings-page.component';

export const routes: Routes = [
  { path: 'login', component: TenantLoginPageComponent },
  { path: 'register', component: TenantRegisterPageComponent },
  { path: 'legal', component: TenantLegalPageComponent },
  { path: 'legal/:section', component: TenantLegalPageComponent },
  {
    path: '',
    component: TenantShellComponent,
    canActivate: [tenantAuthGuard],
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', component: StoreDashboardPageComponent },
      { path: 'online-store', component: OnlineStorePageComponent },
      { path: 'billing', component: PosBillingPageComponent },
      { path: 'products', component: ProductsPageComponent },
      { path: 'inventory', component: InventoryPageComponent },
      { path: 'orders', component: OrdersPageComponent },
      { path: 'customers', component: CustomersPageComponent },
      { path: 'reviews', component: ReviewsPageComponent },
      { path: 'staff', component: StaffPageComponent },
      { path: 'reports', redirectTo: 'reports/online', pathMatch: 'full' },
      { path: 'reports/online', component: OnlineReportsPageComponent },
      { path: 'reports/store', component: StoreReportsPageComponent },
      { path: 'reports/combined', component: ReportsPageComponent },
      { path: 'growth', component: GrowthStudioPageComponent },
      { path: 'settings', component: SettingsPageComponent },
    ],
  },
  { path: '**', redirectTo: 'dashboard' },
];
