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

export function resolveStoreMediaUrl(url?: string | null): string | null {
  if (!url || !url.trim()) return null;
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const apiOrigin = environment.apiBaseUrl.replace(/\/api\/v1\/?$/, '');
  if (trimmed.startsWith('/uploads/')) return `${apiOrigin}${trimmed}`;
  if (trimmed.startsWith('tenants/')) return `${apiOrigin}/uploads/${trimmed}`;
  return trimmed;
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

const COLOUR_MAP: Record<string, string> = {
  red: '#dc2626',
  crimson: '#be123c',
  maroon: '#7f1d1d',
  burgundy: '#881337',
  blue: '#2563eb',
  indigo: '#312e81',
  navy: '#1e3a8a',
  sky: '#0284c7',
  teal: '#0d9488',
  green: '#16a34a',
  emerald: '#059669',
  olive: '#65a30d',
  yellow: '#eab308',
  gold: '#d97706',
  mustard: '#ca8a04',
  orange: '#ea580c',
  pink: '#ec4899',
  rose: '#e11d48',
  purple: '#7c3aed',
  lavender: '#a78bfa',
  white: '#ffffff',
  ivory: '#f5f0e6',
  cream: '#fef3c7',
  beige: '#d6c7b2',
  tan: '#b45309',
  brown: '#78350f',
  black: '#0f172a',
  grey: '#64748b',
  gray: '#64748b',
  silver: '#cbd5e1',
};

export function colourHex(name?: string | null): string {
  if (!name) return '#94a3b8';
  const clean = name.trim().toLowerCase();
  if (clean.startsWith('#') && (clean.length === 4 || clean.length === 7)) return clean;
  for (const [key, hex] of Object.entries(COLOUR_MAP)) {
    if (clean.includes(key)) return hex;
  }
  return '#64748b';
}

export function uniqueProductColours(product: any): string[] {
  const vars = Array.isArray(product?.variants) ? product.variants : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of vars) {
    const c = (v?.colour || '').trim();
    if (c && !seen.has(c.toLowerCase())) {
      seen.add(c.toLowerCase());
      out.push(c);
    }
  }
  return out;
}
