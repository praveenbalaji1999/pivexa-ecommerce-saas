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
    if (product == null) return null;
    final imgs = product['images'] as List<dynamic>?;
    if (imgs != null && imgs.isNotEmpty) {
      final first = imgs.first as Map<String, dynamic>?;
      final storageKey =
          (first?['fileAsset'] as Map<String, dynamic>?)?['storageKey']
              ?.toString();
      if (storageKey != null && storageKey.isNotEmpty) {
        return '$apiOrigin/uploads/$storageKey';
      }
      final url = first?['url']?.toString();
      final resolved = resolveMediaUrl(url);
      if (resolved != null) return resolved;
    }
    return null;
  }
}
