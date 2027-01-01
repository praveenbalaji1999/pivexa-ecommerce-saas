import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, map, tap } from 'rxjs';
import { ApiSuccessResponse, HealthCheckDto, PaginatedResult } from '@pivexa/api-contracts';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class StorefrontApiService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  private readonly _cart = signal<any | null>(null);
  readonly cart = this._cart.asReadonly();
  readonly cartCount = computed(() =>
    (this._cart()?.items || []).reduce((sum: number, i: any) => sum + Number(i.quantity || 0), 0),
  );

  qtyInCart(productId: string, variantId?: string | null): number {
    const items = this._cart()?.items || [];
    return items
      .filter(
        (i: any) =>
          i.productId === productId &&
          (variantId !== undefined ? (i.variantId || null) === (variantId || null) : true),
      )
      .reduce((sum: number, i: any) => sum + Number(i.quantity || 0), 0);
  }

  clearCartState(): void {
    this._cart.set(null);
  }

  getHealth(): Observable<HealthCheckDto> {
    return this.http.get<ApiSuccessResponse<HealthCheckDto>>(`${this.base}/health`).pipe(map((r) => r.data));
  }

  listCategories(): Observable<any[]> {
    return this.http.get<ApiSuccessResponse<any[]>>(`${this.base}/categories/storefront`).pipe(map((r) => r.data));
  }

  listProducts(filters: {
    search?: string;
    categoryId?: string;
    minPrice?: number;
    maxPrice?: number;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
    featured?: boolean;
    page?: number;
    limit?: number;
  } = {}): Observable<PaginatedResult<any>> {
    let params = new HttpParams()
      .set('page', String(filters.page ?? 1))
      .set('limit', String(filters.limit ?? 12));
    if (filters.search) params = params.set('search', filters.search);
    if (filters.categoryId) params = params.set('categoryId', filters.categoryId);
    if (filters.minPrice !== undefined) params = params.set('minPrice', String(filters.minPrice));
    if (filters.maxPrice !== undefined) params = params.set('maxPrice', String(filters.maxPrice));
    if (filters.sortBy) params = params.set('sortBy', filters.sortBy);
    if (filters.sortOrder) params = params.set('sortOrder', filters.sortOrder);
    if (filters.featured) params = params.set('featured', 'true');

    return this.http
      .get<ApiSuccessResponse<PaginatedResult<any>>>(`${this.base}/products/storefront`, { params })
      .pipe(map((r) => r.data));
  }

  getProductBySlug(slug: string): Observable<any> {
    return this.http.get<ApiSuccessResponse<any>>(`${this.base}/products/storefront/${slug}`).pipe(map((r) => r.data));
  }

  resolveQrScan(token: string): Observable<any> {
    return this.http
      .get<ApiSuccessResponse<any>>(`${this.base}/qr/scan/${encodeURIComponent(token)}`)
      .pipe(map((r) => r.data));
  }

  submitReview(payload: { productId: string; rating: number; title?: string; comment?: string }): Observable<any> {
    return this.http.post<ApiSuccessResponse<any>>(`${this.base}/reviews`, payload).pipe(map((r) => r.data));
  }

  getCart(): Observable<any> {
    return this.http
      .get<ApiSuccessResponse<any>>(`${this.base}/carts/current`)
      .pipe(
        map((r) => r.data),
        tap((c) => this._cart.set(c)),
      );
  }

  addToCart(productId: string, quantity = 1, variantId?: string | null): Observable<any> {
    return this.http
      .post<ApiSuccessResponse<any>>(`${this.base}/carts/items`, { productId, variantId: variantId ?? undefined, quantity })
      .pipe(
        map((r) => r.data),
        tap((c) => this._cart.set(c)),
      );
  }

  updateCartItem(itemId: string, quantity: number): Observable<any> {
    return this.http
      .patch<ApiSuccessResponse<any>>(`${this.base}/carts/items/${itemId}`, { quantity })
      .pipe(
        map((r) => r.data),
        tap((c) => this._cart.set(c)),
      );
  }

  removeCartItem(itemId: string): Observable<any> {
    return this.http
      .delete<ApiSuccessResponse<any>>(`${this.base}/carts/items/${itemId}`)
      .pipe(
        map((r) => r.data),
        tap((c) => this._cart.set(c)),
      );
  }

  applyCoupon(code: string): Observable<any> {
    return this.http
      .post<ApiSuccessResponse<any>>(`${this.base}/carts/coupon`, { code })
      .pipe(
        map((r) => r.data),
        tap((c) => this._cart.set(c)),
      );
  }

  removeCoupon(): Observable<any> {
    return this.http
      .delete<ApiSuccessResponse<any>>(`${this.base}/carts/coupon`)
      .pipe(
        map((r) => r.data),
        tap((c) => this._cart.set(c)),
      );
  }

  getPublicPaymentMethods(): Observable<any[]> {
    return this.http.get<ApiSuccessResponse<any[]>>(`${this.base}/payment-providers/public`).pipe(map((r) => r.data));
  }

  checkout(payload: Record<string, unknown>): Observable<any> {
    return this.http
      .post<ApiSuccessResponse<any>>(`${this.base}/checkout`, payload)
      .pipe(
        map((r) => r.data),
        tap(() => this._cart.set(null)),
      );
  }

  listMyOrders(): Observable<any[]> {
    return this.http.get<ApiSuccessResponse<any[]>>(`${this.base}/orders/my`).pipe(map((r) => r.data));
  }

  getMyOrder(id: string): Observable<any> {
    return this.http.get<ApiSuccessResponse<any>>(`${this.base}/orders/my/${id}`).pipe(map((r) => r.data));
  }

  cancelMyOrder(id: string, reason?: string): Observable<any> {
    return this.http
      .patch<ApiSuccessResponse<any>>(`${this.base}/orders/my/${id}/cancel`, { reason })
      .pipe(map((r) => r.data));
  }

  getMyProfile(): Observable<any> {
    return this.http.get<ApiSuccessResponse<any>>(`${this.base}/customers/me`).pipe(map((r) => r.data));
  }

  updateMyProfile(payload: { fullName?: string; phone?: string }): Observable<any> {
    return this.http.patch<ApiSuccessResponse<any>>(`${this.base}/customers/me`, payload).pipe(map((r) => r.data));
  }

  addAddress(payload: Record<string, unknown>): Observable<any> {
    return this.http.post<ApiSuccessResponse<any>>(`${this.base}/customers/me/addresses`, payload).pipe(map((r) => r.data));
  }

  deleteAddress(id: string): Observable<any> {
    return this.http.delete<ApiSuccessResponse<any>>(`${this.base}/customers/me/addresses/${id}`).pipe(map((r) => r.data));
  }

  listWishlist(): Observable<any[]> {
    return this.http.get<ApiSuccessResponse<any[]>>(`${this.base}/customers/me/wishlist`).pipe(map((r) => r.data));
  }

  addWishlist(productId: string, variantId?: string | null): Observable<any> {
    return this.http
      .post<ApiSuccessResponse<any>>(`${this.base}/customers/me/wishlist`, { productId, variantId: variantId ?? undefined })
      .pipe(map((r) => r.data));
  }

  removeWishlist(id: string): Observable<any> {
    return this.http.delete<ApiSuccessResponse<any>>(`${this.base}/customers/me/wishlist/${id}`).pipe(map((r) => r.data));
  }
}
