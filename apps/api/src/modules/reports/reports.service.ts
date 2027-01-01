import { Injectable } from '@nestjs/common';
import { OrderStatus, PaymentStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async getTenantDashboard(tenantId: string) {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [
      totalSalesAgg,
      todaySalesAgg,
      posSalesAgg,
      onlineSalesAgg,
      totalOrders,
      posOrders,
      onlineOrders,
      pendingOrders,
      completedOrders,
      totalProducts,
      balances,
      totalCustomers,
      recentOrders,
      storeSetting,
    ] = await Promise.all([
      this.prisma.order.aggregate({
        where: { tenantId, orderStatus: { notIn: [OrderStatus.CANCELLED, OrderStatus.REFUNDED] } },
        _sum: { totalAmount: true },
      }),
      this.prisma.order.aggregate({
        where: {
          tenantId,
          createdAt: { gte: startOfToday },
          orderStatus: { notIn: [OrderStatus.CANCELLED, OrderStatus.REFUNDED] },
        },
        _sum: { totalAmount: true },
      }),
      this.prisma.order.aggregate({
        where: {
          tenantId,
          orderNumber: { startsWith: 'POS-' },
          orderStatus: { notIn: [OrderStatus.CANCELLED, OrderStatus.REFUNDED] },
        },
        _sum: { totalAmount: true },
      }),
      this.prisma.order.aggregate({
        where: {
          tenantId,
          NOT: { orderNumber: { startsWith: 'POS-' } },
          orderStatus: { notIn: [OrderStatus.CANCELLED, OrderStatus.REFUNDED] },
        },
        _sum: { totalAmount: true },
      }),
      this.prisma.order.count({ where: { tenantId } }),
      this.prisma.order.count({ where: { tenantId, orderNumber: { startsWith: 'POS-' } } }),
      this.prisma.order.count({ where: { tenantId, NOT: { orderNumber: { startsWith: 'POS-' } } } }),
      this.prisma.order.count({
        where: {
          tenantId,
          orderStatus: { in: [OrderStatus.NEW, OrderStatus.PENDING, OrderStatus.PROCESSING] },
        },
      }),
      this.prisma.order.count({
        where: { tenantId, orderStatus: OrderStatus.DELIVERED },
      }),
      this.prisma.product.count({ where: { tenantId, deletedAt: null } }),
      this.prisma.inventoryBalance.findMany({
        where: { tenantId },
        select: { onHandQty: true, reservedQty: true, lowStockThreshold: true },
      }),
      this.prisma.customer.count({ where: { tenantId, deletedAt: null } }),
      this.prisma.order.findMany({
        where: { tenantId },
        include: { customer: { select: { fullName: true, email: true } } },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
      this.prisma.storeSetting.findUnique({ where: { tenantId }, select: { currency: true } }),
    ]);

    const lowStockProducts = balances.filter(
      (b) => Math.max(0, b.onHandQty - b.reservedQty) <= b.lowStockThreshold,
    ).length;

    return {
      currency: storeSetting?.currency || 'INR',
      kpis: {
        totalSales: Number(totalSalesAgg._sum.totalAmount ?? 0),
        todaySales: Number(todaySalesAgg._sum.totalAmount ?? 0),
        totalOrders,
        pendingOrders,
        completedOrders,
        totalProducts,
        lowStockProducts,
        totalCustomers,
      },
      channelSplit: {
        onlineOrders,
        onlineSales: Number(onlineSalesAgg._sum.totalAmount ?? 0),
        posOrders,
        posSales: Number(posSalesAgg._sum.totalAmount ?? 0),
      },
      recentOrders,
    };
  }

  async getSalesReport(tenantId: string, from?: string, to?: string) {
    const createdAt: { gte?: Date; lte?: Date } = {};
    if (from) createdAt.gte = new Date(from);
    if (to) createdAt.lte = new Date(to);

    const orders = await this.prisma.order.findMany({
      where: {
        tenantId,
        ...(from || to ? { createdAt } : {}),
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        orderNumber: true,
        orderStatus: true,
        paymentStatus: true,
        subtotal: true,
        discountAmount: true,
        taxAmount: true,
        shippingAmount: true,
        totalAmount: true,
        currency: true,
        createdAt: true,
      },
    });

    const grossSales = orders.reduce((s, o) => s + Number(o.totalAmount), 0);
    const paidRevenue = orders
      .filter((o) => o.paymentStatus === PaymentStatus.PAID)
      .reduce((s, o) => s + Number(o.totalAmount), 0);
    const posList = orders.filter((o) => o.orderNumber.startsWith('POS-'));
    const onlineList = orders.filter((o) => !o.orderNumber.startsWith('POS-'));

    return {
      orderCount: orders.length,
      grossSales: Number(grossSales.toFixed(2)),
      paidRevenue: Number(paidRevenue.toFixed(2)),
      channelSplit: {
        onlineOrders: onlineList.length,
        onlineSales: Number(onlineList.reduce((s, o) => s + Number(o.totalAmount), 0).toFixed(2)),
        posOrders: posList.length,
        posSales: Number(posList.reduce((s, o) => s + Number(o.totalAmount), 0).toFixed(2)),
      },
      orders,
    };
  }

  async getInventoryReport(tenantId: string) {
    const rows = await this.prisma.inventoryBalance.findMany({
      where: { tenantId },
      include: {
        product: { select: { name: true, sku: true, purchasePrice: true, sellingPrice: true } },
        variant: { select: { sku: true, size: true, colour: true } },
      },
    });

    return rows.map((r) => {
      const availableQty = Math.max(0, r.onHandQty - r.reservedQty);
      const stockValue = Number((r.onHandQty * Number(r.product.purchasePrice)).toFixed(2));
      return {
        inventoryBalanceId: r.id,
        productName: r.product.name,
        sku: r.variant?.sku || r.product.sku,
        onHandQty: r.onHandQty,
        reservedQty: r.reservedQty,
        availableQty,
        lowStockThreshold: r.lowStockThreshold,
        isLowStock: availableQty <= r.lowStockThreshold,
        stockValue,
      };
    });
  }

  async getCustomerReport(tenantId: string) {
    const customers = await this.prisma.customer.findMany({
      where: { tenantId, deletedAt: null },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        status: true,
        createdAt: true,
        orders: {
          where: { paymentStatus: PaymentStatus.PAID },
          select: { totalAmount: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return customers.map((c) => ({
      id: c.id,
      fullName: c.fullName,
      email: c.email,
      phone: c.phone,
      status: c.status,
      paidOrderCount: c.orders.length,
      totalSpent: Number(c.orders.reduce((sum, o) => sum + Number(o.totalAmount), 0).toFixed(2)),
      createdAt: c.createdAt,
    }));
  }

  toCsv(rows: Array<Record<string, unknown>>): string {
    if (rows.length === 0) return '';
    const headers = Object.keys(rows[0]);
    const escape = (val: unknown) => {
      const s = val === null || val === undefined ? '' : String(val);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    return [headers.join(','), ...rows.map((r) => headers.map((h) => escape(r[h])).join(','))].join('\n');
  }
}
