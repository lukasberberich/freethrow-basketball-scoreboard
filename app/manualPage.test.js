import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  MANUAL_PAGE_DIR,
  PAGE_FONT_PATH,
  buildManualPage,
  buildPageCss,
  buildRedirectPage,
  escapeHtml,
  getPageImagePath,
  getRootBlock,
  insertImagePaths,
} from './manualPage.js';

describe('MANUAL_PAGE_DIR', () => {
  it('serves the manual under doc/, like the app', () => {
    expect(MANUAL_PAGE_DIR).toBe('doc');
  });
});

describe('escapeHtml', () => {
  it('escapes markup and quotes', () => {
    expect(escapeHtml('<a href="x">&</a>')).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
  });
});

describe('getPageImagePath', () => {
  it('keeps the path relative to docs/, normalized', () => {
    expect(getPageImagePath('img/a.png')).toBe('img/a.png');
    expect(getPageImagePath('./img/a.png')).toBe('img/a.png');
    expect(getPageImagePath('img/x/../a.png')).toBe('img/a.png');
  });

  it('refuses images outside docs/', () => {
    expect(() => getPageImagePath('../app/client/public/favicon.ico')).toThrow();
    expect(() => getPageImagePath('img/../../a.png')).toThrow();
    expect(() => getPageImagePath('..')).toThrow();
  });
});

describe('insertImagePaths', () => {
  it('replaces every placeholder by its relative path', () => {
    const html = '<img src="__MD_IMAGE_0__" alt="A"><img src="__MD_IMAGE_1__" alt="B">';
    expect(insertImagePaths({ html, images: ['./img/a.png', 'img/b&c.png'] })).toBe(
      '<img src="img/a.png" alt="A"><img src="img/b&amp;c.png" alt="B">',
    );
  });
});

describe('getRootBlock', () => {
  it('returns the :root block only', () => {
    const css = '@font-face {\n  a: b;\n}\n\n:root {\n  --x: #fff;\n  --y: red;\n}\n\nbody {\n  margin: 0;\n}\n';
    expect(getRootBlock(css)).toBe(':root {\n  --x: #fff;\n  --y: red;\n}');
  });

  it('throws without a :root block', () => {
    expect(() => getRootBlock('body {}')).toThrow();
  });

  it('finds the palette in main.css', () => {
    const mainCss = readFileSync(new URL('./client/src/main.css', import.meta.url), 'utf8');
    const root = getRootBlock(mainCss);
    expect(root).toContain('--display-background');
    expect(root).toContain('--action');
  });
});

describe('buildPageCss', () => {
  it('combines palette, font and manual styles with a relative font URL', () => {
    const css = buildPageCss({ mainCss: ':root {\n  --x: 1;\n}\n.main {}', manualCss: '.manual {}\n' });
    expect(css).toContain(':root {\n  --x: 1;\n}');
    expect(css).not.toContain('.main');
    expect(css).toContain(`url('${PAGE_FONT_PATH}')`);
    expect(css.endsWith('.manual {}')).toBe(true);
  });
});

describe('buildManualPage', () => {
  it('builds a German document with the markup of Manual.jsx', () => {
    const page = buildManualPage({ title: 'A & B', css: '.manual {}', body: '<h1>Hi</h1>' });
    expect(page.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(page).toContain('<html lang="de">');
    expect(page).toContain('<title>A &amp; B</title>');
    expect(page).toContain('<style>\n.manual {}\n');
    expect(page).toMatch(/<div class="manual-page">\s*<article class="manual">\s*<h1>Hi<\/h1>/);
    expect(page).toContain('<link rel="icon" href="favicon.ico" />');
  });
});

describe('buildRedirectPage', () => {
  it('forwards to the relative target and links it', () => {
    const page = buildRedirectPage('doc/');
    expect(page.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(page).toContain('<meta http-equiv="refresh" content="0; url=doc/" />');
    expect(page).toContain('<a href="doc/">doc/</a>');
    expect(page).not.toContain('class="manual"');
  });

  it('escapes the target', () => {
    expect(buildRedirectPage('a"b/')).toContain('url=a&quot;b/');
  });
});
