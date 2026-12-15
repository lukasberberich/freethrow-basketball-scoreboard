// Build tooling (used by vite.config.js, runs in Node, not in the browser): turns a Markdown file into HTML at build
// time, so `import html from '.../Anleitung.md?html'` gives the client a plain string and no Markdown parser is bundled.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Marked } from 'marked';
import { gfmHeadingId } from 'marked-gfm-heading-id';

/** Where relative links to other repository files (e.g. `../README.md`) point to: they are not part of the build. */
export const REPO_FILE_URL = 'https://github.com/lukasberberich/freethrow-basketball-scoreboard/blob/main/';

const IMAGE_PLACEHOLDER = /__MD_IMAGE_(\d+)__/;

/** A link or image path inside the repository (not `https:`, `mailto:`, `/…`, `#…`). */
export function isRelativePath(href) {
  return !/^([a-z][a-z0-9+.-]*:|\/|#)/i.test(href);
}

/**
 * The `linkBase` for `renderMarkdown()`: the file's URL on GitHub, so its relative links point to the repository.
 * @param {string} repoDir repository root
 * @param {string} file absolute path of the Markdown file
 * @returns {string}
 */
export function getLinkBase(repoDir, file) {
  const relativeFile = path.relative(repoDir, file).split(path.sep).join('/');
  return new URL(relativeFile, REPO_FILE_URL).href;
}

/**
 * Renders Markdown to HTML. Heading ids follow GitHub's rules (`github-slugger`), so a table of contents written for
 * GitHub works unchanged. Relative image paths are replaced by placeholders (`__MD_IMAGE_<n>__`) and returned in
 * `images`, so the caller can turn them into asset imports. Relative links are resolved against `linkBase` (a URL).
 * @param {string} markdown
 * @param {{ linkBase: string }} options
 * @returns {{ html: string, images: string[] }}
 */
export function renderMarkdown(markdown, { linkBase }) {
  const images = [];
  const marked = new Marked(gfmHeadingId(), {
    walkTokens(token) {
      if (token.type === 'image' && isRelativePath(token.href)) {
        images.push(token.href);
        token.href = `__MD_IMAGE_${images.length - 1}__`;
      } else if (token.type === 'link' && isRelativePath(token.href)) {
        token.href = new URL(token.href, linkBase).href;
      }
    },
  });
  const html = marked.parse(markdown);
  return { html, images };
}

/**
 * Puts the scoreboard's version below the manual's title (the first `<h1>`), or at the top without one.
 * @param {string} html
 * @param {string} version e.g. `1.2.0`
 * @returns {string}
 */
export function insertVersion(html, version) {
  const escaped = version.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const line = `<p class="manual-version">Version ${escaped}</p>\n`;
  const end = html.indexOf('</h1>');
  if (end === -1) {
    return line + html;
  }
  const at = end + '</h1>'.length;
  return `${html.slice(0, at)}\n${line}${html.slice(at).replace(/^\n/, '')}`;
}

/**
 * Builds the ES module for the rendered HTML: every image becomes an import (Vite copies it into the build with a
 * hashed name) and its URL is put into the HTML string.
 * @param {{ html: string, images: string[] }} rendered
 * @returns {string} module code, `export default` = the HTML
 */
export function toHtmlModule({ html, images }) {
  const imports = images.map((src, i) => {
    const relative = src.startsWith('.') ? src : `./${src}`;
    return `import image${i} from ${JSON.stringify(relative)};\n`;
  });
  // split with a capture group: text, image index, text, image index, …, text
  const parts = html.split(new RegExp(IMAGE_PLACEHOLDER.source, 'g'));
  const expression = parts.map((part, i) => (i % 2 === 0 ? JSON.stringify(part) : `image${part}`)).join(' + ');
  return `${imports.join('')}export default ${expression};\n`;
}

/**
 * Vite plugin: `import html from './file.md?html'` imports the Markdown file as rendered HTML.
 * @param {{ repoDir: string, version?: string }} options repoDir = repository root, for links to other files of the
 *   repository; version = shown below the title (`insertVersion`), none without it
 */
export function markdownHtml({ repoDir, version }) {
  return {
    name: 'markdown-html',
    enforce: 'pre',
    load(id) {
      const [file, query] = id.split('?');
      if (query !== 'html' || !file.endsWith('.md')) {
        return null;
      }
      this.addWatchFile(file);
      const linkBase = getLinkBase(repoDir, file);
      const rendered = renderMarkdown(readFileSync(file, 'utf8'), { linkBase });
      return toHtmlModule(version ? { ...rendered, html: insertVersion(rendered.html, version) } : rendered);
    },
  };
}
