import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import configuration from './config/configuration';
import { DatabaseModule } from './database/database.module';
import { AppController } from './app.controller';
import { GlobalHttpExceptionFilter } from './common/filters/http-exception.filter';
import { ResponseEnvelopeInterceptor } from './common/interceptors/response-envelope.interceptor';
import { RequestIdMiddleware } from './common/middleware/request-id.middleware';
import { TenantResolutionMiddleware } from './common/middleware/tenant-resolution.middleware';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { PlatformOnlyGuard } from './common/guards/platform-only.guard';
import { TenantMembershipGuard } from './common/guards/tenant-membership.guard';
import { PermissionsGuard } from './common/guards/permissions.guard';
import { EntitlementGuard } from './common/guards/entitlement.guard';
import { AuditLogsModule } from './modules/audit-logs/audit-logs.module';
import { RealtimeModule } from './modules/realtime/realtime.module';
import { LifecycleSchedulerService } from './common/services/lifecycle-scheduler.service';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { TenantsModule } from './modules/tenants/tenants.module';
import { TenantDomainsModule } from './modules/tenant-domains/tenant-domains.module';
import { MembershipsModule } from './modules/memberships/memberships.module';
import { RolesPermissionsModule } from './modules/roles-permissions/roles-permissions.module';
import { PlansModule } from './modules/plans/plans.module';
import { SubscriptionsModule } from './modules/subscriptions/subscriptions.module';
import { PlatformBillingModule } from './modules/platform-billing/platform-billing.module';
import { PaymentProvidersModule } from './modules/payment-providers/payment-providers.module';
import { FileStorageModule } from './modules/file-storage/file-storage.module';
import { CategoriesModule } from './modules/categories/categories.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { CustomersModule } from './modules/customers/customers.module';
import { CouponsModule } from './modules/coupons/coupons.module';
import { CartsModule } from './modules/carts/carts.module';
import { CheckoutModule } from './modules/checkout/checkout.module';
import { OrdersModule } from './modules/orders/orders.module';
import { FulfilmentModule } from './modules/fulfilment/fulfilment.module';
import { ReviewsModule } from './modules/reviews/reviews.module';
import { ReportsModule } from './modules/reports/reports.module';
import { QrModule } from './modules/qr/qr.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { AiVisualisationModule } from './modules/ai-visualisation/ai-visualisation.module';
import { InstagramCampaignsModule } from './modules/instagram-campaigns/instagram-campaigns.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['../../.env', '.env'],
      load: [configuration],
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        {
          ttl: config.get<number>('throttle.ttlMs', 60_000),
          limit: config.get<number>('throttle.limit', 120),
        },
      ],
    }),
    DatabaseModule,
    RealtimeModule,
    AuditLogsModule,
    NotificationsModule,
    AuthModule,
    UsersModule,
    TenantsModule,
    TenantDomainsModule,
    MembershipsModule,
    RolesPermissionsModule,
    PlansModule,
    SubscriptionsModule,
    PlatformBillingModule,
    PaymentProvidersModule,
    FileStorageModule,
    CategoriesModule,
    CatalogModule,
    InventoryModule,
    CustomersModule,
    CouponsModule,
    CartsModule,
    CheckoutModule,
    OrdersModule,
    FulfilmentModule,
    ReviewsModule,
    ReportsModule,
    QrModule,
    AiVisualisationModule,
    InstagramCampaignsModule,
  ],
  controllers: [AppController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PlatformOnlyGuard },
    { provide: APP_GUARD, useClass: TenantMembershipGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_GUARD, useClass: EntitlementGuard },
    { provide: APP_FILTER, useClass: GlobalHttpExceptionFilter },
    { provide: APP_INTERCEPTOR, useClass: ResponseEnvelopeInterceptor },
    LifecycleSchedulerService,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestIdMiddleware, TenantResolutionMiddleware).forRoutes('{*path}');
  }
}
