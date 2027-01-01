import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermissions, TenantScoped } from '../../common/decorators/auth.decorators';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { TenantContext } from '../../common/types/request-context.type';
import { ReportsService } from './reports.service';

@ApiTags('Tenant Reports')
@ApiBearerAuth()
@Controller('reports')
@TenantScoped()
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('dashboard')
  @RequirePermissions('tenant:dashboard:read')
  @ApiOperation({ summary: 'Real-time store dashboard KPIs and recent orders' })
  getDashboard(@CurrentTenant() tenant: TenantContext) {
    return this.reportsService.getTenantDashboard(tenant.tenantId);
  }

  @Get('sales')
  @RequirePermissions('tenant:reports:read')
  @ApiOperation({
    summary: 'Channel-isolated sales, GST, discounts, and raw profit report (ONLINE | STORE | ALL)',
  })
  async getSales(
    @CurrentTenant() tenant: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('channel') channel?: string,
    @Query('format') format?: string,
  ) {
    const cleanChannel =
      channel?.toUpperCase() === 'ONLINE'
        ? 'ONLINE'
        : channel?.toUpperCase() === 'STORE' || channel?.toUpperCase() === 'OFFLINE'
          ? 'STORE'
          : undefined;
    const report = await this.reportsService.getSalesReport(
      tenant.tenantId,
      from,
      to,
      cleanChannel,
    );
    if (format === 'csv') {
      const suffix = cleanChannel ? cleanChannel.toLowerCase() : 'all';
      return {
        filename: `${suffix}-sales-profit-report-${tenant.slug}.csv`,
        csv: this.reportsService.toCsv(
          report.orders.map((o) => ({
            orderNumber: o.orderNumber,
            saleChannel: o.orderNumber.startsWith('POS-') ? 'Store' : 'Online',
            customer: o.customer?.fullName || 'Walk-in',
            paymentMode: o.paymentMode,
            orderStatus: o.orderStatus,
            paymentStatus: o.paymentStatus,
            subtotal: o.subtotal.toString(),
            manualDiscount: o.manualPriceReduction,
            billDiscount: o.discountAmount.toString(),
            totalDiscountGiven: o.totalDiscountGiven,
            netSaleExclGst: o.netSale,
            gstCollected: o.gstAmount,
            totalPaidInclGst: o.totalAmount.toString(),
            wholesaleCost: o.wholesaleCost,
            rawProfit: o.profit,
            cleanMarginPercent: o.marginPercent,
            currency: o.currency,
            createdAt: o.createdAt.toISOString(),
          })),
        ),
      };
    }
    return report;
  }

  @Get('inventory')
  @RequirePermissions('tenant:reports:read')
  @ApiOperation({ summary: 'Inventory valuation and low-stock report (optional CSV)' })
  async getInventory(@CurrentTenant() tenant: TenantContext, @Query('format') format?: string) {
    const rows = await this.reportsService.getInventoryReport(tenant.tenantId);
    if (format === 'csv') {
      return {
        filename: `inventory-report-${tenant.slug}.csv`,
        csv: this.reportsService.toCsv(rows as unknown as Array<Record<string, unknown>>),
      };
    }
    return rows;
  }

  @Get('customers')
  @RequirePermissions('tenant:reports:read')
  @ApiOperation({ summary: 'Customer spend and purchase report (optional CSV)' })
  async getCustomers(@CurrentTenant() tenant: TenantContext, @Query('format') format?: string) {
    const rows = await this.reportsService.getCustomerReport(tenant.tenantId);
    if (format === 'csv') {
      return {
        filename: `customers-report-${tenant.slug}.csv`,
        csv: this.reportsService.toCsv(rows as unknown as Array<Record<string, unknown>>),
      };
    }
    return rows;
  }
}
