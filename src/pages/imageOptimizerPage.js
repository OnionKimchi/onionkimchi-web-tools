import { optimizeImageFile, formatBytes } from '../tools/imageOptimizer.js';
import { initCommonPage, downloadBlob, showToast, escapeHtml } from '../ui.js';

initCommonPage();

const dropzone = document.getElementById('img-dropzone');
const fileInput = document.getElementById('img-file');
const formatSelect = document.getElementById('img-format');
const qualityRange = document.getElementById('img-quality');
const qualityValue = document.getElementById('img-quality-value');
const maxWidthInput = document.getElementById('img-max-width');
const maxHeightInput = document.getElementById('img-max-height');
const keepAspectCheck = document.getElementById('img-keep-aspect');
const bgColorInput = document.getElementById('img-bg-color');
const statusEl = document.getElementById('img-status');
const statsEl = document.getElementById('img-stats');
const origPreview = document.getElementById('img-preview-original');
const outPreview = document.getElementById('img-preview-output');
const downloadBtn = document.getElementById('btn-img-download');

let currentFile = null;
let currentResult = null;
let origUrl = null;
let outUrl = null;

function setStatus(message, variant = 'info') {
  statusEl.textContent = message;
  statusEl.className = `status-box status-box--${variant}`;
}

function updateQualityDisplay() {
  const pct = Math.round(Number(qualityRange.value) * 100);
  qualityValue.textContent = `${pct}%`;
  const isPng = formatSelect.value === 'image/png';
  qualityRange.disabled = isPng;
  if (isPng) qualityValue.textContent = 'Lossless (PNG)';
}

async function processCurrentFile() {
  if (!currentFile) return;
  setStatus('Compressing image locally via HTML5 Canvas...', 'info');
  try {
    const res = await optimizeImageFile(currentFile, {
      targetMime: formatSelect.value,
      quality: Number(qualityRange.value),
      maxWidth: maxWidthInput.value ? Number(maxWidthInput.value) : null,
      maxHeight: maxHeightInput.value ? Number(maxHeightInput.value) : null,
      keepAspectRatio: keepAspectCheck.checked,
      backgroundColor: bgColorInput.value || '#ffffff'
    });

    currentResult = res;
    if (outUrl) URL.revokeObjectURL(outUrl);
    outUrl = URL.createObjectURL(res.blob);
    outPreview.innerHTML = `<img src="${outUrl}" alt="Optimized output preview" />`;
    downloadBtn.disabled = false;

    const savingsLabel = res.savings.isSmaller
      ? `-${res.savings.percentSaved}% (${res.savings.savedFormatted} saved)`
      : `+${Math.abs(res.savings.percentSaved)}% larger (try WebP or lower quality)`;

    setStatus(
      `Ready: ${res.filename} (${res.width}×${res.height}) — ${savingsLabel}.`,
      res.savings.isSmaller ? 'success' : 'warning'
    );

    statsEl.innerHTML = `
      <div class="stat-card">
        <div class="stat-label">Original Size</div>
        <div class="stat-value">${escapeHtml(res.savings.originalFormatted)}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Optimized Size</div>
        <div class="stat-value">${escapeHtml(res.savings.optimizedFormatted)}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Size Change</div>
        <div class="stat-value">${escapeHtml(res.savings.isSmaller ? `-${res.savings.percentSaved}%` : `+${Math.abs(res.savings.percentSaved)}%`)}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Dimensions</div>
        <div class="stat-value">${res.width} × ${res.height}</div>
      </div>
    `;
  } catch (err) {
    setStatus(`Optimization error: ${err.message}`, 'danger');
    downloadBtn.disabled = true;
  }
}

function handleFileSelect(file) {
  if (!file || !file.type.startsWith('image/')) {
    setStatus('Please choose a valid image file (PNG, JPEG, WebP, or GIF).', 'danger');
    return;
  }
  currentFile = file;
  if (origUrl) URL.revokeObjectURL(origUrl);
  origUrl = URL.createObjectURL(file);
  origPreview.innerHTML = `<img src="${origUrl}" alt="Original input preview" />`;
  showToast(`Loaded ${file.name} (${formatBytes(file.size)}) locally.`, 'success');
  processCurrentFile();
}

dropzone?.addEventListener('click', () => fileInput.click());
dropzone?.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropzone.classList.add('is-dragover');
});
dropzone?.addEventListener('dragleave', () => dropzone.classList.remove('is-dragover'));
dropzone?.addEventListener('drop', (e) => {
  e.preventDefault();
  dropzone.classList.remove('is-dragover');
  const file = e.dataTransfer?.files?.[0];
  if (file) handleFileSelect(file);
});

fileInput?.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (file) handleFileSelect(file);
});

[formatSelect, qualityRange, maxWidthInput, maxHeightInput, keepAspectCheck, bgColorInput].forEach(
  (el) => {
    el?.addEventListener('change', () => {
      updateQualityDisplay();
      processCurrentFile();
    });
  }
);
qualityRange?.addEventListener('input', updateQualityDisplay);

document.getElementById('btn-img-optimize')?.addEventListener('click', processCurrentFile);
downloadBtn?.addEventListener('click', () => {
  if (!currentResult) return;
  downloadBlob(currentResult.blob, currentResult.filename);
  showToast(`Downloaded ${currentResult.filename}.`, 'success');
});

updateQualityDisplay();
