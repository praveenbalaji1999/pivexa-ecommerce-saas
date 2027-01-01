import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, map, tap } from 'rxjs';
import { ApiSuccessResponse, AuthTokensDto } from '@pivexa/api-contracts';
import { environment } from '../../../environments/environment';

export interface CustomerSessionUser {
  id: string;
  tenantId: string;
  email: string;
  fullName: string;
  phone?: string | null;
}

const TOKEN_KEY = 'pvx_sf_access_token';
const USER_KEY = 'pvx_sf_customer';

@Injectable({ providedIn: 'root' })
export class CustomerAuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly _token = signal<string | null>(this.read(TOKEN_KEY));
  private readonly _customer = signal<CustomerSessionUser | null>(this.readCustomer());

  readonly token = this._token.asReadonly();
  readonly customer = this._customer.asReadonly();
  readonly isAuthenticated = computed(() => Boolean(this._token()));

  login(email: string, password: string): Observable<CustomerSessionUser> {
    return this.http
      .post<ApiSuccessResponse<{ customer: CustomerSessionUser; tokens: AuthTokensDto }>>(
        `${environment.apiBaseUrl}/customers/auth/login`,
        { email, password },
      )
      .pipe(
        map((r) => r.data),
        tap((d) => this.persist(d.tokens.accessToken, d.customer)),
        map((d) => d.customer),
      );
  }

  register(payload: { fullName: string; email: string; phone?: string; password: string }): Observable<CustomerSessionUser> {
    return this.http
      .post<ApiSuccessResponse<{ customer: CustomerSessionUser; tokens: AuthTokensDto }>>(
        `${environment.apiBaseUrl}/customers/auth/register`,
        payload,
      )
      .pipe(
        map((r) => r.data),
        tap((d) => this.persist(d.tokens.accessToken, d.customer)),
        map((d) => d.customer),
      );
  }

  logout(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    this._token.set(null);
    this._customer.set(null);
    void this.router.navigate(['/']);
  }

  private persist(token: string, customer: CustomerSessionUser): void {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(customer));
    this._token.set(token);
    this._customer.set(customer);
  }

  private read(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  private readCustomer(): CustomerSessionUser | null {
    const raw = this.read(USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as CustomerSessionUser;
    } catch {
      return null;
    }
  }
}
