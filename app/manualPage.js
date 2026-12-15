// Build tooling (used by scripts/build-manual-page.mjs, runs in Node): turns the rendered manual into a standalone HTML
// page for GitHub Pages, styled like /doc. Pure functions only; reading and writing files is the script's job.
import path from 'node:path';

/**
 * Folder of the manual inside the site, like the app's `/doc`. The page and everything it loads (images, font,
 * favicon) live there, so its URLs stay plain relative paths; the site root only redirects to it.
 */
export const MANUAL_PAGE_DIR = 'doc';

/** Path of the Roboto font inside the manual's folder (copied from app/client/public/fonts/Roboto/). */
export const PAGE_FONT_PATH = 'fonts/Roboto/Roboto-Regular.ttf';

const IMAGE_PLACEHOLDER = /__MD_IMAGE_(\d+)__/g;

/** Escapes text for HTML content and attribute values. */
export function escapeHtml(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * Where an image of the manual lands in the manual's folder: its path relative to docs/, normalized, so it can be
 * copied to the same relative place and the HTML can keep a relative URL.
 * @param {string} src image path as written in the Markdown (relative to docs/)
 * @returns {string} e.g. `img/anleitung_img/controller.png`
 */
export function getPageImagePath(src) {
  const normalized = path.posix.normalize(src);
  if (normalized.startsWith('../') || normalized === '..' || path.posix.isAbsolute(normalized)) {
    throw new Error(`Bild außerhalb von docs/: ${src}`);
  }
  return normalized;
}

/**
 * Puts the image paths into the HTML from `renderMarkdown()` (which has `__MD_IMAGE_<n>__` placeholders).
 * @param {{ html: string, images: string[] }} rendered
 * @returns {string}
 */
export function insertImagePaths({ html, images }) {
  return html.replace(IMAGE_PLACEHOLDER, (_, index) => escapeHtml(getPageImagePath(images[Number(index)])));
}

/**
 * The `:root { … }` block (color palette) of main.css, so the page uses the same colors as /doc without the rest of
 * main.css (grid, controller, dialogs).
 * @param {string} css
 * @returns {string}
 */
export function getRootBlock(css) {
  const match = css.match(/^:root\s*\{[\s\S]*?^\}/m);
  if (!match) {
    throw new Error('Kein :root-Block in main.css gefunden');
  }
  return match[0];
}

/**
 * The page's CSS: palette from main.css, Roboto like on /doc, then manual.css.
 * @param {{ mainCss: string, manualCss: string }} sources
 * @returns {string}
 */
export function buildPageCss({ mainCss, manualCss }) {
  return [
    getRootBlock(mainCss),
    `@font-face {\n  font-family: 'Roboto';\n  src: url('${PAGE_FONT_PATH}');\n}`,
    `body {\n  font-family: 'Roboto';\n  margin: 0;\n}`,
    manualCss.trim(),
  ].join('\n\n');
}

/**
 * The whole HTML document, with the same markup as Manual.jsx (`.manual-page` > `article.manual`).
 * @param {{ title: string, css: string, body: string }} page
 * @returns {string}
 */
export function buildManualPage({ title, css, body }) {
  return `<!DOCTYPE html>
<html lang="de">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)}</title>
    <link rel="icon" href="favicon.ico" />
    <style>
${css}
    </style>
  </head>
  <body>
    <div class="manual-page">
      <article class="manual">
${body}
      </article>
    </div>
  </body>
</html>
`;
}

/**
 * The site root's page: forwards to the manual's folder (relative, so it works under the repository's subpath), with a
 * link for browsers that ignore the refresh.
 * @param {string} target relative URL, e.g. `doc/`
 * @returns {string}
 */
export function buildRedirectPage(target) {
  const href = escapeHtml(target);
  return `<!DOCTYPE html>
<html lang="de">
  <head>
    <meta charset="utf-8" />
    <meta http-equiv="refresh" content="0; url=${href}" />
    <link rel="canonical" href="${href}" />
    <title>Anleitung FreeThrow Scoreboard</title>
  </head>
  <body>
    <p>Die Anleitung ist unter <a href="${href}">${href}</a>.</p>
  </body>
</html>
`;
}
