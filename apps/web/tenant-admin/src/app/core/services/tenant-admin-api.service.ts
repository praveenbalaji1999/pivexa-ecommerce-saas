import { HttpClient, HttpEvent, HttpParams, HttpRequest } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiSuccessResponse, PaginatedResult } from '@pivexa/api-contracts';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class TenantAdminApiService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  getDashboard(): Observable<any> {
    return this.http.get<ApiSuccessResponse<any>>(`${this.base}/reports/dashboard`).pipe(map((r) => r.data));
  }

  listCategories(): Observable<any[]> {
    return this.http.get<ApiSuccessResponse<any[]>>(`${this.base}/categories`).pipe(map((r) => r.data));
  }

  createCategory(payload: Record<string, unknown>): Observable<any> {
    return this.http.post<ApiSuccessResponse<any>>(`${this.base}/categories`, payload).pipe(map((r) => r.data));
  }

  updateCategory(id: string, payload: Record<string, unknown>): Observable<any> {
    return this.http.patch<ApiSuccessResponse<any>>(`${this.base}/categories/${id}`, payload).pipe(map((r) => r.data));
  }

  deleteCategory(id: string): Observable<any> {
    return this.http.delete<ApiSuccessResponse<any>>(`${this.base}/categories/${id}`).pipe(map((r) => r.data));
  }

  listProducts(search = '', page = 1, limit = 12): Observable<PaginatedResult<any>> {
    let params = new HttpParams().set('page', String(page)).set('limit', String(limit));
    if (search) params = params.set('search', search);
    return this.http
      .get<ApiSuccessResponse<PaginatedResult<any>>>(`${this.base}/products`, { params })
      .pipe(map((r) => r.data));
  }

  createProduct(payload: Record<string, unknown>): Observable<any> {
    return this.http.post<ApiSuccessResponse<any>>(`${this.base}/products`, payload).pipe(map((r) => r.data));
  }

  updateProduct(id: string, payload: Record<string, unknown>): Observable<any> {
    return this.http.patch<ApiSuccessResponse<any>>(`${this.base}/products/${id}`, payload).pipe(map((r) => r.data));
  }

  addProductVariant(productId: string, payload: Record<string, unknown>): Observable<any> {
    return this.http
      .post<ApiSuccessResponse<any>>(`${this.base}/products/${productId}/variants`, payload)
      .pipe(map((r) => r.data));
  }

  uploadFile(payload: { originalName: string; mimeType: string; base64Content: string; purpose?: string }): Observable<any> {
    return this.http.post<ApiSuccessResponse<any>>(`${this.base}/files/upload`, payload).pipe(map((r) => r.data));
  }

  uploadBannerMedia(file: File, purpose = 'store_banner'): Observable<HttpEvent<ApiSuccessResponse<any>>> {
    const formData = new FormData();
    formData.append('file', file, file.name);
    const req = new HttpRequest(
      'POST',
      `${this.base}/files/upload-media?purpose=${encodeURIComponent(purpose)}`,
      formData,
      { reportProgress: true },
    );
    return this.http.request<ApiSuccessResponse<any>>(req);
  }

  attachProductImage(productId: string, payload: { fileAssetId: string; altText?: string; isPrimary?: boolean }): Observable<any> {
    return this.http
      .post<ApiSuccessResponse<any>>(`${this.base}/products/${productId}/images`, payload)
      .pipe(map((r) => r.data));
  }

  archiveProduct(id: string): Observable<any> {
    return this.http.delete<ApiSuccessResponse<any>>(`${this.base}/products/${id}`).pipe(map((r) => r.data));
  }

  listInventory(): Observable<any[]> {
    return this.http.get<ApiSuccessResponse<any[]>>(`${this.base}/inventory`).pipe(map((r) => r.data));
  }

  listInventoryPaginated(
    page = 1,
    limit = 15,
    search = '',
    lowStockOnly = false,
  ): Observable<PaginatedResult<any>> {
    let params = new HttpParams().set('page', String(page)).set('limit', String(limit));
    if (search) params = params.set('search', search);
    if (lowStockOnly) params = params.set('lowStockOnly', 'true');
    return this.http
      .get<ApiSuccessResponse<PaginatedResult<any>>>(`${this.base}/inventory/paginated`, { params })
      .pipe(map((r) => r.data));
  }

  adjustStock(payload: Record<string, unknown>): Observable<any> {
    return this.http.post<ApiSuccessResponse<any>>(`${this.base}/inventory/adjust`, payload).pipe(map((r) => r.data));
  }

  listOrders(
    optsOrStatus:
      | string
      | {
          orderStatus?: string;
          channel?: 'ONLINE' | 'OFFLINE';
          search?: string;
          page?: number;
          limit?: number;
        } = '',
  ): Observable<PaginatedResult<any>> {
    const opts = typeof optsOrStatus === 'string' ? { orderStatus: optsOrStatus } : optsOrStatus;
    let params = new HttpParams()
      .set('page', String(opts.page ?? 1))
      .set('limit', String(opts.limit ?? 15));
    if (opts.orderStatus) params = params.set('orderStatus', opts.orderStatus);
    if (opts.channel) params = params.set('channel', opts.channel);
    if (opts.search) params = params.set('search', opts.search);
    return this.http
      .get<ApiSuccessResponse<PaginatedResult<any>>>(`${this.base}/orders`, { params })
      .pipe(map((r) => r.data));
  }

  updateOrderStatus(orderId: string, status: string, note?: string): Observable<any> {
    return this.http
      .patch<ApiSuccessResponse<any>>(`${this.base}/orders/${orderId}/status`, { status, note })
      .pipe(map((r) => r.data));
  }

  shipOrder(orderId: string, carrier: string, trackingNumber: string): Observable<any> {
    return this.http
      .patch<ApiSuccessResponse<any>>(`${this.base}/fulfilment/${orderId}/ship`, { carrier, trackingNumber })
      .pipe(map((r) => r.data));
  }

  createRefund(orderId: string, amount: number, reason: string): Observable<any> {
    return this.http
      .post<ApiSuccessResponse<any>>(`${this.base}/refunds`, { orderId, amount, reason })
      .pipe(map((r) => r.data));
  }

  createPosSale(payload: {
    items: Array<{ productId: string; variantId?: string; quantity: number; unitPriceOverride?: number }>;
    customerName?: string;
    customerPhone?: string;
    customerEmail?: string;
    paymentMethod: 'CASH' | 'UPI' | 'CARD';
    paymentReference?: string;
    discountAmount?: number;
    notes?: string;
    idempotencyKey?: string;
  }): Observable<any> {
    return this.http
      .post<ApiSuccessResponse<any>>(`${this.base}/orders/pos-sale`, payload)
      .pipe(map((r) => r.data));
  }

  getOrderDetail(orderId: string): Observable<any> {
    return this.http
      .get<ApiSuccessResponse<any>>(`${this.base}/orders/${orderId}`)
      .pipe(map((r) => r.data));
  }

  listCustomers(search = '', page = 1, limit = 15): Observable<PaginatedResult<any>> {
    let params = new HttpParams().set('page', String(page)).set('limit', String(limit));
    if (search) params = params.set('search', search);
    return this.http
      .get<ApiSuccessResponse<PaginatedResult<any>>>(`${this.base}/customers`, { params })
      .pipe(map((r) => r.data));
  }

  updateCustomerStatus(id: string, status: 'ACTIVE' | 'BLOCKED'): Observable<any> {
    return this.http
      .patch<ApiSuccessResponse<any>>(`${this.base}/customers/${id}/status`, { status })
      .pipe(map((r) => r.data));
  }

  listCoupons(): Observable<any[]> {
    return this.http.get<ApiSuccessResponse<any[]>>(`${this.base}/coupons`).pipe(map((r) => r.data));
  }

  createCoupon(payload: Record<string, unknown>): Observable<any> {
    return this.http.post<ApiSuccessResponse<any>>(`${this.base}/coupons`, payload).pipe(map((r) => r.data));
  }

  toggleCoupon(id: string, isActive: boolean): Observable<any> {
    return this.http
      .patch<ApiSuccessResponse<any>>(`${this.base}/coupons/${id}/toggle`, { isActive })
      .pipe(map((r) => r.data));
  }

  deleteCoupon(id: string): Observable<any> {
    return this.http.delete<ApiSuccessResponse<any>>(`${this.base}/coupons/${id}`).pipe(map((r) => r.data));
  }

  listStaff(): Observable<any[]> {
    return this.http.get<ApiSuccessResponse<any[]>>(`${this.base}/tenant-memberships`).pipe(map((r) => r.data));
  }

  listRoles(): Observable<any[]> {
    return this.http.get<ApiSuccessResponse<any[]>>(`${this.base}/roles`).pipe(map((r) => r.data));
  }

  inviteStaff(payload: Record<string, unknown>): Observable<any> {
    return this.http.post<ApiSuccessResponse<any>>(`${this.base}/tenant-memberships`, payload).pipe(map((r) => r.data));
  }

  updateStaff(id: string, payload: { status?: string; roleIds?: string[] }): Observable<any> {
    return this.http
      .patch<ApiSuccessResponse<any>>(`${this.base}/tenant-memberships/${id}`, payload)
      .pipe(map((r) => r.data));
  }

  removeStaff(id: string): Observable<any> {
    return this.http.delete<ApiSuccessResponse<any>>(`${this.base}/tenant-memberships/${id}`).pipe(map((r) => r.data));
  }

  getStoreSettings(): Observable<any> {
    return this.http.get<ApiSuccessResponse<any>>(`${this.base}/store-settings`).pipe(map((r) => r.data));
  }

  updateStoreSettings(payload: Record<string, unknown>): Observable<any> {
    return this.http.patch<ApiSuccessResponse<any>>(`${this.base}/store-settings`, payload).pipe(map((r) => r.data));
  }

  listPaymentProviders(): Observable<any[]> {
    return this.http.get<ApiSuccessResponse<any[]>>(`${this.base}/payment-providers`).pipe(map((r) => r.data));
  }

  upsertPaymentProvider(provider: string, payload: Record<string, unknown>): Observable<any> {
    return this.http
      .put<ApiSuccessResponse<any>>(`${this.base}/payment-providers/${provider}`, payload)
      .pipe(map((r) => r.data));
  }

  getCurrentSubscription(): Observable<any> {
    return this.http.get<ApiSuccessResponse<any>>(`${this.base}/subscriptions/current`).pipe(map((r) => r.data));
  }

  getSalesReport(
    from?: string,
    to?: string,
    format?: string,
    channel?: 'ONLINE' | 'STORE',
  ): Observable<any> {
    let params = new HttpParams();
    if (from) params = params.set('from', from);
    if (to) params = params.set('to', to);
    if (channel) params = params.set('channel', channel);
    if (format) params = params.set('format', format);
    return this.http
      .get<ApiSuccessResponse<any>>(`${this.base}/reports/sales`, { params })
      .pipe(map((r) => r.data));
  }

  listQrCodes(): Observable<any[]> {
    return this.http.get<ApiSuccessResponse<any[]>>(`${this.base}/qr`).pipe(map((r) => r.data));
  }

  generateQr(productId: string, labelFormat = 'MEDIUM_50X25', variantId?: string | null): Observable<any> {
    return this.http
      .post<ApiSuccessResponse<any>>(`${this.base}/qr/generate`, {
        productId,
        labelFormat,
        ...(variantId ? { variantId } : {}),
      })
      .pipe(map((r) => r.data));
  }

  getQrLabel(qrId: string, format = 'MEDIUM_50X25', copies?: number): Observable<any> {
    let params = new HttpParams().set('format', format);
    if (copies && copies > 0) {
      params = params.set('copies', String(copies));
    }
    return this.http
      .get<ApiSuccessResponse<any>>(`${this.base}/qr/${qrId}/label`, { params })
      .pipe(map((r) => r.data));
  }

  getBatchQrLabels(items: Array<{ qrId: string; copies?: number }>, format = 'A4_SHEET'): Observable<any> {
    return this.http
      .post<ApiSuccessResponse<any>>(`${this.base}/qr/labels/batch`, { items, format })
      .pipe(map((r) => r.data));
  }

  deleteQrCode(qrId: string): Observable<any> {
    return this.http.delete<ApiSuccessResponse<any>>(`${this.base}/qr/${qrId}`).pipe(map((r) => r.data));
  }

  getAiUsage(): Observable<any> {
    return this.http.get<ApiSuccessResponse<any>>(`${this.base}/ai-visualisation/usage`).pipe(map((r) => r.data));
  }

  listAiJobs(): Observable<any[]> {
    return this.http.get<ApiSuccessResponse<any[]>>(`${this.base}/ai-visualisation/jobs`).pipe(map((r) => r.data));
  }

  createAiJob(payload: {
    garmentAssetId: string;
    referenceAssetId?: string;
    productId?: string;
    prompt: string;
    consentAccepted: boolean;
  }): Observable<any> {
    return this.http
      .post<ApiSuccessResponse<any>>(`${this.base}/ai-visualisation/jobs`, payload)
      .pipe(map((r) => r.data));
  }

  attachAiOutputToProduct(jobId: string, productId: string, isPrimary = true): Observable<any> {
    return this.http
      .post<ApiSuccessResponse<any>>(`${this.base}/ai-visualisation/jobs/${jobId}/attach-to-product`, {
        productId,
        isPrimary,
      })
      .pipe(map((r) => r.data));
  }

  generateInstagramCopy(payload: Record<string, unknown>): Observable<any> {
    return this.http
      .post<ApiSuccessResponse<any>>(`${this.base}/instagram-campaigns/generate-copy`, payload)
      .pipe(map((r) => r.data));
  }

  listInstagramCampaigns(): Observable<any[]> {
    return this.http.get<ApiSuccessResponse<any[]>>(`${this.base}/instagram-campaigns`).pipe(map((r) => r.data));
  }

  createInstagramCampaign(payload: Record<string, unknown>): Observable<any> {
    return this.http
      .post<ApiSuccessResponse<any>>(`${this.base}/instagram-campaigns`, payload)
      .pipe(map((r) => r.data));
  }

  // --- Custom Domains ---
  listDomains(): Observable<any[]> {
    return this.http.get<ApiSuccessResponse<any[]>>(`${this.base}/tenant-domains`).pipe(map((r) => r.data));
  }

  addCustomDomain(domain: string): Observable<any> {
    return this.http.post<ApiSuccessResponse<any>>(`${this.base}/tenant-domains`, { domain }).pipe(map((r) => r.data));
  }

  verifyDomain(id: string): Observable<any> {
    return this.http.post<ApiSuccessResponse<any>>(`${this.base}/tenant-domains/${id}/verify`, {}).pipe(map((r) => r.data));
  }

  setPrimaryDomain(id: string): Observable<any> {
    return this.http.post<ApiSuccessResponse<any>>(`${this.base}/tenant-domains/${id}/primary`, {}).pipe(map((r) => r.data));
  }

  removeDomain(id: string): Observable<any> {
    return this.http.delete<ApiSuccessResponse<any>>(`${this.base}/tenant-domains/${id}`).pipe(map((r) => r.data));
  }

  // --- Reviews Moderation ---
  listReviews(): Observable<any[]> {
    return this.http.get<ApiSuccessResponse<any[]>>(`${this.base}/reviews`).pipe(map((r) => r.data));
  }

  moderateReview(id: string, status: 'APPROVED' | 'REJECTED'): Observable<any> {
    return this.http
      .patch<ApiSuccessResponse<any>>(`${this.base}/reviews/${id}/moderate`, { status })
      .pipe(map((r) => r.data));
  }

  // --- Self-Service Subscription & Invoices ---
  listPublicPlans(): Observable<any[]> {
    return this.http.get<ApiSuccessResponse<any[]>>(`${this.base}/plans/public`).pipe(map((r) => r.data));
  }

  changeSubscriptionPlan(planId: string, billingCycle: 'MONTHLY' | 'ANNUAL'): Observable<any> {
    return this.http
      .post<ApiSuccessResponse<any>>(`${this.base}/subscriptions/change-plan`, { planId, billingCycle })
      .pipe(map((r) => r.data));
  }

  cancelSubscription(cancelAtPeriodEnd = true): Observable<any> {
    return this.http
      .post<ApiSuccessResponse<any>>(`${this.base}/subscriptions/cancel`, { cancelAtPeriodEnd })
      .pipe(map((r) => r.data));
  }

  listMySubscriptionInvoices(page = 1, limit = 10): Observable<PaginatedResult<any>> {
    const params = new HttpParams().set('page', String(page)).set('limit', String(limit));
    return this.http
      .get<ApiSuccessResponse<PaginatedResult<any>>>(`${this.base}/platform-billing/invoices/tenant`, { params })
      .pipe(map((r) => r.data));
  }

  // --- Notifications ---
  listNotifications(): Observable<any[]> {
    return this.http.get<ApiSuccessResponse<any[]>>(`${this.base}/notifications`).pipe(map((r) => r.data));
  }

  getUnreadNotificationsCount(): Observable<{ unreadCount: number }> {
    return this.http
      .get<ApiSuccessResponse<{ unreadCount: number }>>(`${this.base}/notifications/unread-count`)
      .pipe(map((r) => r.data));
  }

  markNotificationRead(id: string): Observable<any> {
    return this.http.patch<ApiSuccessResponse<any>>(`${this.base}/notifications/${id}/read`, {}).pipe(map((r) => r.data));
  }

  markAllNotificationsRead(): Observable<any> {
    return this.http.post<ApiSuccessResponse<any>>(`${this.base}/notifications/read-all`, {}).pipe(map((r) => r.data));
  }

  // --- QR Lookup for POS Scanner ---
  resolveQrToken(token: string): Observable<any> {
    return this.http
      .get<ApiSuccessResponse<any>>(`${this.base}/qr/scan/${encodeURIComponent(token)}`)
      .pipe(map((r) => r.data));
  }

  // --- Password Recovery ---
  forgotPassword(email: string): Observable<any> {
    return this.http.post<ApiSuccessResponse<any>>(`${this.base}/auth/forgot-password`, { email }).pipe(map((r) => r.data));
  }

  resetPassword(token: string, newPassword: string): Observable<any> {
    return this.http
      .post<ApiSuccessResponse<any>>(`${this.base}/auth/reset-password`, { token, newPassword })
      .pipe(map((r) => r.data));
  }
}
