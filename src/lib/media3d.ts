/**
 * Client-side media processors for converting seller 2D candle photos and short
 * phone videos into Firestore-friendly WebP textures and 360° spin frames.
 */

export async function compressPhotoToWebP(
  source: File | string,
  maxDim = 640,
  quality = 0.72,
): Promise<string> {
  const srcUrl =
    typeof source === 'string'
      ? source
      : await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = (ev) => resolve(String(ev.target?.result || ''));
          reader.onerror = () => reject(new Error('Could not read file'));
          reader.readAsDataURL(source);
        });

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      let w = img.width;
      let h = img.height;
      if (w > maxDim || h > maxDim) {
        if (w >= h) {
          h = Math.round((h * maxDim) / w);
          w = maxDim;
        } else {
          w = Math.round((w * maxDim) / h);
          h = maxDim;
        }
      }
      canvas.width = Math.max(1, w);
      canvas.height = Math.max(1, h);
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Canvas unavailable'));
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/webp', quality));
    };
    img.onerror = () => reject(new Error('Invalid image file'));
    img.src = srcUrl;
  });
}

export function estimateDataUrlsKB(urls: string[]): number {
  const bytes = urls.reduce((sum, u) => sum + u.length, 0);
  return Math.round(bytes / 1024);
}

/**
 * Samples evenly spaced frames from a short phone video to create a real
 * drag-to-rotate 360° product turntable that stays comfortably under Firestore's
 * 1 MiB document size limit.
 */
export async function extractSpinFramesFromVideo(
  file: File,
  frameCount = 14,
  onProgress?: (pct: number) => void,
): Promise<{ frames: string[]; totalKB: number }> {
  const objectUrl = URL.createObjectURL(file);

  try {
    const video = document.createElement('video');
    video.src = objectUrl;
    video.muted = true;
    video.playsInline = true;
    video.crossOrigin = 'anonymous';
    video.preload = 'auto';

    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error('Video load timed out')), 12000);
      video.onloadedmetadata = () => {
        window.clearTimeout(timer);
        if (!video.duration || !Number.isFinite(video.duration)) {
          reject(new Error('Invalid video duration'));
          return;
        }
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error('Could not decode video. Please use MP4 or WebM.'));
      };
    });

    const capturePass = async (maxWidth: number, quality: number): Promise<string[]> => {
      const aspect = video.videoHeight > 0 ? video.videoHeight / video.videoWidth : 0.75;
      const w = Math.min(maxWidth, Math.max(240, video.videoWidth));
      const h = Math.round(w * aspect);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');

      const frames: string[] = [];
      const duration = Math.max(0.4, video.duration);

      for (let i = 0; i < frameCount; i++) {
        const targetTime = Math.min(
          duration - 0.05,
          Math.max(0, (i / frameCount) * duration),
        );
        await new Promise<void>((resolve, reject) => {
          const timer = window.setTimeout(() => resolve(), 3000);
          video.onseeked = () => {
            window.clearTimeout(timer);
            resolve();
          };
          video.onerror = () => {
            window.clearTimeout(timer);
            reject(new Error('Frame extraction failed'));
          };
          video.currentTime = targetTime;
        });

        ctx.drawImage(video, 0, 0, w, h);
        frames.push(canvas.toDataURL('image/webp', quality));
        onProgress?.(Math.round(((i + 1) / frameCount) * 100));
      }
      return frames;
    };

    // First pass: crisp 420px WebP
    let frames = await capturePass(420, 0.56);
    let totalKB = estimateDataUrlsKB(frames);

    // If too heavy for a single Firestore document (~780 KB safe budget), re-encode smaller
    if (totalKB > 760) {
      onProgress?.(0);
      frames = await capturePass(320, 0.45);
      totalKB = estimateDataUrlsKB(frames);
    }

    return { frames, totalKB };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
