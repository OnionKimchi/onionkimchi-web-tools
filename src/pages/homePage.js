import { TOOLS_CATALOG } from '../config.js';
import { initCommonPage, escapeHtml } from '../ui.js';

initCommonPage();

const searchInput = document.getElementById('hub-search');
const categoryTabs = document.getElementById('hub-categories');
const grid = document.getElementById('hub-tool-grid');
const emptyState = document.getElementById('hub-empty');

let activeCategory = 'All';

const categories = ['All', ...Array.from(new Set(TOOLS_CATALOG.map((t) => t.category)))];

function renderCategoryButtons() {
  if (!categoryTabs) return;
  categoryTabs.innerHTML = categories
    .map(
      (cat) =>
        `<button type="button" class="btn btn--sm ${cat === activeCategory ? 'is-active' : ''}" data-category="${escapeHtml(
          cat
        )}">${escapeHtml(cat)}</button>`
    )
    .join('');

  categoryTabs.querySelectorAll('button[data-category]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCategory = btn.getAttribute('data-category');
      renderCategoryButtons();
      renderTools();
    });
  });
}

function renderTools() {
  if (!grid) return;
  const query = (searchInput?.value || '').trim().toLowerCase();

  const matches = TOOLS_CATALOG.filter((tool) => {
    const catOk = activeCategory === 'All' || tool.category === activeCategory;
    if (!catOk) return false;
    if (!query) return true;
    const haystack = [tool.name, tool.category, tool.description, ...tool.keywords]
      .join(' ')
      .toLowerCase();
    return haystack.includes(query);
  });

  if (matches.length === 0) {
    grid.innerHTML = '';
    if (emptyState) emptyState.hidden = false;
    return;
  }

  if (emptyState) emptyState.hidden = true;
  grid.innerHTML = matches
    .map(
      (tool) => `
      <a class="tool-card" href="${escapeHtml(tool.path)}">
        <div class="tool-card-top">
          <span class="tool-category">${escapeHtml(tool.category)}</span>
          <span class="badge">${escapeHtml(tool.badge)}</span>
        </div>
        <h2>${escapeHtml(tool.name)}</h2>
        <p>${escapeHtml(tool.description)}</p>
        <span class="tool-card-cta">Open Tool &rarr;</span>
      </a>
    `
    )
    .join('');
}

if (searchInput) {
  searchInput.addEventListener('input', renderTools);
}

renderCategoryButtons();
renderTools();
