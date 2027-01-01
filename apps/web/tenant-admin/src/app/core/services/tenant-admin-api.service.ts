import { HttpClient, HttpParams } from '@angular/common/http';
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

  deleteCategory(id: string): Observable<any> {
    return this.http.delete<ApiSuccessResponse<any>>(`${this.base}/categories/${id}`).pipe(map((r) => r.data));
  }

  listProducts(search = ''): Observable<PaginatedResult<any>> {
    let params = new HttpParams().set('page', '1').set('limit', '50');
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

  adjustStock(payload: Record<string, unknown>): Observable<any> {
    return this.http.post<ApiSuccessResponse<any>>(`${this.base}/inventory/adjust`, payload).pipe(map((r) => r.data));
  }

  listOrders(orderStatus = ''): Observable<PaginatedResult<any>> {
    let params = new HttpParams().set('page', '1').set('limit', '50');
    if (orderStatus) params = params.set('orderStatus', orderStatus);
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
    items: Array<{ productId: string; variantId?: string; quantity: number }>;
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

  listCustomers(search = ''): Observable<PaginatedResult<any>> {
    let params = new HttpParams().set('page', '1').set('limit', '50');
    if (search) params = params.set('search', search);
    return this.http
      .get<ApiSuccessResponse<PaginatedResult<any>>>(`${this.base}/customers`, { params })
      .pipe(map((r) => r.data));
  }

  listCoupons(): Observable<any[]> {
    return this.http.get<ApiSuccessResponse<any[]>>(`${this.base}/coupons`).pipe(map((r) => r.data));
  }

  createCoupon(payload: Record<string, unknown>): Observable<any> {
    return this.http.post<ApiSuccessResponse<any>>(`${this.base}/coupons`, payload).pipe(map((r) => r.data));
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

  getSalesReport(from?: string, to?: string, format?: string): Observable<any> {
    let params = new HttpParams();
    if (from) params = params.set('from', from);
    if (to) params = params.set('to', to);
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

  getAiUsage(): Observable<any> {
    return this.http.get<ApiSuccessResponse<any>>(`${this.base}/ai-visualisation/usage`).pipe(map((r) => r.data));
  }

  listAiJobs(): Observable<any[]> {
    return this.http.get<ApiSuccessResponse<any[]>>(`${this.base}/ai-visualisation/jobs`).pipe(map((r) => r.data));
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
}
