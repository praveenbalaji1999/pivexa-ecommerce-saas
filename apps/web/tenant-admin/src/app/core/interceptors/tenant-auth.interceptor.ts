import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { TenantAuthService } from '../services/tenant-auth.service';

export const tenantAuthInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(TenantAuthService);
  const token = auth.token();
  const authed = token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;

  return next(authed).pipe(
    catchError((err) => {
      if (err?.status === 401 && !req.url.includes('/auth/login') && !req.url.includes('/tenants/register')) {
        auth.logout();
      }
      return throwError(() => err);
    }),
  );
};
