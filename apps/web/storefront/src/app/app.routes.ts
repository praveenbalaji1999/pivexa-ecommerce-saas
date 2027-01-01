import { Routes } from '@angular/router';
import { customerAuthGuard } from './core/guards/customer-auth.guard';
import { StorefrontShellComponent } from './layouts/storefront-shell.component';
import { HomePageComponent } from './features/home/home-page.component';
import { CatalogPageComponent } from './features/catalog/catalog-page.component';
import { ProductDetailPageComponent } from './features/product-detail/product-detail-page.component';
import { QrScanPageComponent } from './features/qr-scan/qr-scan-page.component';
import { CartPageComponent } from './features/cart/cart-page.component';
import { CheckoutPageComponent } from './features/checkout/checkout-page.component';
import { OrdersPageComponent } from './features/orders/orders-page.component';
import { AccountPageComponent } from './features/account/account-page.component';
import { CustomerAuthPageComponent } from './features/auth/customer-auth-page.component';
import { RegisterStorePageComponent } from './features/sell/register-store-page.component';
import { LegalPageComponent } from './features/legal/legal-page.component';

export const routes: Routes = [
  {
    path: '',
    component: StorefrontShellComponent,
    children: [
      { path: '', component: HomePageComponent },
      { path: 'catalog', component: CatalogPageComponent },
      { path: 'product/:slug', component: ProductDetailPageComponent },
      { path: 'qr/:token', component: QrScanPageComponent },
      { path: 'cart', component: CartPageComponent },
      { path: 'checkout', component: CheckoutPageComponent, canActivate: [customerAuthGuard] },
      { path: 'orders', component: OrdersPageComponent, canActivate: [customerAuthGuard] },
      { path: 'account', component: AccountPageComponent, canActivate: [customerAuthGuard] },
      { path: 'auth', component: CustomerAuthPageComponent },
      { path: 'register-store', component: RegisterStorePageComponent },
      { path: 'legal', component: LegalPageComponent },
      { path: 'legal/:section', component: LegalPageComponent },
    ],
  },
  { path: '**', redirectTo: '' },
];
