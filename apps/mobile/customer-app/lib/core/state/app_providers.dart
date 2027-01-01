import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../network/api_client.dart';
import '../network/storefront_repository.dart';
import '../storage/secure_token_storage.dart';

final tokenStorageProvider = Provider<SecureTokenStorage>((ref) => SecureTokenStorage());

final apiClientProvider = Provider<ApiClient>((ref) {
  return ApiClient(ref.watch(tokenStorageProvider));
});

final storefrontRepositoryProvider = Provider<StorefrontRepository>((ref) {
  return StorefrontRepository(ref.watch(apiClientProvider));
});

final storeSettingsProvider = FutureProvider<Map<String, dynamic>>((ref) async {
  return ref.watch(storefrontRepositoryProvider).getStoreSettings();
});

final categoriesProvider = FutureProvider<List<dynamic>>((ref) async {
  return ref.watch(storefrontRepositoryProvider).listCategories();
});

final productsProvider = FutureProvider.family<List<dynamic>, String?>((ref, query) async {
  return ref.watch(storefrontRepositoryProvider).listProducts(search: query);
});
