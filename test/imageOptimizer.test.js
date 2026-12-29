import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatBytes,
  clampDimensions,
  calculateSavings,
  buildOutputFilename,
  validateOptimizationOptions
} from '../src/tools/imageOptimizer.js';

test('formatBytes formats bytes, KB, and MB cleanly', () => {
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.00 KB');
  assert.equal(formatBytes(1024 * 1024 * 1.5), '1.50 MB');
});

test('clampDimensions preserves aspect ratio and never upscales', () => {
  const down = clampDimensions({ width: 4000, height: 2000, maxWidth: 1000, maxHeight: 1000 });
  assert.deepEqual(down, { width: 1000, height: 500, resized: true });

  const noUpscale = clampDimensions({ width: 400, height: 300, maxWidth: 1920, maxHeight: 1080 });
  assert.deepEqual(noUpscale, { width: 400, height: 300, resized: false });

  const freeResize = clampDimensions({
    width: 1000,
    height: 1000,
    maxWidth: 800,
    maxHeight: 400,
    keepAspectRatio: false
  });
  assert.deepEqual(freeResize, { width: 800, height: 400, resized: true });

  assert.throws(() => clampDimensions({ width: 0, height: 100 }), /positive numbers/i);
});

test('calculateSavings computes accurate reduction and larger-file alerts', () => {
  const smaller = calculateSavings(100000, 35000);
  assert.equal(smaller.isSmaller, true);
  assert.equal(smaller.savedBytes, 65000);
  assert.equal(smaller.percentSaved, 65);

  const larger = calculateSavings(10000, 12500);
  assert.equal(larger.isSmaller, false);
  assert.equal(larger.savedBytes, -2500);
  assert.equal(larger.percentSaved, -25);
});

test('buildOutputFilename strips unsafe chars and sets target format extension', () => {
  assert.equal(buildOutputFilename('My Photo (Final).PNG', 'image/webp'), 'My-Photo-Final-optimized.webp');
  assert.equal(buildOutputFilename('banner.webp', 'image/jpeg'), 'banner-optimized.jpg');
  assert.equal(buildOutputFilename('icon.jpg', 'image/png'), 'icon-optimized.png');
  assert.throws(() => buildOutputFilename('a.png', 'image/bmp'), /Unsupported target MIME/i);
});

test('validateOptimizationOptions validates MIME, quality, and max dimensions', () => {
  const valid = validateOptimizationOptions({ targetMime: 'image/webp', quality: 0.8, maxWidth: 1200 });
  assert.equal(valid.targetMime, 'image/webp');
  assert.equal(valid.quality, 0.8);
  assert.equal(valid.maxWidth, 1200);
  assert.equal(valid.maxHeight, null);

  assert.throws(() => validateOptimizationOptions({ quality: 1.5 }), /Quality must be between/i);
  assert.throws(() => validateOptimizationOptions({ maxWidth: 5 }), /Max width must be between/i);
  assert.throws(() => validateOptimizationOptions({ targetMime: 'image/tiff' }), /Unsupported output format/i);
});
