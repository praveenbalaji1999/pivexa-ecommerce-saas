import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import {
  ApiSuccessResponse,
  BillingCycle,
  PaginatedResult,
  PlanDto,
  PlatformAnalyticsDto,
  TenantStatus,
} from '@pivexa/api-contracts';
import { environment } from '../../../environments/environment';

export interface TenantListItem {
  id: string;
  businessName: string;
  slug: string;
  businessCategory: string;
  email: string;
  phone: string;
  city: string;
  state: string;
  country: string;
  status: TenantStatus;
  createdAt: string;
  domains?: Array<{ domain: string; isPrimary: boolean }>;
  subscriptions?: Array<{ id: string; status: string; plan: { name: string; code: string } }>;
}

export interface SubscriptionListItem {
  id: string;
  status: string;
  billingCycle: BillingCycle;
  currentPeriodEnd: string;
  tenant: { id: string; businessName: string; slug: string; status: string };
  plan: { id: string; name: string; code: string; monthlyPrice: string; annualPrice: string; currency: string };
}

export interface InvoiceListItem {
  id: string;
  invoiceNumber: string;
  totalAmount: string;
  currency: string;
  status: string;
  dueDate: string;
  paidAt: string | null;
  tenant: { businessName: string; slug: string };
  subscription: { plan: { name: string } };
}

export interface AuditLogItem {
  id: string;
  tenantId: string | null;
  actorType: string;
  actorId: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  ipAddress: string | null;
  createdAt: string;
}

@Injectable({ providedIn: 'root' })
export class MasterAdminApiService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  getAnalytics(): Observable<PlatformAnalyticsDto> {
    return this.http
      .get<ApiSuccessResponse<PlatformAnalyticsDto>>(`${this.base}/platform-billing/analytics`)
      .pipe(map((r) => r.data));
  }

  listTenants(params: { page?: number; limit?: number; search?: string; status?: string }): Observable<PaginatedResult<TenantListItem>> {
    let httpParams = new HttpParams()
      .set('page', String(params.page ?? 1))
      .set('limit', String(params.limit ?? 20));
    if (params.search) httpParams = httpParams.set('search', params.search);
    if (params.status) httpParams = httpParams.set('status', params.status);
    return this.http
      .get<ApiSuccessResponse<PaginatedResult<TenantListItem>>>(`${this.base}/tenants`, { params: httpParams })
      .pipe(map((r) => r.data));
  }

  createTenant(payload: Record<string, unknown>): Observable<unknown> {
    return this.http
      .post<ApiSuccessResponse<unknown>>(`${this.base}/tenants`, payload)
      .pipe(map((r) => r.data));
  }

  updateTenant(tenantId: string, payload: Record<string, unknown>): Observable<unknown> {
    return this.http
      .patch<ApiSuccessResponse<unknown>>(`${this.base}/tenants/${tenantId}`, payload)
      .pipe(map((r) => r.data));
  }

  transitionTenantStatus(
    tenantId: string,
    action: 'approve' | 'activate' | 'suspend' | 'block',
    reason?: string,
  ): Observable<unknown> {
    return this.http
      .post<ApiSuccessResponse<unknown>>(`${this.base}/tenants/${tenantId}/${action}`, { reason })
      .pipe(map((r) => r.data));
  }

  startImpersonation(tenantId: string, reason: string, durationMinutes = 15): Observable<{ impersonationSessionId: string; expiresAt: string }> {
    return this.http
      .post<ApiSuccessResponse<{ impersonationSessionId: string; expiresAt: string }>>(
        `${this.base}/tenants/${tenantId}/impersonate`,
        { reason, durationMinutes },
      )
      .pipe(map((r) => r.data));
  }

  listPlans(): Observable<PlanDto[]> {
    return this.http
      .get<ApiSuccessResponse<PlanDto[]>>(`${this.base}/plans`)
      .pipe(map((r) => r.data));
  }

  createPlan(payload: Record<string, unknown>): Observable<PlanDto> {
    return this.http
      .post<ApiSuccessResponse<PlanDto>>(`${this.base}/plans`, payload)
      .pipe(map((r) => r.data));
  }

  updatePlan(planId: string, payload: Record<string, unknown>): Observable<PlanDto> {
    return this.http
      .patch<ApiSuccessResponse<PlanDto>>(`${this.base}/plans/${planId}`, payload)
      .pipe(map((r) => r.data));
  }

  togglePlanActive(planId: string, activate: boolean): Observable<PlanDto> {
    return this.http
      .post<ApiSuccessResponse<PlanDto>>(
        `${this.base}/plans/${planId}/${activate ? 'activate' : 'deactivate'}`,
        {},
      )
      .pipe(map((r) => r.data));
  }

  deletePlan(planId: string): Observable<{ deleted: boolean }> {
    return this.http
      .delete<ApiSuccessResponse<{ deleted: boolean }>>(`${this.base}/plans/${planId}`)
      .pipe(map((r) => r.data));
  }

  listSubscriptions(page = 1, limit = 20): Observable<PaginatedResult<SubscriptionListItem>> {
    return this.http
      .get<ApiSuccessResponse<PaginatedResult<SubscriptionListItem>>>(`${this.base}/subscriptions`, {
        params: { page: String(page), limit: String(limit) },
      })
      .pipe(map((r) => r.data));
  }

  assignSubscription(payload: {
    tenantId: string;
    planId: string;
    billingCycle: BillingCycle;
    trialDays?: number;
    activateImmediately?: boolean;
  }): Observable<unknown> {
    return this.http
      .post<ApiSuccessResponse<unknown>>(`${this.base}/subscriptions/assign`, payload)
      .pipe(map((r) => r.data));
  }

  runLifecycleSweep(): Observable<Record<string, unknown>> {
    return this.http
      .post<ApiSuccessResponse<Record<string, unknown>>>(`${this.base}/subscriptions/lifecycle/sweep`, {})
      .pipe(map((r) => r.data));
  }

  listInvoices(page = 1, limit = 20): Observable<PaginatedResult<InvoiceListItem>> {
    return this.http
      .get<ApiSuccessResponse<PaginatedResult<InvoiceListItem>>>(`${this.base}/platform-billing/invoices`, {
        params: { page: String(page), limit: String(limit) },
      })
      .pipe(map((r) => r.data));
  }

  markInvoicePaid(invoiceId: string, referenceNote?: string): Observable<unknown> {
    return this.http
      .post<ApiSuccessResponse<unknown>>(
        `${this.base}/platform-billing/invoices/${invoiceId}/mark-paid`,
        { referenceNote },
      )
      .pipe(map((r) => r.data));
  }

  listAuditLogs(params: { page?: number; limit?: number; action?: string }): Observable<PaginatedResult<AuditLogItem>> {
    let httpParams = new HttpParams()
      .set('page', String(params.page ?? 1))
      .set('limit', String(params.limit ?? 25));
    if (params.action) httpParams = httpParams.set('action', params.action);
    return this.http
      .get<ApiSuccessResponse<PaginatedResult<AuditLogItem>>>(`${this.base}/audit-logs`, {
        params: httpParams,
      })
      .pipe(map((r) => r.data));
  }
}
