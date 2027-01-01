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
  @ApiOperation({ summary: 'Sales & revenue report with date range filter and optional CSV payload' })
  async getSales(
    @CurrentTenant() tenant: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('format') format?: string,
  ) {
    const report = await this.reportsService.getSalesReport(tenant.tenantId, from, to);
    if (format === 'csv') {
      return {
        filename: `sales-report-${tenant.slug}.csv`,
        csv: this.reportsService.toCsv(
          report.orders.map((o) => ({
            orderNumber: o.orderNumber,
            orderStatus: o.orderStatus,
            paymentStatus: o.paymentStatus,
            subtotal: o.subtotal.toString(),
            discount: o.discountAmount.toString(),
            tax: o.taxAmount.toString(),
            total: o.totalAmount.toString(),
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
