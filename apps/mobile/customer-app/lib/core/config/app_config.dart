class AppConfig {
  const AppConfig._();

  static const String apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'http://10.0.2.2:3000/api/v1',
  );

  /// Store domain resolved server-side against verified TenantDomain records.
  static const String storeDomain = String.fromEnvironment(
    'STORE_DOMAIN',
    defaultValue: 'demo.pivexa.local',
  );
}
