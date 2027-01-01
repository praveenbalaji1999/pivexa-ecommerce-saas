import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { TenantAuthService } from '../services/tenant-auth.service';

export const tenantAuthGuard: CanActivateFn = () => {
  const auth = inject(TenantAuthService);
  const router = inject(Router);
  return auth.isAuthenticated() ? true : router.createUrlTree(['/login']);
};
