import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  RawBodyRequest,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import {
  CurrentActor,
  Public,
  RequirePermissions,
  TenantScoped,
} from '../../common/decorators/auth.decorators';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { AuthenticatedActor, TenantContext } from '../../common/types/request-context.type';
import {
  CreatePosSaleDto,
  CreateRefundDto,
  ListOrdersQueryDto,
  UpdateOrderStatusDto,
  VerifyStorePaymentDto,
} from './dto/orders.dto';
import { OrdersService } from './orders.service';

@ApiTags('Orders, Store Payments & Refunds')
@Controller()
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @ApiBearerAuth()
  @Get('orders/my')
  @TenantScoped()
  @RequirePermissions('customer:self')
  @ApiOperation({ summary: 'List authenticated customer order history' })
  listMyOrders(@CurrentTenant() tenant: TenantContext, @CurrentActor() actor: AuthenticatedActor) {
    return this.ordersService.listCustomerOrders(tenant.tenantId, actor.id);
  }

  @ApiBearerAuth()
  @Get('orders/my/:id')
  @TenantScoped()
  @RequirePermissions('customer:self')
  @ApiOperation({ summary: 'Track authenticated customer order detail & status timeline' })
  getMyOrder(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id') id: string,
  ) {
    return this.ordersService.getOrderDetail(tenant.tenantId, id, actor.id);
  }

  @ApiBearerAuth()
  @Patch('orders/my/:id/cancel')
  @TenantScoped()
  @RequirePermissions('customer:self')
  @ApiOperation({ summary: 'Customer self-service order cancellation (before shipment) with automatic stock restock' })
  cancelMyOrder(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id') id: string,
    @Body() body: { reason?: string },
  ) {
    return this.ordersService.cancelCustomerOrder(tenant.tenantId, actor.id, id, body?.reason);
  }

  @ApiBearerAuth()
  @Get('orders')
  @TenantScoped()
  @RequirePermissions('tenant:orders:read')
  @ApiOperation({ summary: 'List store orders with status/search filters (Tenant Admin)' })
  listOrders(@CurrentTenant() tenant: TenantContext, @Query() query: ListOrdersQueryDto) {
    return this.ordersService.listTenantOrders(tenant.tenantId, query);
  }

  @ApiBearerAuth()
  @Post('orders/pos-sale')
  @TenantScoped()
  @RequirePermissions('tenant:orders:write')
  @ApiOperation({ summary: 'Create an In-Store Counter POS sale, deduct live stock, and issue instant bill' })
  createPosSale(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: CreatePosSaleDto,
  ) {
    return this.ordersService.createPosSale(tenant.tenantId, actor.id, dto);
  }

  @ApiBearerAuth()
  @Get('orders/:id')
  @TenantScoped()
  @RequirePermissions('tenant:orders:read')
  @ApiOperation({ summary: 'Get full order detail, customer, items, payments, and timeline' })
  getOrder(@CurrentTenant() tenant: TenantContext, @Param('id') id: string) {
    return this.ordersService.getOrderDetail(tenant.tenantId, id);
  }

  @ApiBearerAuth()
  @Patch('orders/:id/status')
  @TenantScoped()
  @RequirePermissions('tenant:orders:write')
  @ApiOperation({ summary: 'Transition order status and log OrderStatusHistory' })
  updateStatus(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id') id: string,
    @Body() dto: UpdateOrderStatusDto,
  ) {
    return this.ordersService.updateOrderStatus(tenant.tenantId, id, actor.id, dto);
  }

  @ApiBearerAuth()
  @Post('payments/verify')
  @TenantScoped()
  @RequirePermissions('customer:self')
  @ApiOperation({ summary: 'Verify tenant customer payment signature server-side & commit stock' })
  verifyStorePayment(@CurrentTenant() tenant: TenantContext, @Body() dto: VerifyStorePaymentDto) {
    return this.ordersService.verifyStorePayment(tenant.tenantId, dto);
  }

  @Public()
  @Post('payments/webhooks/:tenantSlug/:provider')
  @ApiOperation({ summary: 'Verified, idempotent webhook endpoint for tenant customer payments' })
  tenantWebhook(
    @Param('tenantSlug') tenantSlug: string,
    @Param('provider') provider: string,
    @Req() req: RawBodyRequest<Request>,
    @Body() body: Record<string, unknown>,
    @Headers() headers: Record<string, string | string[] | undefined>,
  ) {
    const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(body ?? {}));
    return this.ordersService.handleTenantPaymentWebhook(
      tenantSlug,
      provider,
      rawBody,
      body ?? {},
      headers,
    );
  }

  @ApiBearerAuth()
  @Get('refunds')
  @TenantScoped()
  @RequirePermissions('tenant:orders:read')
  @ApiOperation({ summary: 'List order refunds for current tenant' })
  listRefunds(@CurrentTenant() tenant: TenantContext) {
    return this.ordersService.listRefunds(tenant.tenantId);
  }

  @ApiBearerAuth()
  @Post('refunds')
  @TenantScoped()
  @RequirePermissions('tenant:orders:refund')
  @ApiOperation({ summary: 'Process order refund with audit log' })
  createRefund(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: CreateRefundDto,
  ) {
    return this.ordersService.createRefund(tenant.tenantId, actor.id, dto);
  }
}
