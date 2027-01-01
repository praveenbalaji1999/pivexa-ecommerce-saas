import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, map, tap } from 'rxjs';
import { ApiSuccessResponse, AuthTokensDto } from '@pivexa/api-contracts';
import { environment } from '../../../environments/environment';

export interface TenantUserSession {
  id: string;
  email: string;
  fullName: string;
  activeTenantId?: string;
  memberships?: Array<{ tenantId: string; slug: string; businessName: string; status: string }>;
}

const ACCESS_KEY = 'pvx_ta_access_token';
const REFRESH_KEY = 'pvx_ta_refresh_token';
const USER_KEY = 'pvx_ta_user';

@Injectable({ providedIn: 'root' })
export class TenantAuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly _token = signal<string | null>(this.read(ACCESS_KEY));
  private readonly _user = signal<TenantUserSession | null>(this.readUser());

  readonly token = this._token.asReadonly();
  readonly user = this._user.asReadonly();
  readonly isAuthenticated = computed(() => Boolean(this._token()));

  login(email: string, password: string): Observable<TenantUserSession> {
    return this.http
      .post<ApiSuccessResponse<{ tokens: AuthTokensDto; user: TenantUserSession }>>(
        `${environment.apiBaseUrl}/auth/login`,
        { email, password },
      )
      .pipe(
        map((r) => r.data),
        tap((data) => this.persist(data.tokens, data.user)),
        map((data) => data.user),
      );
  }

  registerTenant(payload: Record<string, unknown>): Observable<unknown> {
    return this.http
      .post<
        ApiSuccessResponse<{
          tokens: AuthTokensDto;
          owner: { id: string; email: string; fullName: string };
          tenant: { id: string; slug: string; businessName: string; status: string };
        }>
      >(`${environment.apiBaseUrl}/tenants/register`, payload)
      .pipe(
        map((r) => r.data),
        tap((data) => {
          this.persist(data.tokens, {
            ...data.owner,
            activeTenantId: data.tenant.id,
            memberships: [
              {
                tenantId: data.tenant.id,
                slug: data.tenant.slug,
                businessName: data.tenant.businessName,
                status: data.tenant.status,
              },
            ],
          });
        }),
      );
  }

  forgotPassword(email: string): Observable<{ message: string; devResetToken?: string }> {
    return this.http
      .post<ApiSuccessResponse<{ message: string; devResetToken?: string }>>(
        `${environment.apiBaseUrl}/auth/forgot-password`,
        { email },
      )
      .pipe(map((r) => r.data));
  }

  resetPassword(token: string, newPassword: string): Observable<{ reset: true }> {
    return this.http
      .post<ApiSuccessResponse<{ reset: true }>>(`${environment.apiBaseUrl}/auth/reset-password`, {
        token,
        newPassword,
      })
      .pipe(map((r) => r.data));
  }

  logout(): void {
    if (this._token()) {
      this.http.post(`${environment.apiBaseUrl}/auth/logout`, {}).subscribe({ error: () => {} });
    }
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
    localStorage.removeItem(USER_KEY);
    this._token.set(null);
    this._user.set(null);
    void this.router.navigate(['/login']);
  }

  private persist(tokens: AuthTokensDto, user: TenantUserSession): void {
    localStorage.setItem(ACCESS_KEY, tokens.accessToken);
    localStorage.setItem(REFRESH_KEY, tokens.refreshToken);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    this._token.set(tokens.accessToken);
    this._user.set(user);
  }

  private read(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  private readUser(): TenantUserSession | null {
    const raw = this.read(USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as TenantUserSession;
    } catch {
      return null;
    }
  }
}
