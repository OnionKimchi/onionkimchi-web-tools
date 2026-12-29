import { ADSENSE_CONFIG } from './config.js';

const THEME_STORAGE_KEY = 'okl-theme';

/**
 * Initialize theme from localStorage or system preference and wire toggle buttons.
 */
export function initTheme() {
  const saved = safeGetStorage(THEME_STORAGE_KEY);
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  const initialTheme = saved === 'dark' || saved === 'light' ? saved : prefersDark ? 'dark' : 'light';
  applyTheme(initialTheme);

  document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme') || 'light';
      const next = current === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      safeSetStorage(THEME_STORAGE_KEY, next);
    });
  });
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
    const isDark = theme === 'dark';
    btn.setAttribute('aria-pressed', String(isDark));
    btn.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
    btn.textContent = isDark ? '☀ Light' : '☾ Dark';
  });
}

function safeGetStorage(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetStorage(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore private browsing storage restrictions
  }
}

/**
 * Initialize reserved AdSense containers from central ADSENSE_CONFIG.
 * Keeps containers clean and compliant prior to approval, and activates
 * AdSense automatically once a real publisherId and enabled:true are set.
 */
export function initAdSlots() {
  const containers = document.querySelectorAll('[data-ad-slot]');
  if (!containers.length) return;

  const isPlaceholder =
    !ADSENSE_CONFIG.enabled ||
    !ADSENSE_CONFIG.publisherId ||
    ADSENSE_CONFIG.publisherId.includes('XXXXXXXXXXXXXXXX');

  if (isPlaceholder) {
    containers.forEach((el) => {
      el.classList.add('ad-slot--placeholder');
    });
    return;
  }

  if (!document.querySelector('script[data-okl-adsense]')) {
    const script = document.createElement('script');
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.dataset.oklAdsense = 'true';
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
      ADSENSE_CONFIG.publisherId
    )}`;
    document.head.appendChild(script);
  }

  containers.forEach((el) => {
    const slotKey = el.getAttribute('data-ad-slot');
    const slotId = ADSENSE_CONFIG.slots[slotKey] || slotKey;
    el.innerHTML = '';
    el.classList.remove('ad-slot--placeholder');
    const ins = document.createElement('ins');
    ins.className = 'adsbygoogle';
    ins.style.display = 'block';
    ins.setAttribute('data-ad-client', ADSENSE_CONFIG.publisherId);
    ins.setAttribute('data-ad-slot', slotId);
    ins.setAttribute('data-ad-format', 'auto');
    ins.setAttribute('data-full-width-responsive', 'true');
    el.appendChild(ins);
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // AdSense script will process queued slots when ready
    }
  });
}

/**
 * Copy plain text to the clipboard with a clean fallback.
 */
export async function copyText(text) {
  if (!text) {
    showToast('Nothing to copy yet.', 'info');
    return false;
  }
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      textarea.remove();
    }
    showToast('Copied to clipboard.', 'success');
    return true;
  } catch {
    showToast('Clipboard copy failed. Please copy manually.', 'error');
    return false;
  }
}

/**
 * Trigger a purely client-side file download via Blob URL.
 */
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadText(content, filename, mimeType = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mimeType });
  downloadBlob(blob, filename);
}

/**
 * Lightweight accessible toast notification.
 */
let toastTimer = null;
export function showToast(message, variant = 'info') {
  let toast = document.getElementById('okl-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'okl-toast';
    toast.className = 'toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.dataset.variant = variant;
  toast.classList.add('toast--visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove('toast--visible');
  }, 2400);
}

/**
 * Bootstrap common page behaviors on every HTML page.
 */
export function initCommonPage() {
  initTheme();
  initAdSlots();
}

export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
