import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { CustomerAuthService } from '../services/customer-auth.service';
import { StoreContextService } from '../services/store-context.service';

export const storefrontInterceptor: HttpInterceptorFn = (req, next) => {
  const storeCtx = inject(StoreContextService);
  const auth = inject(CustomerAuthService);

  const headers: Record<string, string> = {
    'X-Store-Domain': storeCtx.getStoreDomain(),
  };

  const token = auth.token();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  return next(req.clone({ setHeaders: headers }));
};
