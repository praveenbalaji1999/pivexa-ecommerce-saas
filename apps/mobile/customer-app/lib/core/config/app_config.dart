class AppConfig {
  const AppConfig._();

  static const String appName = String.fromEnvironment(
    'APP_NAME',
    defaultValue: 'JKM Auto Unit',
  );

  static const String apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'http://192.168.1.6:3000/api/v1',
  );

  /// Store domain resolved server-side against verified TenantDomain records.
  static const String storeDomain = String.fromEnvironment(
    'STORE_DOMAIN',
    defaultValue: 'jkm-auto-unit.pivexa.local',
  );

  static String get apiOrigin =>
      apiBaseUrl.replaceFirst(RegExp(r'/api/v1/?$'), '');

  static String? resolveMediaUrl(String? raw) {
    if (raw == null || raw.trim().isEmpty) return null;
    final val = raw.trim();
    if (val.startsWith('http://') || val.startsWith('https://')) return val;
    if (val.startsWith('/uploads/')) return '$apiOrigin$val';
    if (val.startsWith('tenants/')) return '$apiOrigin/uploads/$val';
    return null;
  }

  static String? resolveProductImage(Map<String, dynamic>? product) {
    final all = resolveAllProductImages(product);
    return all.isNotEmpty ? all.first : null;
  }

  static List<String> resolveAllProductImages(Map<String, dynamic>? product) {
    if (product == null) return const [];
    final imgs = product['images'] as List<dynamic>?;
    if (imgs == null || imgs.isEmpty) return const [];
    final results = <String>[];
    for (final raw in imgs) {
      final item = raw as Map<String, dynamic>?;
      if (item == null) continue;
      final storageKey =
          (item['fileAsset'] as Map<String, dynamic>?)?['storageKey']?.toString();
      if (storageKey != null && storageKey.isNotEmpty) {
        results.add('$apiOrigin/uploads/$storageKey');
        continue;
      }
      final resolved = resolveMediaUrl(item['url']?.toString());
      if (resolved != null) results.add(resolved);
    }
    return results;
  }
}
