/**
 * Browser Image Compressor & Format Converter (PNG / JPEG / WebP).
 * Pure-JS calculation/validation helpers + HTML5 Canvas API local processor.
 */

export const SUPPORTED_OUTPUT_FORMATS = [
  { mime: 'image/webp', label: 'WebP (Best compression)', ext: 'webp', lossy: true },
  { mime: 'image/jpeg', label: 'JPEG (Photos)', ext: 'jpg', lossy: true },
  { mime: 'image/png', label: 'PNG (Lossless / Transparency)', ext: 'png', lossy: false }
];

const MIME_TO_EXT = {
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/png': 'png'
};

/**
 * Format byte sizes into readable KB / MB strings.
 */
export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const units = ['KB', 'MB', 'GB'];
  let val = bytes / 1024;
  let unitIdx = 0;
  while (val >= 1024 && unitIdx < units.length - 1) {
    val /= 1024;
    unitIdx++;
  }
  return `${val.toFixed(val >= 100 ? 0 : 2)} ${units[unitIdx]}`;
}

/**
 * Clamp image dimensions while optionally preserving aspect ratio and never upscaling.
 */
export function clampDimensions({
  width,
  height,
  maxWidth = null,
  maxHeight = null,
  keepAspectRatio = true
}) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error('Source width and height must be positive numbers.');
  }

  const limitW = maxWidth !== null && maxWidth !== '' && Number(maxWidth) > 0 ? Number(maxWidth) : width;
  const limitH = maxHeight !== null && maxHeight !== '' && Number(maxHeight) > 0 ? Number(maxHeight) : height;

  if (!keepAspectRatio) {
    const outW = Math.max(1, Math.round(Math.min(width, limitW)));
    const outH = Math.max(1, Math.round(Math.min(height, limitH)));
    return { width: outW, height: outH, resized: outW !== width || outH !== height };
  }

  const ratio = Math.min(1, limitW / width, limitH / height);
  const outW = Math.max(1, Math.round(width * ratio));
  const outH = Math.max(1, Math.round(height * ratio));

  return {
    width: outW,
    height: outH,
    resized: outW !== width || outH !== height
  };
}

/**
 * Compute byte and percentage savings between original and optimized image sizes.
 */
export function calculateSavings(originalBytes, optimizedBytes) {
  if (!Number.isFinite(originalBytes) || originalBytes < 0 || !Number.isFinite(optimizedBytes) || optimizedBytes < 0) {
    throw new Error('Byte sizes must be non-negative numbers.');
  }

  const diffBytes = originalBytes - optimizedBytes;
  const percentSaved = originalBytes > 0 ? Number(((diffBytes / originalBytes) * 100).toFixed(1)) : 0;

  return {
    originalBytes,
    optimizedBytes,
    savedBytes: diffBytes,
    percentSaved,
    isSmaller: optimizedBytes < originalBytes,
    originalFormatted: formatBytes(originalBytes),
    optimizedFormatted: formatBytes(optimizedBytes),
    savedFormatted: formatBytes(Math.abs(diffBytes))
  };
}

/**
 * Build a clean output filename with the target format extension.
 */
export function buildOutputFilename(originalName, targetMime = 'image/webp') {
  const ext = MIME_TO_EXT[targetMime];
  if (!ext) {
    throw new Error(`Unsupported target MIME type: ${targetMime}`);
  }
  const base = String(originalName || 'image')
    .replace(/^.*[\\/]/, '')
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'image';

  return `${base}-optimized.${ext}`;
}

/**
 * Validate and normalize optimization options.
 */
export function validateOptimizationOptions({
  targetMime = 'image/webp',
  quality = 0.82,
  maxWidth = null,
  maxHeight = null,
  keepAspectRatio = true,
  backgroundColor = '#ffffff'
} = {}) {
  if (!MIME_TO_EXT[targetMime]) {
    throw new Error(`Unsupported output format: ${targetMime}`);
  }
  const q = Number(quality);
  if (!Number.isFinite(q) || q < 0.1 || q > 1) {
    throw new Error('Quality must be between 0.1 and 1.0.');
  }

  const parsedMaxW = maxWidth === null || maxWidth === '' ? null : Number(maxWidth);
  const parsedMaxH = maxHeight === null || maxHeight === '' ? null : Number(maxHeight);

  if (parsedMaxW !== null && (!Number.isFinite(parsedMaxW) || parsedMaxW < 16 || parsedMaxW > 16000)) {
    throw new Error('Max width must be between 16 and 16000 pixels.');
  }
  if (parsedMaxH !== null && (!Number.isFinite(parsedMaxH) || parsedMaxH < 16 || parsedMaxH > 16000)) {
    throw new Error('Max height must be between 16 and 16000 pixels.');
  }

  return {
    targetMime,
    quality: Number(q.toFixed(2)),
    maxWidth: parsedMaxW,
    maxHeight: parsedMaxH,
    keepAspectRatio: Boolean(keepAspectRatio),
    backgroundColor: String(backgroundColor || '#ffffff')
  };
}

/**
 * Browser-only: Compress and/or convert an image File locally using HTML5 Canvas API.
 */
export async function optimizeImageFile(file, rawOptions = {}) {
  if (typeof document === 'undefined') {
    throw new Error('optimizeImageFile requires a browser environment with HTML5 Canvas.');
  }
  const options = validateOptimizationOptions(rawOptions);
  const bitmap = await loadImageSource(file);

  const originalWidth = bitmap.width;
  const originalHeight = bitmap.height;
  const target = clampDimensions({
    width: originalWidth,
    height: originalHeight,
    maxWidth: options.maxWidth,
    maxHeight: options.maxHeight,
    keepAspectRatio: options.keepAspectRatio
  });

  const canvas = document.createElement('canvas');
  canvas.width = target.width;
  canvas.height = target.height;
  const ctx = canvas.getContext('2d');

  if (options.targetMime === 'image/jpeg') {
    ctx.fillStyle = options.backgroundColor;
    ctx.fillRect(0, 0, target.width, target.height);
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap.drawable, 0, 0, target.width, target.height);

  if (bitmap.cleanup) bitmap.cleanup();

  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (!result) reject(new Error('Browser failed to encode the output image.'));
        else resolve(result);
      },
      options.targetMime,
      options.targetMime === 'image/png' ? undefined : options.quality
    );
  });

  return {
    blob,
    mime: blob.type || options.targetMime,
    filename: buildOutputFilename(file.name, options.targetMime),
    originalWidth,
    originalHeight,
    width: target.width,
    height: target.height,
    resized: target.resized,
    savings: calculateSavings(file.size, blob.size)
  };
}

function loadImageSource(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        drawable: img,
        width: img.naturalWidth,
        height: img.naturalHeight,
        cleanup: () => URL.revokeObjectURL(objectUrl)
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not decode image file. Please select a valid PNG, JPEG, WebP, or GIF.'));
    };
    img.src = objectUrl;
  });
}
