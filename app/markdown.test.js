import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { REPO_FILE_URL, getLinkBase, insertVersion, isRelativePath, renderMarkdown, toHtmlModule } from './markdown.js';

const linkBase = `${REPO_FILE_URL}docs/Anleitung.md`;

describe('isRelativePath', () => {
  it('detects paths inside the repository', () => {
    expect(isRelativePath('img/a.png')).toBe(true);
    expect(isRelativePath('./img/a.png')).toBe(true);
    expect(isRelativePath('../README.md')).toBe(true);
  });

  it('leaves URLs, absolute paths and anchors alone', () => {
    expect(isRelativePath('https://example.org')).toBe(false);
    expect(isRelativePath('mailto:a@b.de')).toBe(false);
    expect(isRelativePath('/controller')).toBe(false);
    expect(isRelativePath('#installation')).toBe(false);
  });
});

describe('getLinkBase', () => {
  it('gives the file URL on GitHub', () => {
    expect(getLinkBase('/repo', '/repo/docs/Anleitung.md')).toBe(linkBase);
  });
});

describe('renderMarkdown', () => {
  it('gives headings GitHub ids (umlauts kept, & dropped)', () => {
    const { html } = renderMarkdown('## Interface für Heim- & Gastteam\n\n## Dropdown-Menü', { linkBase });
    expect(html).toContain('<h2 id="interface-für-heim---gastteam">');
    expect(html).toContain('<h2 id="dropdown-menü">');
  });

  it('numbers headings with the same text like GitHub', () => {
    const { html } = renderMarkdown('## Name\n\n## Name', { linkBase });
    expect(html).toContain('id="name"');
    expect(html).toContain('id="name-1"');
  });

  it('replaces relative images by placeholders and returns their paths', () => {
    const { html, images } = renderMarkdown('![A](img/a.png)\n\n![B](https://example.org/b.png)', { linkBase });
    expect(images).toEqual(['img/a.png']);
    expect(html).toContain('<img src="__MD_IMAGE_0__" alt="A">');
    expect(html).toContain('src="https://example.org/b.png"');
  });

  it('points relative links to the file on GitHub, keeps anchors and URLs', () => {
    const { html } = renderMarkdown('[README](../README.md) [Start](#start) [Web](https://example.org)', { linkBase });
    expect(html).toContain(`href="${REPO_FILE_URL}README.md"`);
    expect(html).toContain('href="#start"');
    expect(html).toContain('href="https://example.org"');
  });
});

describe('insertVersion', () => {
  it('puts the version below the first h1', () => {
    const html = '<h1 id="a">Anleitung</h1>\n<p>Text</p>\n<h1 id="b">B</h1>\n';
    expect(insertVersion(html, '1.2.0')).toBe(
      '<h1 id="a">Anleitung</h1>\n<p class="manual-version">Version 1.2.0</p>\n<p>Text</p>\n<h1 id="b">B</h1>\n',
    );
  });

  it('puts the version at the top without an h1', () => {
    expect(insertVersion('<p>Text</p>', '1.2.0')).toBe('<p class="manual-version">Version 1.2.0</p>\n<p>Text</p>');
  });

  it('escapes the version', () => {
    expect(insertVersion('', '<1>')).toContain('Version &lt;1&gt;');
  });
});

describe('toHtmlModule', () => {
  it('exports the HTML as a string', () => {
    expect(toHtmlModule({ html: '<p>"a"</p>\n', images: [] })).toBe('export default "<p>\\"a\\"</p>\\n";\n');
  });

  it('imports every image and puts its URL into the HTML', () => {
    const code = toHtmlModule({
      html: '<img src="__MD_IMAGE_0__"><img src="__MD_IMAGE_1__">',
      images: ['img/a.png', '../b.png'],
    });
    expect(code).toBe(
      'import image0 from "./img/a.png";\n' +
        'import image1 from "../b.png";\n' +
        'export default "<img src=\\"" + image0 + "\\"><img src=\\"" + image1 + "\\">";\n',
    );
  });
});

describe('docs/Anleitung.md', () => {
  const markdown = readFileSync(fileURLToPath(new URL('../docs/Anleitung.md', import.meta.url)), 'utf8');
  const { html, images } = renderMarkdown(markdown, { linkBase });

  it('every link of the table of contents has its heading', () => {
    const ids = new Set([...html.matchAll(/<h\d id="([^"]+)"/g)].map((match) => match[1]));
    // marked percent-encodes the links (ü → %C3%BC); browser and router decode them to find the heading
    const anchors = [...html.matchAll(/href="#([^"]+)"/g)].map((match) => decodeURIComponent(match[1]));
    expect(anchors.length).toBeGreaterThan(10);
    expect(anchors.filter((anchor) => !ids.has(anchor))).toEqual([]);
  });

  it('every image exists', () => {
    expect(images.length).toBeGreaterThan(0);
    for (const image of images) {
      expect(() => readFileSync(new URL(image, new URL('../docs/', import.meta.url)))).not.toThrow();
    }
  });

  it('has no relative links left (they would break on /doc)', () => {
    const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((match) => match[1]);
    expect(hrefs.filter((href) => !href.startsWith('#') && !href.startsWith('https://'))).toEqual([]);
  });
});
