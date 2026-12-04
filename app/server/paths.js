import path from 'node:path';

/**
 * Folders and files of the server, independent of the working directory.
 *
 * - staticDir: built client + bundled assets (audio, fonts, ...). Repo: app/dist, with --dev
 *   app/client/public (no build needed, the Vite dev server serves the app). Packaged: public/ next to the executable.
 * - dataDir: runtime data (db/, uploads/, config.json). Repo: data/ at the repo root, in dev mode too (the Vite dev
 *   server forwards upload URLs to the Node server). Packaged: the folder of the executable.
 *
 * @param {{ isPackaged: boolean, isDevMode: boolean, execPath: string, serverDir: string }} options
 *   execPath: process.execPath (the .exe when packaged); serverDir: the folder of main.js (app/server)
 */
export function resolvePaths({ isPackaged, isDevMode, execPath, serverDir }) {
  let staticDir;
  let dataDir;
  if (isPackaged) {
    dataDir = path.dirname(execPath);
    staticDir = path.join(dataDir, 'public');
  } else {
    const appDir = path.join(serverDir, '..');
    dataDir = path.join(appDir, '..', 'data');
    staticDir = isDevMode ? path.join(appDir, 'client', 'public') : path.join(appDir, 'dist');
  }
  return {
    staticDir,
    dataDir,
    // user uploads (logos, sponsors, backgrounds); never in staticDir, because `vite build` empties app/dist
    uploadDir: path.join(dataDir, 'uploads'),
    dbDir: path.join(dataDir, 'db'),
    configPath: path.join(dataDir, 'config.json'),
  };
}
