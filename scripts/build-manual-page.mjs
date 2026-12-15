/**
 * Builds the manual (docs/Anleitung.md) as a standalone web page for GitHub Pages, styled like /doc:
 *
 *   build/pages/
 *     index.html          only forwards to doc/
 *     doc/
 *       index.html        the manual (palette from main.css, styles from manual.css, inline)
 *       img/…             the screenshots the manual uses (same paths as in docs/)
 *       fonts/Roboto/     font and its license
 *       favicon.ico
 *
 * Usage: node scripts/build-manual-page.mjs     (needs `npm install --prefix app` for marked)
 * Deployed by .github/workflows/pages.yml.
 */
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { getLinkBase, renderMarkdown } from '../app/markdown.js';
import {
  MANUAL_PAGE_DIR,
  PAGE_FONT_PATH,
  buildManualPage,
  buildPageCss,
  buildRedirectPage,
  getPageImagePath,
  insertImagePaths,
} from '../app/manualPage.js';

const root = path.join(import.meta.dirname, '..');
const docsDir = path.join(root, 'docs');
const manualFile = path.join(docsDir, 'Anleitung.md');
const publicDir = path.join(root, 'app', 'client', 'public');
const srcDir = path.join(root, 'app', 'client', 'src');
const outDir = path.join(root, 'build', 'pages');
const manualDir = path.join(outDir, MANUAL_PAGE_DIR);

/** Copies a file and creates its folder. */
function copy(from, to) {
  mkdirSync(path.dirname(to), { recursive: true });
  copyFileSync(from, to);
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(manualDir, { recursive: true });

const rendered = renderMarkdown(readFileSync(manualFile, 'utf8'), { linkBase: getLinkBase(root, manualFile) });
for (const image of rendered.images) {
  const imagePath = getPageImagePath(image);
  copy(path.join(docsDir, imagePath), path.join(manualDir, imagePath));
}

const css = buildPageCss({
  mainCss: readFileSync(path.join(srcDir, 'main.css'), 'utf8'),
  manualCss: readFileSync(path.join(srcDir, 'manual', 'manual.css'), 'utf8'),
});
const page = buildManualPage({ title: 'Anleitung FreeThrow Scoreboard', css, body: insertImagePaths(rendered) });
writeFileSync(path.join(manualDir, 'index.html'), page);
writeFileSync(path.join(outDir, 'index.html'), buildRedirectPage(`${MANUAL_PAGE_DIR}/`));

const fontDir = path.dirname(PAGE_FONT_PATH);
copy(path.join(publicDir, PAGE_FONT_PATH), path.join(manualDir, PAGE_FONT_PATH));
copy(path.join(publicDir, fontDir, 'LICENSE.txt'), path.join(manualDir, fontDir, 'LICENSE.txt'));
copy(path.join(publicDir, 'favicon.ico'), path.join(manualDir, 'favicon.ico'));

const manualPath = path.relative(root, path.join(manualDir, 'index.html'));
console.log(`Anleitung gebaut: ${manualPath} (${rendered.images.length} Bilder), index.html leitet weiter`);
