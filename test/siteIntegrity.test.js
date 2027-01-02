import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ADSENSE_CONFIG, TOOLS_CATALOG } from '../src/config.js';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const EXPECTED_HTML_PAGES = [
  'index.html',
  'privacy.html',
  'terms.html',
  'about.html',
  'contact.html',
  'tools/csv-json.html',
  'tools/json-workbench.html',
  'tools/jwt-crypto.html',
  'tools/cron-explainer.html',
  'tools/image-optimizer.html',
  'tools/regex-uuid.html',
  'tools/text-diff.html',
  'tools/sql-formatter.html',
  'tools/timestamp-converter.html',
  'tools/markdown-html.html'
];

function isExternalUrl(ref) {
  return /^(https?:|mailto:|tel:|#|data:|javascript:)/i.test(ref);
}

test('all expected HTML pages and compliance files exist', () => {
  for (const rel of [...EXPECTED_HTML_PAGES, 'robots.txt', 'sitemap.xml', 'ads.txt', 'assets/styles.css', 'assets/favicon.svg', 'DEPLOY_CLOUDFLARE_ADSENSE.md']) {
    const abs = path.join(ROOT_DIR, rel);
    assert.ok(fs.existsSync(abs), `Missing required file: ${rel}`);
  }
  assert.equal(TOOLS_CATALOG.length, 10);
});

test('every local href, src, and inline module import in every HTML page resolves to an existing file', () => {
  const attrRegex = /\b(?:href|src)="([^"]+)"/g;
  const importRegex = /from\s+['"](\.[^'"]+)['"]/g;

  for (const relHtml of EXPECTED_HTML_PAGES) {
    const htmlPath = path.join(ROOT_DIR, relHtml);
    const htmlDir = path.dirname(htmlPath);
    const content = fs.readFileSync(htmlPath, 'utf8');

    let match;
    while ((match = attrRegex.exec(content)) !== null) {
      const ref = match[1].trim();
      if (isExternalUrl(ref)) continue;
      const cleanRef = ref.split('#')[0].split('?')[0];
      const target = path.resolve(htmlDir, cleanRef);
      assert.ok(
        fs.existsSync(target),
        `Broken local asset/link "${ref}" in ${relHtml} (resolved to ${target})`
      );
    }

    while ((match = importRegex.exec(content)) !== null) {
      const ref = match[1].trim();
      const target = path.resolve(htmlDir, ref);
      assert.ok(
        fs.existsSync(target),
        `Broken inline ES module import "${ref}" in ${relHtml}`
      );
    }
  }
});

test('all JS modules under src/ resolve their relative imports', () => {
  const jsFiles = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.js')) jsFiles.push(full);
    }
  }
  walk(path.join(ROOT_DIR, 'src'));

  const importRegex = /from\s+['"](\.[^'"]+)['"]/g;
  for (const filePath of jsFiles) {
    const src = fs.readFileSync(filePath, 'utf8');
    let match;
    while ((match = importRegex.exec(src)) !== null) {
      const target = path.resolve(path.dirname(filePath), match[1]);
      assert.ok(fs.existsSync(target), `Broken JS import "${match[1]}" in ${filePath}`);
    }
  }
});

test('AdSense compliance artifacts, placeholders, and editorial content are present', () => {
  assert.equal(ADSENSE_CONFIG.publisherId, 'ca-pub-XXXXXXXXXXXXXXXX');

  const adsTxt = fs.readFileSync(path.join(ROOT_DIR, 'ads.txt'), 'utf8');
  assert.match(adsTxt, /google\.com,\s*pub-XXXXXXXXXXXXXXXX,\s*DIRECT,\s*f08c47fec0942fa0/);

  const robotsTxt = fs.readFileSync(path.join(ROOT_DIR, 'robots.txt'), 'utf8');
  assert.match(robotsTxt, /Sitemap:\s*https:\/\/.+\/sitemap\.xml/);

  const sitemap = fs.readFileSync(path.join(ROOT_DIR, 'sitemap.xml'), 'utf8');
  const locMatches = [...sitemap.matchAll(/<loc>https?:\/\/[^/]+\/([^<]*)<\/loc>/g)];
  assert.ok(locMatches.length >= EXPECTED_HTML_PAGES.length);

  for (const m of locMatches) {
    const locPath = m[1] === '' ? 'index.html' : m[1];
    assert.ok(
      fs.existsSync(path.join(ROOT_DIR, locPath)),
      `sitemap.xml points to non-existent file: ${locPath}`
    );
  }

  // Homepage and every tool page must include AdSense slot placeholders and rich editorial guide/FAQ
  const contentPages = ['index.html', ...TOOLS_CATALOG.map((t) => t.path)];
  for (const rel of contentPages) {
    const html = fs.readFileSync(path.join(ROOT_DIR, rel), 'utf8');
    assert.ok(html.includes('<!-- AdSense slot placeholder -->'), `Missing AdSense placeholder comment in ${rel}`);
    assert.ok(html.includes('data-ad-slot='), `Missing data-ad-slot container in ${rel}`);
    assert.ok(html.includes('class="guide-section"'), `Missing editorial guide section in ${rel}`);
    assert.ok(html.includes('class="faq-list"'), `Missing FAQ section in ${rel}`);
  }
});

test('every getElementById reference in src/pages/*.js exists in its corresponding HTML page', () => {
  const pagePairs = [
    ['index.html', 'src/pages/homePage.js'],
    ['tools/csv-json.html', 'src/pages/csvJsonPage.js'],
    ['tools/json-workbench.html', 'src/pages/jsonWorkbenchPage.js'],
    ['tools/jwt-crypto.html', 'src/pages/jwtCryptoPage.js'],
    ['tools/cron-explainer.html', 'src/pages/cronExplainerPage.js'],
    ['tools/image-optimizer.html', 'src/pages/imageOptimizerPage.js'],
    ['tools/regex-uuid.html', 'src/pages/regexUuidPage.js'],
    ['tools/text-diff.html', 'src/pages/textDiffPage.js'],
    ['tools/sql-formatter.html', 'src/pages/sqlFormatterPage.js'],
    ['tools/timestamp-converter.html', 'src/pages/timestampConverterPage.js'],
    ['tools/markdown-html.html', 'src/pages/markdownHtmlPage.js']
  ];

  const idRegex = /document\.getElementById\(\s*['"]([^'"]+)['"]\s*\)/g;
  for (const [htmlRel, jsRel] of pagePairs) {
    const html = fs.readFileSync(path.join(ROOT_DIR, htmlRel), 'utf8');
    const js = fs.readFileSync(path.join(ROOT_DIR, jsRel), 'utf8');
    let m;
    while ((m = idRegex.exec(js)) !== null) {
      const id = m[1];
      assert.ok(
        html.includes(`id="${id}"`),
        `DOM id "${id}" referenced in ${jsRel} was not found in ${htmlRel}`
      );
    }
  }
});
