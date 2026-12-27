// The page's own rules. It finds every file it names and asks nothing from
// elsewhere, its server hands out the letters as letters, and red is kept for
// what is stale.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../src/serve.js';
import { fixture } from './fixture.js';

const APP = fileURLToPath(new URL('../app/', import.meta.url));
const read = f => readFileSync(join(APP, f), 'utf8');
const html = read('index.html'), css = read('app.css');

const named = () => [...html.matchAll(/(?:href|src)="([^"#]+)"/g), ...css.matchAll(/url\(([^)]+)\)/g)].map(m => m[1].replace(/['"]/g, ''));

test('every file the page names is beside it', () => {
  assert.ok(named().length >= 9, `only ${named().length} files named`);
  for (const f of named()) {
    assert.doesNotMatch(f, /^(?:[a-z]+:|\/)/i, `${f} is not a file beside the page`);
    assert.ok(existsSync(join(APP, f)), `${f} is missing`);
  }
});

test('the server hands them out with their own type', async () => {
  const f = fixture();
  const server = createApp({ config: f.config() });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const TYPE = { css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml', woff2: 'font/woff2' };
  try {
    for (const file of named()) {
      const r = await fetch(`http://127.0.0.1:${server.address().port}/${file}`);
      await r.arrayBuffer();
      assert.equal(r.status, 200, file);
      assert.equal(r.headers.get('content-type'), TYPE[file.split('.').pop()], file);
    }
  } finally { server.close(); f.cleanup(); }
});

test('the letters come with their licences', () => {
  const fonts = readdirSync(join(APP, 'fonts'));
  for (const family of new Set(fonts.filter(f => f.endsWith('.woff2')).map(f => f.split('-latin-')[0])))
    assert.ok(fonts.includes(`OFL-${family}.txt`), `${family} has no licence beside it`);
});

test('red is kept for what is stale', () => {
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g);
  const red = [...rules].filter(([, , body]) => /var\(--bad/.test(body)).map(([, selector]) => selector.trim());
  assert.ok(red.length >= 4, `only ${red.length} rules use it`);
  for (const selector of red) assert.match(selector, /stale/, `${selector} is red`);
});
