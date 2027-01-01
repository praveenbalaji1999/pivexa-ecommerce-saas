import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, map, tap } from 'rxjs';
import { ApiSuccessResponse, AuthTokensDto } from '@pivexa/api-contracts';
import { environment } from '../../../environments/environment';

export interface MasterAdminUser {
  id: string;
  email: string;
  fullName: string;
  isPlatformAdmin: boolean;
}

interface LoginResult {
  tokens: AuthTokensDto;
  user: MasterAdminUser;
}

const ACCESS_KEY = 'pvx_ma_access_token';
const REFRESH_KEY = 'pvx_ma_refresh_token';
const USER_KEY = 'pvx_ma_user';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly _token = signal<string | null>(this.readStorage(ACCESS_KEY));
  private readonly _user = signal<MasterAdminUser | null>(this.readUser());

  readonly token = this._token.asReadonly();
  readonly user = this._user.asReadonly();
  readonly isAuthenticated = computed(() => Boolean(this._token() && this._user()?.isPlatformAdmin));

  login(email: string, password: string): Observable<MasterAdminUser> {
    return this.http
      .post<ApiSuccessResponse<LoginResult>>(`${environment.apiBaseUrl}/auth/login`, {
        email,
        password,
      })
      .pipe(
        map((res) => res.data),
        tap((data) => {
          if (!data.user.isPlatformAdmin) {
            throw new Error('This account does not have PIVEXA Master Admin privileges.');
          }
          localStorage.setItem(ACCESS_KEY, data.tokens.accessToken);
          localStorage.setItem(REFRESH_KEY, data.tokens.refreshToken);
          localStorage.setItem(USER_KEY, JSON.stringify(data.user));
          this._token.set(data.tokens.accessToken);
          this._user.set(data.user);
        }),
        map((data) => data.user),
      );
  }

  forgotPassword(email: string): Observable<{ message: string; devResetToken?: string }> {
    return this.http
      .post<ApiSuccessResponse<{ message: string; devResetToken?: string }>>(
        `${environment.apiBaseUrl}/auth/forgot-password`,
        { email },
      )
      .pipe(map((res) => res.data));
  }

  resetPassword(token: string, newPassword: string): Observable<{ reset: true }> {
    return this.http
      .post<ApiSuccessResponse<{ reset: true }>>(`${environment.apiBaseUrl}/auth/reset-password`, {
        token,
        newPassword,
      })
      .pipe(map((res) => res.data));
  }

  logout(): void {
    const token = this._token();
    if (token) {
      this.http.post(`${environment.apiBaseUrl}/auth/logout`, {}).subscribe({ error: () => {} });
    }
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
    localStorage.removeItem(USER_KEY);
    this._token.set(null);
    this._user.set(null);
    void this.router.navigate(['/login']);
  }

  private readStorage(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  private readUser(): MasterAdminUser | null {
    const raw = this.readStorage(USER_KEY);
    if (!raw) {
      return null;
    }
    try {
      return JSON.parse(raw) as MasterAdminUser;
    } catch {
      return null;
    }
  }
}
