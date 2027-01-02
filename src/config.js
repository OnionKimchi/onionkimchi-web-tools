/**
 * Central site and Google AdSense configuration for OnionKimchi Labs Web Tools Hub.
 *
 * After Google AdSense approves your custom domain:
 * 1. Replace `ca-pub-XXXXXXXXXXXXXXXX` with your real publisher ID.
 * 2. Replace each slot ID (`1111111111`, etc.) with your AdSense display unit slot IDs.
 * 3. Set `enabled: true`.
 * 4. Update `/ads.txt` with the exact same publisher ID (without the `ca-` prefix).
 */
export const SITE_CONFIG = {
  brandName: 'OnionKimchi Labs',
  hubTitle: 'Zero-Server Web Tools Hub',
  siteUrl: 'https://tools.onionkimchilabs.com',
  contactEmail: 'hello@onionkimchilabs.com',
  copyrightYear: 2026
};

export const ADSENSE_CONFIG = {
  enabled: false,
  publisherId: 'ca-pub-XXXXXXXXXXXXXXXX',
  slots: {
    topBanner: '1111111111',
    midContent: '2222222222',
    bottomBanner: '3333333333'
  }
};

export const TOOLS_CATALOG = [
  {
    id: 'csv-json',
    name: 'CSV ↔ JSON & Formula Sanitizer',
    shortName: 'CSV ↔ JSON',
    path: 'tools/csv-json.html',
    category: 'Data & Spreadsheets',
    badge: 'OWASP Safe',
    description:
      'RFC 4180 compliant CSV/JSON converter with delimiter auto-detection, UTF-8 BOM for Excel, and formula-injection neutralization.',
    keywords: ['csv', 'json', 'excel', 'bom', 'formula injection', 'owasp', 'tsv', 'spreadsheet']
  },
  {
    id: 'json-workbench',
    name: 'JSON Formatter, Validator & Diff',
    shortName: 'JSON Workbench',
    path: 'tools/json-workbench.html',
    category: 'Developer Utilities',
    badge: 'Key-by-Key Diff',
    description:
      'Format, validate with line/column diagnostics, minify, sort keys, and compare two JSON documents side by side.',
    keywords: ['json', 'format', 'prettify', 'validate', 'minify', 'diff', 'compare', 'lint']
  },
  {
    id: 'jwt-crypto',
    name: 'JWT Decoder, Base64, URL & SHA-256',
    shortName: 'JWT & Crypto',
    path: 'tools/jwt-crypto.html',
    category: 'Security & Encoding',
    badge: 'Web Crypto API',
    description:
      'Inspect JWT headers, payloads, and expiration status locally. Encode/decode Base64/URL strings and hash with SHA-256/384/512.',
    keywords: ['jwt', 'token', 'base64', 'base64url', 'url encode', 'sha256', 'hash', 'crypto']
  },
  {
    id: 'cron-explainer',
    name: 'Cron Explainer & Next-10-Runs',
    shortName: 'Cron Explainer',
    path: 'tools/cron-explainer.html',
    category: 'DevOps & Scheduling',
    badge: 'Timezone Aware',
    description:
      'Translate 5-field cron expressions and aliases into plain English and preview the next 10 scheduled runs in any IANA timezone.',
    keywords: ['cron', 'crontab', 'schedule', 'timezone', 'devops', 'next runs', 'timer']
  },
  {
    id: 'image-optimizer',
    name: 'Browser Image Compressor & Converter',
    shortName: 'Image Optimizer',
    path: 'tools/image-optimizer.html',
    category: 'Media & Assets',
    badge: 'HTML5 Canvas',
    description:
      'Compress and convert PNG, JPEG, and WebP images locally via Canvas API with dimension clamping and instant size savings.',
    keywords: ['image', 'compress', 'webp', 'jpeg', 'png', 'resize', 'canvas', 'optimizer']
  },
  {
    id: 'regex-uuid',
    name: 'Live Regex Tester, UUID v4 & Passwords',
    shortName: 'Regex & UUID',
    path: 'tools/regex-uuid.html',
    category: 'Developer Utilities',
    badge: 'CSPRNG',
    description:
      'Test JavaScript regular expressions with match groups and flag explanations, plus generate bulk UUID v4s and high-entropy passwords.',
    keywords: ['regex', 'regexp', 'uuid', 'guid', 'password', 'entropy', 'random', 'generator']
  },
  {
    id: 'text-diff',
    name: 'Text & Code Diff Checker',
    shortName: 'Text Diff',
    path: 'tools/text-diff.html',
    category: 'Developer Utilities',
    badge: 'LCS Engine',
    description:
      'Compare text and code line by line with an LCS diff engine, ignore whitespace or case, view side-by-side or inline, and export unified diffs.',
    keywords: ['diff', 'compare', 'text', 'code', 'lcs', 'unified diff', 'patch', 'side by side']
  },
  {
    id: 'sql-formatter',
    name: 'SQL Formatter & Safety Linter',
    shortName: 'SQL Linter',
    path: 'tools/sql-formatter.html',
    category: 'Data & Spreadsheets',
    badge: 'Safety Linter',
    description:
      'Format SQL queries with clean clause indentation and keyword casing, plus run an offline safety linter for missing WHERE clauses, DROP/TRUNCATE, SELECT *, and SQL injection patterns.',
    keywords: ['sql', 'format', 'prettify', 'linter', 'safety', 'postgres', 'mysql', 'query']
  },
  {
    id: 'timestamp-converter',
    name: 'Unix Timestamp & Timezone Converter',
    shortName: 'Timestamp',
    path: 'tools/timestamp-converter.html',
    category: 'DevOps & Scheduling',
    badge: 'IANA Timezones',
    description:
      'Auto-detect Unix seconds, milliseconds, and ISO 8601 strings, convert across major global IANA timezones with relative deltas, and build epoch values from calendar inputs.',
    keywords: ['timestamp', 'unix', 'epoch', 'iso 8601', 'timezone', 'utc', 'seoul', 'converter']
  },
  {
    id: 'markdown-html',
    name: 'Markdown ↔ HTML Converter & Sanitizer',
    shortName: 'MD ↔ HTML',
    path: 'tools/markdown-html.html',
    category: 'Content & Docs',
    badge: 'XSS Safe',
    description:
      'Render Markdown to safe HTML with tables, fenced code blocks, and javascript: URL blocking, convert HTML back to Markdown, strip XSS tags, and inspect reading-time stats.',
    keywords: ['markdown', 'html', 'sanitize', 'xss', 'converter', 'gfm', 'tables', 'reading time']
  }
];
