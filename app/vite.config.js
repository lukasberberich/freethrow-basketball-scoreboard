import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import solidPlugin from 'vite-plugin-solid';
import { markdownHtml } from './markdown.js';
import { getReleaseVersion } from './version.js';
// import devtools from 'solid-devtools/vite';

const appDir = fileURLToPath(new URL('.', import.meta.url));
const repoDir = fileURLToPath(new URL('..', import.meta.url));
// shown in the manual (/doc); the same version as the packaged executable (scripts/package.js)
const rootPackage = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const version = getReleaseVersion(process.env, rootPackage.version);

export default defineConfig({
  // the client (index.html, src/, public/) lives in client/, the server in server/
  root: fileURLToPath(new URL('./client', import.meta.url)),
  plugins: [
    /*
    Uncomment the following line to enable solid-devtools.
    For more info see https://github.com/thetarnav/solid-devtools/tree/main/packages/extension#readme
    */
    // devtools(),
    solidPlugin(),
    // `import html from '.../file.md?html'`: the manual (docs/Anleitung.md) as HTML, rendered at build time
    markdownHtml({ repoDir, version }),
  ],
  server: {
    port: 4200,
    // listen on IPv4 and IPv6; otherwise Node may bind only [::1] and devcontainer port forwarding (127.0.0.1) fails
    host: true,
    // the manual and its screenshots live in docs/, outside the app package (Vite only allows app/ by default)
    fs: {
      allow: [appDir, fileURLToPath(new URL('../docs', import.meta.url))],
    },
    // Uploads live in data/uploads, which only the Node server serves.
    // 127.0.0.1, not localhost: the Node server binds IPv4 only.
    proxy: {
      '^/(logos|sponsors|backgrounds|sounds)/': 'http://127.0.0.1:3000',
    },
  },
  build: {
    target: 'esnext',
    outDir: fileURLToPath(new URL('./dist', import.meta.url)),
    // dist is outside the Vite root (client/), so Vite would not empty it on its own
    emptyOutDir: true,
  },
  test: {
    // all tests in app/, not only in the Vite root (client/)
    dir: appDir,
    // logic tests only; vite-plugin-solid would otherwise switch to jsdom (not installed)
    environment: 'node',
  },
});
