import 'package:dio/dio.dart';

import 'api_client.dart';

/// Shared REST repository connecting the Flutter Android/iOS app to `/api/v1`.
/// All pricing, coupon validation, inventory reservation, and auth logic remain on the backend.
class StorefrontRepository {
  StorefrontRepository(this._client);

  final ApiClient _client;
  Dio get _dio => _client.dio;

  Future<Map<String, dynamic>> getStoreSettings() async {
    final res = await _dio.get<Map<String, dynamic>>('/store-settings/public');
    return (res.data?['data'] as Map<String, dynamic>?) ?? {};
  }

  Future<Map<String, dynamic>> login({
    required String email,
    required String password,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      '/customers/auth/login',
      data: {'email': email, 'password': password},
    );
    return (res.data?['data'] as Map<String, dynamic>?) ?? {};
  }

  Future<Map<String, dynamic>> register({
    required String fullName,
    required String email,
    required String password,
    String? phone,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      '/customers/auth/register',
      data: {
        'fullName': fullName,
        'email': email,
        'password': password,
        if (phone != null && phone.isNotEmpty) 'phone': phone,
      },
    );
    return (res.data?['data'] as Map<String, dynamic>?) ?? {};
  }

  Future<List<dynamic>> listCategories() async {
    final res = await _dio.get<Map<String, dynamic>>('/categories/storefront');
    return (res.data?['data'] as List<dynamic>?) ?? [];
  }

  Future<List<dynamic>> listProducts({
    String? search,
    String? categoryId,
    int page = 1,
    int limit = 24,
  }) async {
    final res = await _dio.get<Map<String, dynamic>>(
      '/products/storefront',
      queryParameters: {
        'page': page,
        'limit': limit,
        if (search != null && search.isNotEmpty) 'search': search,
        if (categoryId != null && categoryId.isNotEmpty) 'categoryId': categoryId,
      },
    );
    final data = res.data?['data'] as Map<String, dynamic>?;
    return (data?['items'] as List<dynamic>?) ?? [];
  }

  Future<Map<String, dynamic>> listProductReviews(String productId) async {
    final res = await _dio.get<Map<String, dynamic>>('/reviews/product/$productId');
    return (res.data?['data'] as Map<String, dynamic>?) ?? {};
  }

  Future<Map<String, dynamic>> getProductBySlug(String slug) async {
    final res = await _dio.get<Map<String, dynamic>>('/products/storefront/$slug');
    return (res.data?['data'] as Map<String, dynamic>?) ?? {};
  }

  Future<Map<String, dynamic>> getCart() async {
    final res = await _dio.get<Map<String, dynamic>>('/carts/current');
    return (res.data?['data'] as Map<String, dynamic>?) ?? {};
  }

  Future<Map<String, dynamic>> addToCart({
    required String productId,
    String? variantId,
    int quantity = 1,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      '/carts/items',
      data: {
        'productId': productId,
        if (variantId != null) 'variantId': variantId,
        'quantity': quantity,
      },
    );
    return (res.data?['data'] as Map<String, dynamic>?) ?? {};
  }

  Future<Map<String, dynamic>> applyCoupon(String code) async {
    final res = await _dio.post<Map<String, dynamic>>(
      '/carts/coupon',
      data: {'code': code},
    );
    return (res.data?['data'] as Map<String, dynamic>?) ?? {};
  }

  Future<List<dynamic>> getPaymentMethods() async {
    final res = await _dio.get<Map<String, dynamic>>('/payment-providers/public');
    return (res.data?['data'] as List<dynamic>?) ?? [];
  }

  Future<Map<String, dynamic>> checkout({
    required String paymentProvider,
    required Map<String, String> shippingAddress,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      '/checkout',
      data: {
        'paymentProvider': paymentProvider,
        'shippingAddress': shippingAddress,
      },
    );
    return (res.data?['data'] as Map<String, dynamic>?) ?? {};
  }

  Future<List<dynamic>> listMyOrders() async {
    final res = await _dio.get<Map<String, dynamic>>('/orders/my');
    return (res.data?['data'] as List<dynamic>?) ?? [];
  }

  Future<Map<String, dynamic>> getProfile() async {
    final res = await _dio.get<Map<String, dynamic>>('/customers/me');
    return (res.data?['data'] as Map<String, dynamic>?) ?? {};
  }

  Future<List<dynamic>> listWishlist() async {
    final res = await _dio.get<Map<String, dynamic>>('/customers/me/wishlist');
    return (res.data?['data'] as List<dynamic>?) ?? [];
  }

  Future<void> addWishlist(String productId) async {
    await _dio.post<void>('/customers/me/wishlist', data: {'productId': productId});
  }

  Future<List<dynamic>> listNotifications() async {
    final res = await _dio.get<Map<String, dynamic>>('/notifications');
    return (res.data?['data'] as List<dynamic>?) ?? [];
  }
}
