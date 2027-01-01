import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CurrentActor,
  RequirePermissions,
  TenantScoped,
} from '../../common/decorators/auth.decorators';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { AuthenticatedActor, TenantContext } from '../../common/types/request-context.type';
import { AdjustStockDto } from './dto/inventory.dto';
import { InventoryService } from './inventory.service';

@ApiTags('Inventory')
@ApiBearerAuth()
@Controller('inventory')
@TenantScoped()
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get()
  @RequirePermissions('tenant:inventory:read')
  @ApiOperation({ summary: 'List current stock balances and availability for tenant' })
  list(@CurrentTenant() tenant: TenantContext) {
    return this.inventoryService.listBalances(tenant.tenantId, false);
  }

  @Get('paginated')
  @RequirePermissions('tenant:inventory:read')
  @ApiOperation({ summary: 'List paginated & searchable stock balances for tenant' })
  listPaginated(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: PaginationQueryDto,
    @Query('lowStockOnly') lowStockOnly?: string,
  ) {
    return this.inventoryService.listBalancesPaginated(
      tenant.tenantId,
      query,
      lowStockOnly === 'true',
    );
  }

  @Get('low-stock')
  @RequirePermissions('tenant:inventory:read')
  @ApiOperation({ summary: 'List products/variants at or below low-stock threshold' })
  lowStock(@CurrentTenant() tenant: TenantContext) {
    return this.inventoryService.listBalances(tenant.tenantId, true);
  }

  @Get('movements')
  @RequirePermissions('tenant:inventory:read')
  @ApiOperation({ summary: 'List paginated stock movement history' })
  movements(@CurrentTenant() tenant: TenantContext, @Query() query: PaginationQueryDto) {
    return this.inventoryService.listMovements(tenant.tenantId, query);
  }

  @Post('adjust')
  @RequirePermissions('tenant:inventory:write')
  @ApiOperation({ summary: 'Perform transactional STOCK_IN, STOCK_OUT, or ADJUSTMENT' })
  adjust(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: AdjustStockDto,
  ) {
    return this.inventoryService.adjustStock(tenant.tenantId, actor.id, dto);
  }

  @Post('release-expired')
  @RequirePermissions('tenant:inventory:write')
  @ApiOperation({ summary: 'Release expired checkout stock reservations for current tenant' })
  releaseExpired(@CurrentTenant() tenant: TenantContext) {
    return this.inventoryService.releaseExpiredReservations(tenant.tenantId);
  }
}
