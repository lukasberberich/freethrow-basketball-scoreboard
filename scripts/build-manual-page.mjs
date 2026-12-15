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
 * Usage: node scripts/build-manual-page.mjs [--version <tag or version>]     (needs `npm install --prefix app`)
 * The version is shown below the title; without --version it is the root package.json's (in GitHub Actions on a tag:
 * the tag's). Deployed by .github/workflows/pages.yml with the latest v* tag.
 */
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { getLinkBase, insertVersion, renderMarkdown } from '../app/markdown.js';
import {
  MANUAL_PAGE_DIR,
  PAGE_FONT_PATH,
  buildManualPage,
  buildPageCss,
  buildRedirectPage,
  getPageImagePath,
  insertImagePaths,
} from '../app/manualPage.js';
import { getReleaseVersion, tagToVersion } from '../app/version.js';

const root = path.join(import.meta.dirname, '..');
const docsDir = path.join(root, 'docs');
const manualFile = path.join(docsDir, 'Anleitung.md');
const publicDir = path.join(root, 'app', 'client', 'public');
const srcDir = path.join(root, 'app', 'client', 'src');
const outDir = path.join(root, 'build', 'pages');
const manualDir = path.join(outDir, MANUAL_PAGE_DIR);

const { values: args } = parseArgs({ options: { version: { type: 'string' } } });
const packageVersion = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).version;
const version = args.version ? tagToVersion(args.version) : getReleaseVersion(process.env, packageVersion);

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
const body = insertVersion(insertImagePaths(rendered), version);
const page = buildManualPage({ title: 'Anleitung FreeThrow Scoreboard', css, body });
writeFileSync(path.join(manualDir, 'index.html'), page);
writeFileSync(path.join(outDir, 'index.html'), buildRedirectPage(`${MANUAL_PAGE_DIR}/`));

const fontDir = path.dirname(PAGE_FONT_PATH);
copy(path.join(publicDir, PAGE_FONT_PATH), path.join(manualDir, PAGE_FONT_PATH));
copy(path.join(publicDir, fontDir, 'LICENSE.txt'), path.join(manualDir, fontDir, 'LICENSE.txt'));
copy(path.join(publicDir, 'favicon.ico'), path.join(manualDir, 'favicon.ico'));

const manualPath = path.relative(root, path.join(manualDir, 'index.html'));
console.log(`Anleitung ${version} gebaut: ${manualPath} (${rendered.images.length} Bilder), index.html leitet weiter`);
