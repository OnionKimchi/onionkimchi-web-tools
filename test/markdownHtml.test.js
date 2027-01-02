import test from 'node:test';
import assert from 'node:assert/strict';
import {
  markdownToHtml,
  htmlToMarkdown,
  sanitizeHtml,
  isSafeUrl,
  getDocumentStats
} from '../src/tools/markdownHtml.js';

test('markdownToHtml renders headings, inline formatting, lists, blockquotes, fenced code, and tables', () => {
  const md = [
    '# Title',
    '',
    'Hello **bold**, *italic*, and `inline()`.',
    '',
    '- First item',
    '- Second item',
    '',
    '> Quoted line',
    '',
    '| Name | Role |',
    '| --- | ---: |',
    '| Alice | Admin |',
    '',
    '```js',
    'const x = 1 < 2;',
    '```'
  ].join('\n');

  const res = markdownToHtml(md);
  assert.ok(res.html.includes('<h1>Title</h1>'));
  assert.ok(res.html.includes('<strong>bold</strong>'));
  assert.ok(res.html.includes('<em>italic</em>'));
  assert.ok(res.html.includes('<code>inline()</code>'));
  assert.ok(res.html.includes('<ul>\n<li>First item</li>\n<li>Second item</li>\n</ul>'));
  assert.ok(res.html.includes('<blockquote>'));
  assert.ok(res.html.includes('<table>'));
  assert.ok(res.html.includes('<th align="right">Role</th>'));
  assert.ok(res.html.includes('<pre><code class="language-js">const x = 1 &lt; 2;</code></pre>'));
});

test('markdownToHtml and sanitizeHtml block javascript: URLs and strip XSS script/event payloads', () => {
  assert.equal(isSafeUrl('https://tools.onionkimchilabs.com'), true);
  assert.equal(isSafeUrl('mailto:hello@example.com'), true);
  assert.equal(isSafeUrl('javascript:alert(1)'), false);
  assert.equal(isSafeUrl('  JaVa\tScRiPt:alert(1)'), false);
  assert.equal(isSafeUrl('&#106;avascript:alert(1)'), false);
  assert.equal(isSafeUrl('data:text/html,<script>alert(1)</script>'), false);

  const mdXss = [
    '[bad link](javascript:alert(1))',
    '',
    '<script>alert("xss")</script>',
    '<img src="https://example.com/a.png" onerror="alert(1)" />'
  ].join('\n');

  const rendered = markdownToHtml(mdXss, { sanitize: true });
  assert.equal(rendered.html.toLowerCase().includes('javascript:'), false);
  assert.equal(rendered.html.toLowerCase().includes('<script'), false);
  assert.equal(rendered.html.toLowerCase().includes('onerror'), false);

  const directSanitized = sanitizeHtml(
    '<p onclick="evil()">Safe</p><iframe src="https://evil.test"></iframe><a href="javascript:alert(1)">Click</a>'
  );
  assert.ok(directSanitized.strippedCount >= 3);
  assert.equal(directSanitized.html.includes('onclick'), false);
  assert.equal(directSanitized.html.includes('<iframe'), false);
  assert.equal(directSanitized.html.includes('javascript:'), false);
  assert.ok(directSanitized.html.includes('<p>Safe</p>'));
});

test('htmlToMarkdown converts structured HTML cleanly and strips XSS before converting', () => {
  const html = `
    <h2>Overview</h2>
    <p>Visit <a href="https://example.com" onclick="steal()">Example</a> for <strong>details</strong>.</p>
    <script>alert('bad')</script>
    <ol>
      <li>Step one</li>
      <li>Step two</li>
    </ol>
    <pre><code class="language-sql">SELECT id FROM users;</code></pre>
  `;

  const res = htmlToMarkdown(html, { sanitize: true });
  assert.ok(res.strippedCount >= 2);
  assert.ok(res.markdown.includes('## Overview'));
  assert.ok(res.markdown.includes('[Example](https://example.com)'));
  assert.ok(res.markdown.includes('**details**'));
  assert.ok(res.markdown.includes('1. Step one'));
  assert.ok(res.markdown.includes('2. Step two'));
  assert.ok(res.markdown.includes('```sql\nSELECT id FROM users;\n```'));
  assert.equal(res.markdown.includes('alert'), false);
});

test('getDocumentStats calculates words, characters, lines, and reading time', () => {
  const empty = getDocumentStats('');
  assert.equal(empty.words, 0);
  assert.equal(empty.lines, 0);
  assert.equal(empty.readingTimeMinutes, 0);

  const shortDoc = getDocumentStats('Hello world\nSecond line');
  assert.equal(shortDoc.words, 4);
  assert.equal(shortDoc.lines, 2);
  assert.equal(shortDoc.readingTimeLabel, '< 1 min read');

  const longDoc = getDocumentStats(Array(450).fill('word').join(' '));
  assert.equal(longDoc.words, 450);
  assert.equal(longDoc.readingTimeMinutes, 3);
  assert.equal(longDoc.readingTimeLabel, '3 min read');
});
