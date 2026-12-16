import { fileURLToPath } from 'node:url';
import { build } from 'vite';

/**
 * Builds the client into app/dist once per run, so the test servers serve the current code, as in the release.
 * E2E_SKIP_BUILD=1 skips it (e.g. while writing tests, when the client has not changed).
 */
export default async function globalSetup() {
  if (process.env.E2E_SKIP_BUILD) {
    return;
  }
  await build({
    configFile: fileURLToPath(new URL('../vite.config.js', import.meta.url)),
    logLevel: 'warn',
  });
}
