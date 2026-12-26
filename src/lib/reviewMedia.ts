import type { OrderLineItem, OrderRecord, Product, ProductReview, ReviewStats } from '../types/store';

export const MAX_REVIEW_IMAGES = 5;
export const MAX_REVIEW_IMAGE_BYTES = 3 * 1024 * 1024; // 3 MB per uploaded file
const TARGET_TOTAL_KB = 760; // Stay comfortably under Firestore's 1 MiB document cap

function loadImageFromDataUrl(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image.'));
    img.src = dataUrl;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

export function estimateDataUrlsKB(urls: string[]): number {
  return Math.round(urls.reduce((sum, u) => sum + u.length * 0.75, 0) / 1024);
}

/**
 * Accepts up to 5 phone camera images (each <= 3 MB) and compresses them into crisp
 * WebP data URLs so all photos fit safely inside one Firestore review document.
 */
export async function compressReviewImages(
  files: File[],
  existing: string[],
): Promise<{ images: string[]; skippedCount: number; errorMsg?: string }> {
  const remainingSlots = Math.max(0, MAX_REVIEW_IMAGES - existing.length);
  if (remainingSlots <= 0) {
    return {
      images: existing,
      skippedCount: files.length,
      errorMsg: `Maximum ${MAX_REVIEW_IMAGES} photos allowed per review.`,
    };
  }

  const validFiles: File[] = [];
  let errorMsg: string | undefined;
  let skippedCount = 0;

  for (const file of files) {
    if (!file.type.startsWith('image/')) {
      skippedCount += 1;
      errorMsg = 'Only image files (JPG, PNG, WebP) are allowed.';
      continue;
    }
    if (file.size > MAX_REVIEW_IMAGE_BYTES) {
      skippedCount += 1;
      errorMsg = `"${file.name}" is larger than 3 MB. Please choose a photo under 3 MB.`;
      continue;
    }
    if (validFiles.length < remainingSlots) {
      validFiles.push(file);
    } else {
      skippedCount += 1;
    }
  }

  if (validFiles.length === 0) {
    return { images: existing, skippedCount, errorMsg };
  }

  const totalCount = existing.length + validFiles.length;
  const maxDim = totalCount >= 4 ? 640 : 760;
  const quality = totalCount >= 4 ? 0.6 : 0.68;

  const encodeBatch = async (dim: number, q: number): Promise<string[]> => {
    const out: string[] = [];
    for (const file of validFiles) {
      const rawUrl = await readFileAsDataUrl(file);
      const img = await loadImageFromDataUrl(rawUrl);
      const scale = Math.min(1, dim / Math.max(img.width, img.height, 1));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.drawImage(img, 0, 0, w, h);
      let webp = canvas.toDataURL('image/webp', q);
      if (!webp.startsWith('data:image/webp')) {
        webp = canvas.toDataURL('image/jpeg', q);
      }
      out.push(webp);
    }
    return out;
  };

  let encoded = await encodeBatch(maxDim, quality);
  let combined = [...existing, ...encoded];

  // Second pass compression if total payload approaches Firestore's 1 MiB document limit
  if (estimateDataUrlsKB(combined) > TARGET_TOTAL_KB) {
    encoded = await encodeBatch(500, 0.48);
    combined = [...existing, ...encoded];
  }

  return { images: combined.slice(0, MAX_REVIEW_IMAGES), skippedCount, errorMsg };
}

export function computeReviewStats(reviews: ProductReview[]): ReviewStats {
  const breakdown: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  if (reviews.length === 0) {
    return { average: 0, count: 0, breakdown };
  }
  let sum = 0;
  for (const r of reviews) {
    const clamped = Math.max(1, Math.min(5, Math.round(Number(r.rating) || 0))) as 1 | 2 | 3 | 4 | 5;
    breakdown[clamped] += 1;
    sum += clamped;
  }
  return {
    average: Number((sum / reviews.length).toFixed(1)),
    count: reviews.length,
    breakdown,
  };
}

/**
 * Privacy-safe reviewer display name (shows first name + last initial, never phone or email).
 */
export function formatReviewerName(fullName?: string): string {
  const parts = (fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Verified Buyer';
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

/**
 * Resolves reviewable products from an order.
 * Uses structured orderItems for new orders, and smartly matches product names for older orders.
 */
export function resolveOrderProductsForReview(
  order: OrderRecord,
  catalog: Product[],
): { prodId: string; name: string; label?: string; image?: string }[] {
  if (Array.isArray(order.orderItems) && order.orderItems.length > 0) {
    const seen = new Set<string>();
    const out: { prodId: string; name: string; label?: string; image?: string }[] = [];
    for (const item of order.orderItems as OrderLineItem[]) {
      if (!item.prodId || seen.has(item.prodId)) continue;
      seen.add(item.prodId);
      const found = catalog.find((p) => p.id === item.prodId);
      out.push({
        prodId: item.prodId,
        name: item.name || found?.name || 'Candle',
        label: item.label,
        image: found?.images?.[0],
      });
    }
    return out;
  }

  // Legacy fallback: match catalog product names inside order.items string
  const hay = (order.items || '').toLowerCase();
  const matched = catalog.filter((p) => p.name && hay.includes(p.name.toLowerCase()));
  if (matched.length > 0) {
    return matched.map((p) => ({
      prodId: p.id,
      name: p.name,
      image: p.images?.[0],
    }));
  }
  return [];
}
