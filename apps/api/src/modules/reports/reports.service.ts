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
      activeOrdersForProfit,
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
      this.prisma.order.findMany({
        where: { tenantId, orderStatus: { notIn: [OrderStatus.CANCELLED, OrderStatus.REFUNDED] } },
        select: {
          orderNumber: true,
          subtotal: true,
          discountAmount: true,
          totalAmount: true,
          createdAt: true,
          items: {
            select: {
              quantity: true,
              product: { select: { purchasePrice: true } },
              variant: { select: { purchasePrice: true } },
            },
          },
        },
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

    let totalNetSalesExclTax = 0;
    let totalWholesaleCost = 0;
    let onlineProfit = 0;
    let posProfit = 0;
    let todayOnlineSales = 0;
    let todayPosSales = 0;

    for (const o of activeOrdersForProfit) {
      const netSale = Math.max(0, Number(o.subtotal) - Number(o.discountAmount));
      const cogs = o.items.reduce((sum, it) => {
        const unitCost =
          Number(it.variant?.purchasePrice || 0) > 0
            ? Number(it.variant?.purchasePrice)
            : Number(it.product?.purchasePrice || 0);
        return sum + unitCost * it.quantity;
      }, 0);
      const orderProfit = netSale - cogs;
      const isPos = o.orderNumber.startsWith('POS-');
      totalNetSalesExclTax += netSale;
      totalWholesaleCost += cogs;
      if (isPos) {
        posProfit += orderProfit;
        if (o.createdAt >= startOfToday) todayPosSales += Number(o.totalAmount);
      } else {
        onlineProfit += orderProfit;
        if (o.createdAt >= startOfToday) todayOnlineSales += Number(o.totalAmount);
      }
    }
    const netProfit = Number((totalNetSalesExclTax - totalWholesaleCost).toFixed(2));
    const profitMarginPercent =
      totalNetSalesExclTax > 0
        ? Number(((netProfit / totalNetSalesExclTax) * 100).toFixed(1))
        : 0;
    const onlineSalesTotal = Number(onlineSalesAgg._sum.totalAmount ?? 0);
    const posSalesTotal = Number(posSalesAgg._sum.totalAmount ?? 0);
    const combinedChannelSales = onlineSalesTotal + posSalesTotal;
    const onlineSharePct =
      combinedChannelSales > 0 ? Math.round((onlineSalesTotal / combinedChannelSales) * 100) : 0;
    const posSharePct = combinedChannelSales > 0 ? 100 - onlineSharePct : 0;

    return {
      currency: storeSetting?.currency || 'INR',
      kpis: {
        totalSales: Number(totalSalesAgg._sum.totalAmount ?? 0),
        todaySales: Number(todaySalesAgg._sum.totalAmount ?? 0),
        totalWholesaleCost: Number(totalWholesaleCost.toFixed(2)),
        netProfit,
        profitMarginPercent,
        totalOrders,
        pendingOrders,
        completedOrders,
        totalProducts,
        lowStockProducts,
        totalCustomers,
      },
      channelSplit: {
        onlineOrders,
        onlineSales: onlineSalesTotal,
        onlineProfit: Number(onlineProfit.toFixed(2)),
        todayOnlineSales: Number(todayOnlineSales.toFixed(2)),
        onlineSharePct,
        posOrders,
        posSales: posSalesTotal,
        posProfit: Number(posProfit.toFixed(2)),
        todayPosSales: Number(todayPosSales.toFixed(2)),
        posSharePct,
      },
      recentOrders,
    };
  }

  async getSalesReport(
    tenantId: string,
    from?: string,
    to?: string,
    channel?: 'ONLINE' | 'STORE',
  ) {
    const createdAt: { gte?: Date; lte?: Date } = {};
    if (from) createdAt.gte = new Date(from);
    if (to) {
      const toDate = new Date(to);
      if (to.length === 10) {
        toDate.setHours(23, 59, 59, 999);
      }
      createdAt.lte = toDate;
    }

    const orders = await this.prisma.order.findMany({
      where: {
        tenantId,
        ...(from || to ? { createdAt } : {}),
        ...(channel === 'STORE'
          ? { orderNumber: { startsWith: 'POS-' } }
          : channel === 'ONLINE'
            ? { NOT: { orderNumber: { startsWith: 'POS-' } } }
            : {}),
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
        shippingAddressJson: true,
        createdAt: true,
        customer: { select: { id: true, fullName: true, phone: true, email: true } },
        items: {
          select: {
            id: true,
            productId: true,
            quantity: true,
            unitPrice: true,
            taxAmount: true,
            totalAmount: true,
            productNameSnapshot: true,
            skuSnapshot: true,
            product: {
              select: {
                id: true,
                name: true,
                sku: true,
                purchasePrice: true,
                sellingPrice: true,
                discountPrice: true,
                images: {
                  include: { fileAsset: { select: { storageKey: true } } },
                  orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
                  take: 1,
                },
              },
            },
            variant: { select: { purchasePrice: true, sellingPrice: true, discountPrice: true } },
          },
        },
      },
    });

    const decoratedOrders = orders.map((o) => {
      const isActive =
        o.orderStatus !== OrderStatus.CANCELLED && o.orderStatus !== OrderStatus.REFUNDED;
      const orderSub = Number(o.subtotal || 0);
      const billDiscount = Math.min(orderSub, Math.max(0, Number(o.discountAmount || 0)));
      const discRatio = orderSub > 0 ? billDiscount / orderSub : 0;
      const isStorePos = o.orderNumber.startsWith('POS-');
      const addrJson = (o.shippingAddressJson || {}) as Record<string, unknown>;
      const paymentMode = isStorePos
        ? String(addrJson.paymentMethod || 'CASH').toUpperCase()
        : o.paymentStatus === PaymentStatus.PAID
          ? 'ONLINE_PAID'
          : 'COD / PENDING';

      let manualPriceReduction = 0;
      let wholesaleCost = 0;

      const lineDetails = o.items.map((it) => {
        const listUnitPrice = Number(
          it.variant?.discountPrice ??
            it.variant?.sellingPrice ??
            it.product?.discountPrice ??
            it.product?.sellingPrice ??
            it.unitPrice,
        );
        const billedUnitPrice = Number(it.unitPrice);
        const unitCost =
          Number(it.variant?.purchasePrice || 0) > 0
            ? Number(it.variant?.purchasePrice)
            : Number(it.product?.purchasePrice || 0);

        const lineManualDisc = Math.max(0, listUnitPrice - billedUnitPrice) * it.quantity;
        const lineSub = billedUnitPrice * it.quantity;
        const lineBillDisc = lineSub * discRatio;
        const lineTotalDisc = lineManualDisc + lineBillDisc;
        const lineNetSale = Math.max(0, lineSub - lineBillDisc);
        const effectiveUnitSold = it.quantity > 0 ? lineNetSale / it.quantity : 0;
        const lineGst = Number(it.taxAmount || 0);
        const lineCost = unitCost * it.quantity;
        const lineRawProfit = isActive ? lineNetSale - lineCost : 0;
        const lineCleanMargin =
          isActive && lineNetSale > 0 ? Number(((lineRawProfit / lineNetSale) * 100).toFixed(1)) : 0;

        manualPriceReduction += lineManualDisc;
        wholesaleCost += lineCost;

        return {
          id: it.id,
          productId: it.productId,
          productName: it.productNameSnapshot,
          sku: it.skuSnapshot,
          thumbStorageKey: it.product?.images?.[0]?.fileAsset?.storageKey || null,
          quantity: it.quantity,
          listUnitPrice: Number(listUnitPrice.toFixed(2)),
          billedUnitPrice: Number(billedUnitPrice.toFixed(2)),
          effectiveUnitSold: Number(effectiveUnitSold.toFixed(2)),
          unitCost: Number(unitCost.toFixed(2)),
          manualDiscount: Number(lineManualDisc.toFixed(2)),
          billDiscount: Number(lineBillDisc.toFixed(2)),
          totalDiscount: Number(lineTotalDisc.toFixed(2)),
          netSale: Number(lineNetSale.toFixed(2)),
          gstAmount: Number(lineGst.toFixed(2)),
          wholesaleCost: Number(lineCost.toFixed(2)),
          rawProfit: Number(lineRawProfit.toFixed(2)),
          cleanMarginPercent: lineCleanMargin,
        };
      });

      const netSale = Math.max(0, orderSub - billDiscount);
      const gstAmount = Number(o.taxAmount || 0);
      const shippingAmount = Number(o.shippingAmount || 0);
      const roundedCost = Number(wholesaleCost.toFixed(2));
      const roundedManualDisc = Number(manualPriceReduction.toFixed(2));
      const totalDiscountGiven = Number((roundedManualDisc + billDiscount).toFixed(2));
      const profit = isActive ? Number((netSale - roundedCost).toFixed(2)) : 0;
      const marginPercent =
        isActive && netSale > 0 ? Number(((profit / netSale) * 100).toFixed(1)) : 0;

      return {
        ...o,
        channel: isStorePos ? ('STORE' as const) : ('ONLINE' as const),
        paymentMode,
        manualPriceReduction: isActive ? roundedManualDisc : 0,
        billDiscount: isActive ? Number(billDiscount.toFixed(2)) : 0,
        totalDiscountGiven: isActive ? totalDiscountGiven : 0,
        netSale: isActive ? Number(netSale.toFixed(2)) : 0,
        gstAmount: isActive ? Number(gstAmount.toFixed(2)) : 0,
        shippingAmount: isActive ? Number(shippingAmount.toFixed(2)) : 0,
        wholesaleCost: isActive ? roundedCost : 0,
        profit,
        marginPercent,
        lineDetails,
      };
    });

    const activeOrders = decoratedOrders.filter(
      (o) => o.orderStatus !== OrderStatus.CANCELLED && o.orderStatus !== OrderStatus.REFUNDED,
    );
    const cancelledOrdersCount = decoratedOrders.length - activeOrders.length;

    const grossSales = activeOrders.reduce((s, o) => s + Number(o.totalAmount), 0);
    const netSalesExclTax = activeOrders.reduce((s, o) => s + o.netSale, 0);
    const totalGstCollected = activeOrders.reduce((s, o) => s + o.gstAmount, 0);
    const totalShippingCollected = activeOrders.reduce((s, o) => s + o.shippingAmount, 0);
    const totalManualDiscounts = activeOrders.reduce((s, o) => s + o.manualPriceReduction, 0);
    const totalBillDiscounts = activeOrders.reduce((s, o) => s + o.billDiscount, 0);
    const totalDiscountsGiven = totalManualDiscounts + totalBillDiscounts;
    const totalWholesaleCost = activeOrders.reduce((s, o) => s + o.wholesaleCost, 0);
    const totalProfit = Number((netSalesExclTax - totalWholesaleCost).toFixed(2));
    const profitMarginPercent =
      netSalesExclTax > 0 ? Number(((totalProfit / netSalesExclTax) * 100).toFixed(1)) : 0;
    const totalUnitsSold = activeOrders.reduce(
      (s, o) => s + o.lineDetails.reduce((ls, l) => ls + l.quantity, 0),
      0,
    );
    const paidRevenue = activeOrders
      .filter((o) => o.paymentStatus === PaymentStatus.PAID)
      .reduce((s, o) => s + Number(o.totalAmount), 0);

    const paymentModeBreakdown: Record<string, { count: number; totalInclGst: number; netExclGst: number }> = {};
    for (const o of activeOrders) {
      const mode = o.paymentMode;
      if (!paymentModeBreakdown[mode]) {
        paymentModeBreakdown[mode] = { count: 0, totalInclGst: 0, netExclGst: 0 };
      }
      paymentModeBreakdown[mode].count += 1;
      paymentModeBreakdown[mode].totalInclGst = Number(
        (paymentModeBreakdown[mode].totalInclGst + Number(o.totalAmount)).toFixed(2),
      );
      paymentModeBreakdown[mode].netExclGst = Number(
        (paymentModeBreakdown[mode].netExclGst + o.netSale).toFixed(2),
      );
    }

    const posList = activeOrders.filter((o) => o.channel === 'STORE');
    const onlineList = activeOrders.filter((o) => o.channel === 'ONLINE');

    // Pure per-product clean margin, raw profit, discounts, and separate GST breakdown
    const productMap = new Map<
      string,
      {
        productId: string;
        productName: string;
        sku: string;
        thumbStorageKey: string | null;
        unitCost: number;
        listPrice: number;
        unitsSold: number;
        onlineUnits: number;
        storeUnits: number;
        minSoldUnitPrice: number;
        maxSoldUnitPrice: number;
        manualDiscountGiven: number;
        billDiscountGiven: number;
        discountGiven: number;
        netRevenue: number;
        gstCollected: number;
        totalWholesaleCost: number;
      }
    >();

    for (const o of activeOrders) {
      const isStorePos = o.channel === 'STORE';
      for (const l of o.lineDetails) {
        const existing = productMap.get(l.productId);
        if (existing) {
          existing.unitsSold += l.quantity;
          if (isStorePos) existing.storeUnits += l.quantity;
          else existing.onlineUnits += l.quantity;
          existing.minSoldUnitPrice = Math.min(existing.minSoldUnitPrice, l.effectiveUnitSold);
          existing.maxSoldUnitPrice = Math.max(existing.maxSoldUnitPrice, l.effectiveUnitSold);
          existing.manualDiscountGiven += l.manualDiscount;
          existing.billDiscountGiven += l.billDiscount;
          existing.discountGiven += l.totalDiscount;
          existing.netRevenue += l.netSale;
          existing.gstCollected += l.gstAmount;
          existing.totalWholesaleCost += l.wholesaleCost;
        } else {
          productMap.set(l.productId, {
            productId: l.productId,
            productName: l.productName,
            sku: l.sku,
            thumbStorageKey: l.thumbStorageKey,
            unitCost: l.unitCost,
            listPrice: l.listUnitPrice,
            unitsSold: l.quantity,
            onlineUnits: isStorePos ? 0 : l.quantity,
            storeUnits: isStorePos ? l.quantity : 0,
            minSoldUnitPrice: l.effectiveUnitSold,
            maxSoldUnitPrice: l.effectiveUnitSold,
            manualDiscountGiven: l.manualDiscount,
            billDiscountGiven: l.billDiscount,
            discountGiven: l.totalDiscount,
            netRevenue: l.netSale,
            gstCollected: l.gstAmount,
            totalWholesaleCost: l.wholesaleCost,
          });
        }
      }
    }

    const productMargins = Array.from(productMap.values())
      .map((p) => {
        const netRevenue = Number(p.netRevenue.toFixed(2));
        const gstCollected = Number(p.gstCollected.toFixed(2));
        const totalWholesaleCost = Number(p.totalWholesaleCost.toFixed(2));
        const manualDiscountGiven = Number(p.manualDiscountGiven.toFixed(2));
        const billDiscountGiven = Number(p.billDiscountGiven.toFixed(2));
        const discountGiven = Number(p.discountGiven.toFixed(2));
        const totalProfit = Number((netRevenue - totalWholesaleCost).toFixed(2));
        const avgSoldPrice = p.unitsSold > 0 ? Number((netRevenue / p.unitsSold).toFixed(2)) : 0;
        const avgProfitPerUnit = p.unitsSold > 0 ? Number((totalProfit / p.unitsSold).toFixed(2)) : 0;
        const marginPercent = netRevenue > 0 ? Number(((totalProfit / netRevenue) * 100).toFixed(1)) : 0;
        const roiPercent = totalWholesaleCost > 0 ? Number(((totalProfit / totalWholesaleCost) * 100).toFixed(1)) : 0;
        const channelLabel =
          p.onlineUnits > 0 && p.storeUnits > 0
            ? 'Online & Store'
            : p.storeUnits > 0
              ? 'Store'
              : 'Online';
        return {
          productId: p.productId,
          productName: p.productName,
          sku: p.sku,
          thumbStorageKey: p.thumbStorageKey,
          unitCost: p.unitCost,
          listPrice: p.listPrice,
          unitsSold: p.unitsSold,
          onlineUnits: p.onlineUnits,
          storeUnits: p.storeUnits,
          channelLabel,
          minSoldUnitPrice: Number(p.minSoldUnitPrice.toFixed(2)),
          maxSoldUnitPrice: Number(p.maxSoldUnitPrice.toFixed(2)),
          avgSoldPrice,
          manualDiscountGiven,
          billDiscountGiven,
          discountGiven,
          netRevenue,
          gstCollected,
          totalPaidInclGst: Number((netRevenue + gstCollected).toFixed(2)),
          totalWholesaleCost,
          totalProfit,
          avgProfitPerUnit,
          marginPercent,
          roiPercent,
        };
      })
      .sort((a, b) => b.totalProfit - a.totalProfit);

    return {
      channel: channel || 'ALL',
      orderCount: decoratedOrders.length,
      activeOrderCount: activeOrders.length,
      cancelledOrdersCount,
      totalUnitsSold,
      grossSales: Number(grossSales.toFixed(2)),
      netSalesExclTax: Number(netSalesExclTax.toFixed(2)),
      totalGstCollected: Number(totalGstCollected.toFixed(2)),
      totalShippingCollected: Number(totalShippingCollected.toFixed(2)),
      totalManualDiscounts: Number(totalManualDiscounts.toFixed(2)),
      totalBillDiscounts: Number(totalBillDiscounts.toFixed(2)),
      totalDiscountsGiven: Number(totalDiscountsGiven.toFixed(2)),
      totalWholesaleCost: Number(totalWholesaleCost.toFixed(2)),
      totalProfit,
      profitMarginPercent,
      paidRevenue: Number(paidRevenue.toFixed(2)),
      paymentModeBreakdown,
      channelSplit: {
        onlineOrders: onlineList.length,
        onlineSales: Number(onlineList.reduce((s, o) => s + Number(o.totalAmount), 0).toFixed(2)),
        onlineNetSales: Number(onlineList.reduce((s, o) => s + o.netSale, 0).toFixed(2)),
        onlineGst: Number(onlineList.reduce((s, o) => s + o.gstAmount, 0).toFixed(2)),
        onlineProfit: Number(onlineList.reduce((s, o) => s + o.profit, 0).toFixed(2)),
        posOrders: posList.length,
        posSales: Number(posList.reduce((s, o) => s + Number(o.totalAmount), 0).toFixed(2)),
        posNetSales: Number(posList.reduce((s, o) => s + o.netSale, 0).toFixed(2)),
        posGst: Number(posList.reduce((s, o) => s + o.gstAmount, 0).toFixed(2)),
        posProfit: Number(posList.reduce((s, o) => s + o.profit, 0).toFixed(2)),
      },
      productMargins,
      orders: decoratedOrders,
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
