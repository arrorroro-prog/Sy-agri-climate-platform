export interface CompressedImageResult {
  dataUrl: string;
  sizeKb: number;
  width: number;
  height: number;
}

const TARGET_MAX_BYTES = 195 * 1024; // Strictly under 200 KB binary payload

function estimateBase64Bytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const base64 = dataUrl.slice(commaIdx + 1);
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('INVALID_IMAGE'));
    };
    img.src = objectUrl;
  });
}

/**
 * Compresses an uploaded product photo in the browser using Canvas
 * until the resulting JPEG Data URL binary payload is strictly under 200 KB
 * while keeping crisp visual clarity for market cards and admin thumbnails.
 */
export async function compressMarketImage(file: File): Promise<CompressedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('UNSUPPORTED_TYPE');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('FILE_TOO_LARGE');
  }

  const img = await loadImageFromFile(file);
  const maxDimensions = [1024, 800, 640, 480, 360];
  const qualities = [0.82, 0.72, 0.62, 0.52, 0.42];

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('CANVAS_UNAVAILABLE');
  }

  let bestDataUrl = '';
  let bestWidth = img.naturalWidth;
  let bestHeight = img.naturalHeight;
  let bestBytes = Number.POSITIVE_INFINITY;

  for (const maxDim of maxDimensions) {
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
    const targetH = Math.max(1, Math.round(img.naturalHeight * scale));

    canvas.width = targetW;
    canvas.height = targetH;
    // White background so transparent PNGs compress cleanly to JPEG
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    for (const q of qualities) {
      const candidate = canvas.toDataURL('image/jpeg', q);
      const bytes = estimateBase64Bytes(candidate);
      bestDataUrl = candidate;
      bestWidth = targetW;
      bestHeight = targetH;
      bestBytes = bytes;
      if (bytes <= TARGET_MAX_BYTES) {
        return {
          dataUrl: candidate,
          sizeKb: Math.max(1, Math.round(bytes / 1024)),
          width: targetW,
          height: targetH,
        };
      }
    }
  }

  // Final hard safety cap fallback at 280px
  const fallbackScale = Math.min(1, 280 / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const fw = Math.max(1, Math.round(img.naturalWidth * fallbackScale));
  const fh = Math.max(1, Math.round(img.naturalHeight * fallbackScale));
  canvas.width = fw;
  canvas.height = fh;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, fw, fh);
  ctx.drawImage(img, 0, 0, fw, fh);
  const fallbackUrl = canvas.toDataURL('image/jpeg', 0.38);
  const fallbackBytes = estimateBase64Bytes(fallbackUrl);

  if (fallbackBytes < bestBytes) {
    bestDataUrl = fallbackUrl;
    bestBytes = fallbackBytes;
    bestWidth = fw;
    bestHeight = fh;
  }

  if (bestBytes > TARGET_MAX_BYTES) {
    throw new Error('COMPRESS_LIMIT_EXCEEDED');
  }

  return {
    dataUrl: bestDataUrl,
    sizeKb: Math.max(1, Math.round(bestBytes / 1024)),
    width: bestWidth,
    height: bestHeight,
  };
}

/**
 * Strips non-digit characters and normalizes Syrian local numbers (09xxxxxxxx)
 * into international WhatsApp digits format (9639xxxxxxxx).
 */
export function normalizeWhatsAppDigits(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.startsWith('963')) return digits;
  if (digits.startsWith('09') && digits.length === 10) {
    return `963${digits.slice(1)}`;
  }
  if (digits.startsWith('9') && digits.length === 9) {
    return `963${digits}`;
  }
  return digits;
}

export function buildWhatsAppUrl(rawPhone: string, message: string): string | null {
  const digits = normalizeWhatsAppDigits(rawPhone);
  if (digits.length < 8 || digits.length > 15) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
