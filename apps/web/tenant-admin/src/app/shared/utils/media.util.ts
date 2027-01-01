import { environment } from '../../../environments/environment';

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
  turquoise: '#14b8a6',
  green: '#16a34a',
  emerald: '#059669',
  olive: '#65a30d',
  mint: '#34d399',
  yellow: '#eab308',
  gold: '#d97706',
  mustard: '#ca8a04',
  orange: '#ea580c',
  coral: '#f97316',
  pink: '#ec4899',
  rose: '#e11d48',
  peach: '#fb923c',
  magenta: '#c026d3',
  purple: '#7c3aed',
  violet: '#6d28d9',
  lavender: '#a78bfa',
  white: '#ffffff',
  ivory: '#f5f0e6',
  cream: '#fef3c7',
  beige: '#d6c7b2',
  tan: '#b45309',
  brown: '#78350f',
  black: '#0f172a',
  charcoal: '#334155',
  grey: '#64748b',
  gray: '#64748b',
  silver: '#cbd5e1',
};

export const PRESET_COLOURS = [
  'Black',
  'White',
  'Ivory',
  'Indigo',
  'Navy',
  'Crimson',
  'Maroon',
  'Emerald',
  'Gold',
  'Pink',
  'Purple',
  'Beige',
  'Tan',
  'Grey',
];

export function resolveProductThumb(product: any): string | null {
  const key = product?.images?.[0]?.fileAsset?.storageKey;
  if (!key) return null;
  const origin = environment.apiBaseUrl.replace(/\/api\/v1\/?$/, '');
  return `${origin}/uploads/${key}`;
}

export function resolveAssetUrl(storageKey?: string | null): string | null {
  if (!storageKey || !storageKey.trim()) return null;
  const trimmed = storageKey.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const origin = environment.apiBaseUrl.replace(/\/api\/v1\/?$/, '');
  if (trimmed.startsWith('/uploads/')) return `${origin}${trimmed}`;
  return `${origin}/uploads/${trimmed}`;
}

export function colourHex(name?: string | null): string {
  if (!name) return '#94a3b8';
  const clean = name.trim().toLowerCase();
  if (clean.startsWith('#') && (clean.length === 4 || clean.length === 7)) return clean;
  for (const [key, hex] of Object.entries(COLOUR_MAP)) {
    if (clean.includes(key)) return hex;
  }
  return '#64748b';
}

const DIRECT_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

/**
 * Reads an image file for upload and automatically converts AVIF / other browser-decodable
 * formats to clean JPEG via HTML5 canvas so backend magic-byte validation always succeeds.
 */
export async function prepareImageForUpload(
  file: File,
): Promise<{ originalName: string; mimeType: string; base64Content: string; previewDataUrl: string }> {
  if (DIRECT_MIMES.has(file.type)) {
    const dataUrl = await readAsDataUrl(file);
    return {
      originalName: file.name,
      mimeType: file.type,
      base64Content: dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl,
      previewDataUrl: dataUrl,
    };
  }

  // Convert .avif / .gif / .bmp / unknown image types to JPEG via canvas
  const objUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objUrl);
    const canvas = document.createElement('canvas');
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas not supported');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const jpegUrl = canvas.toDataURL('image/jpeg', 0.9);
    const safeName = file.name.replace(/\.[^.]+$/, '') + '.jpg';
    return {
      originalName: safeName,
      mimeType: 'image/jpeg',
      base64Content: jpegUrl.split(',')[1],
      previewDataUrl: jpegUrl,
    };
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image file.'));
    img.src = src;
  });
}
