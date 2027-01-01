export default () => ({
  nodeEnv: process.env.NODE_ENV || 'development',
  appName: process.env.APP_NAME || 'PIVEXA',
  port: parseInt(process.env.PORT || process.env.API_PORT || '3000', 10),
  apiPrefix: process.env.API_PREFIX || 'api/v1',
  platformBaseDomain: process.env.PLATFORM_BASE_DOMAIN || 'pivexa.local',
  storefrontBaseUrl: process.env.STOREFRONT_BASE_URL || 'http://localhost:4202',
  corsAllowedOrigins: (
    process.env.CORS_ALLOWED_ORIGINS ||
    'http://localhost:4200,http://localhost:4201,http://localhost:4202'
  )
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  databaseUrl: process.env.DATABASE_URL || '',
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET || 'dev-only-access-secret-change-me',
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    refreshSecret: process.env.JWT_REFRESH_SECRET || 'dev-only-refresh-secret-change-me',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  },
  throttle: {
    ttlMs: parseInt(process.env.THROTTLE_TTL_SECONDS || '60', 10) * 1000,
    limit: parseInt(process.env.THROTTLE_LIMIT || '120', 10),
  },
});
