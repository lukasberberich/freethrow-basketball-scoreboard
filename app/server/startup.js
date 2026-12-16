import path from 'node:path';

/**
 * Command line options of the server. The packaged version (Node SEA, see scripts/package.js) is started by a double
 * click on the executable, without arguments, so it always listens in the network (like --host) and opens controller
 * and view in the browser (like --open); --no-open turns that off.
 *
 * `--data-dir <folder>` (or `--data-dir=<folder>`) keeps db/, uploads/ and config.json in that folder instead of the
 * default one (see paths.js), e.g. a fresh temp folder for browser tests. A relative folder is resolved against cwd.
 *
 * @param {string[]} argv process.argv
 * @param {boolean} isPackaged
 * @param {string} cwd process.cwd()
 * @returns {{ isDevMode: boolean, host: boolean, openBrowser: boolean, dataDir: string | null }}
 *   dataDir: absolute path, null = default
 * @throws {Error} when --data-dir has no folder
 */
export function getStartOptions(argv, isPackaged, cwd) {
  return {
    isDevMode: argv.includes('--dev'),
    host: isPackaged || argv.includes('--host'),
    openBrowser: (isPackaged || argv.includes('--open')) && !argv.includes('--no-open'),
    dataDir: getDataDirOption(argv, cwd),
  };
}

const DATA_DIR_FLAG = '--data-dir';

function getDataDirOption(argv, cwd) {
  let value = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === DATA_DIR_FLAG) {
      value = argv[i + 1] ?? '';
      i++;
    } else if (argv[i].startsWith(DATA_DIR_FLAG + '=')) {
      value = argv[i].slice(DATA_DIR_FLAG.length + 1);
    }
  }
  if (value === null) {
    return null;
  }
  if (value === '' || value.startsWith('--')) {
    throw new Error(DATA_DIR_FLAG + ' braucht einen Ordner, z.B. ' + DATA_DIR_FLAG + ' ./testdaten');
  }
  return path.resolve(cwd, value);
}

/** Pages opened in the browser on start (--open), in this order. */
export const START_PAGES = ['/controller', '/view'];

/**
 * Command that opens a URL in the default browser.
 *
 * @param {NodeJS.Platform} platform process.platform
 * @param {string} url
 * @returns {{ command: string, args: string[] }}
 */
export function getOpenCommand(platform, url) {
  if (platform === 'win32') {
    return { command: 'explorer.exe', args: [url] };
  }
  if (platform === 'darwin') {
    return { command: 'open', args: [url] };
  }
  return { command: 'xdg-open', args: [url] };
}
