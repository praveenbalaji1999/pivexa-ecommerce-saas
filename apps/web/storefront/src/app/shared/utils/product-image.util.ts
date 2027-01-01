import { environment } from '../../../environments/environment';

const KNOWN_STUDIO_SKUS = new Set([
  'PVX-LIN-001',
  'PVX-KUR-002',
  'PVX-DEN-003',
  'PVX-ANA-004',
  'PVX-BAG-005',
  'PVX-STO-006',
]);

export function resolveProductImage(product: any): string {
  const uploaded = product?.images?.[0]?.fileAsset?.storageKey;
  if (uploaded) {
    const apiOrigin = environment.apiBaseUrl.replace(/\/api\/v1\/?$/, '');
    return `${apiOrigin}/uploads/${uploaded}`;
  }
  const sku = String(product?.sku || '').toUpperCase();
  if (KNOWN_STUDIO_SKUS.has(sku)) {
    return `/images/${sku}.jpg`;
  }
  return '/images/hero-banner.jpg';
}

export function discountPercent(sellingPrice: number | string, discountPrice?: number | string | null): number {
  const sp = Number(sellingPrice || 0);
  const dp = Number(discountPrice || 0);
  if (!dp || dp >= sp || sp <= 0) return 0;
  return Math.round(((sp - dp) / sp) * 100);
}

export function getAvailableStock(product: any, variantId?: string | null): number {
  if (!product) return 0;
  if (variantId && Array.isArray(product.variants)) {
    const v = product.variants.find((item: any) => item.id === variantId);
    if (v && typeof v.availableStock === 'number') return v.availableStock;
  }
  if (!variantId && typeof product.availableStock === 'number') {
    return product.availableStock;
  }
  const balances = Array.isArray(product.inventoryBalances) ? product.inventoryBalances : [];
  if (variantId) {
    const row = balances.find((b: any) => b.variantId === variantId);
    return row ? Math.max(0, Number(row.onHandQty || 0) - Number(row.reservedQty || 0)) : 0;
  }
  return balances.reduce(
    (sum: number, b: any) => sum + Math.max(0, Number(b.onHandQty || 0) - Number(b.reservedQty || 0)),
    0,
  );
}

export function isProductOutOfStock(product: any, variantId?: string | null): boolean {
  return getAvailableStock(product, variantId) <= 0;
}
