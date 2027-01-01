export interface WhatsAppBillPayload {
  storeName: string;
  orderNumber: string;
  channel?: string;
  customerName?: string;
  customerPhone?: string;
  currency?: string;
  createdAt?: string | Date;
  orderStatus?: string;
  paymentStatus?: string;
  trackingNumber?: string;
  shippingCarrier?: string;
  subtotal?: number | string;
  discountAmount?: number | string;
  taxAmount?: number | string;
  totalAmount: number | string;
  items?: Array<{
    productNameSnapshot?: string;
    name?: string;
    skuSnapshot?: string;
    quantity: number;
    unitPrice?: number | string;
    totalAmount?: number | string;
    lineTotal?: number | string;
  }>;
}

function currencySymbol(currency?: string): string {
  const code = (currency || 'INR').toUpperCase();
  if (code === 'INR') return '₹';
  if (code === 'USD') return '$';
  if (code === 'EUR') return '€';
  if (code === 'GBP') return '£';
  return `${code} `;
}

function formatAmount(value: number | string | undefined, currency?: string): string {
  const n = Number(value || 0);
  return `${currencySymbol(currency)}${n.toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export function normalizeWhatsAppPhone(raw?: string): string {
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  return digits;
}

export function buildWhatsAppBillUrl(payload: WhatsAppBillPayload): string {
  const lines: string[] = [];
  const store = payload.storeName || 'PIVEXA Store';
  const cur = payload.currency || 'INR';
  const isOnline = payload.channel === 'ONLINE' || !String(payload.orderNumber || '').startsWith('POS-');

  lines.push(`*${store}*`);
  lines.push(`${isOnline ? 'Order Summary' : 'Store Bill'} *#${payload.orderNumber}*`);
  if (payload.createdAt) {
    const d = new Date(payload.createdAt);
    if (!Number.isNaN(d.getTime())) {
      lines.push(`Date: ${d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}`);
    }
  }
  if (payload.customerName) {
    lines.push(`Customer: ${payload.customerName}`);
  }
  lines.push('');

  if (payload.items && payload.items.length > 0) {
    lines.push('*Items:*');
    for (const item of payload.items) {
      const name = item.productNameSnapshot || item.name || 'Item';
      const lineTotal =
        item.totalAmount ?? item.lineTotal ?? Number(item.unitPrice || 0) * Number(item.quantity || 1);
      lines.push(`• ${name} × ${item.quantity} — ${formatAmount(lineTotal, cur)}`);
    }
    lines.push('');
  }

  if (payload.subtotal != null) {
    lines.push(`Subtotal: ${formatAmount(payload.subtotal, cur)}`);
  }
  if (Number(payload.discountAmount || 0) > 0) {
    lines.push(`Discount: -${formatAmount(payload.discountAmount, cur)}`);
  }
  if (Number(payload.taxAmount || 0) > 0) {
    lines.push(`Tax (GST): ${formatAmount(payload.taxAmount, cur)}`);
  }
  lines.push(`*Grand Total: ${formatAmount(payload.totalAmount, cur)}*`);

  const statusParts = [
    payload.paymentStatus ? `Payment: ${payload.paymentStatus}` : '',
    payload.orderStatus ? `Status: ${payload.orderStatus}` : '',
  ].filter(Boolean);
  if (statusParts.length > 0) {
    lines.push(statusParts.join(' | '));
  }
  if (payload.trackingNumber) {
    lines.push(
      `Courier: ${payload.shippingCarrier || 'Dispatch'} · Tracking: ${payload.trackingNumber}`,
    );
  }
  lines.push('');
  lines.push(`Thank you for shopping with *${store}*!`);

  const phone = normalizeWhatsAppPhone(payload.customerPhone);
  const text = encodeURIComponent(lines.join('\n'));
  return phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
}

export function openWhatsAppBill(payload: WhatsAppBillPayload): void {
  if (typeof window === 'undefined') return;
  const url = buildWhatsAppBillUrl(payload);
  window.open(url, '_blank', 'noopener,noreferrer');
}
