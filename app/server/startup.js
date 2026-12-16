import path from 'node:path';

/** Port of the HTTP server and its WebSocket (shared/websocket.js) without --port. */
export const DEFAULT_PORT = 3000;

/**
 * Command line options of the server. The packaged version (Node SEA, see scripts/package.js) is started by a double
 * click on the executable, without arguments, so it always listens in the network (like --host) and opens controller
 * and view in the browser (like --open); --no-open turns that off.
 *
 * Options with a value take it as the next argument or after `=` (`--port 3100`, `--port=3100`); the last one wins.
 * - `--port <n>`: port of the HTTP server and its WebSocket (default DEFAULT_PORT), e.g. a free one for browser tests.
 * - `--data-dir <folder>`: keeps db/, uploads/ and config.json in that folder instead of the default one (see
 *   paths.js), e.g. a fresh temp folder for browser tests. A relative folder is resolved against cwd.
 *
 * @param {string[]} argv process.argv
 * @param {boolean} isPackaged
 * @param {string} cwd process.cwd()
 * @returns {{ isDevMode: boolean, host: boolean, openBrowser: boolean, port: number, dataDir: string | null }}
 *   dataDir: absolute path, null = default
 * @throws {Error} (German message for the console) when --port or --data-dir has no valid value
 */
export function getStartOptions(argv, isPackaged, cwd) {
  const port = getValueOption(argv, '--port');
  const dataDir = getValueOption(argv, '--data-dir');
  return {
    isDevMode: argv.includes('--dev'),
    host: isPackaged || argv.includes('--host'),
    openBrowser: (isPackaged || argv.includes('--open')) && !argv.includes('--no-open'),
    port: port === null ? DEFAULT_PORT : parsePort(port),
    dataDir: dataDir === null ? null : path.resolve(cwd, dataDir),
  };
}

/** Value of `--flag <value>` or `--flag=<value>` (the last one), null if the flag is missing. */
function getValueOption(argv, flag) {
  let value = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === flag) {
      value = argv[i + 1] ?? '';
      i++;
    } else if (argv[i].startsWith(flag + '=')) {
      value = argv[i].slice(flag.length + 1);
    }
  }
  if (value !== null && (value === '' || value.startsWith('--'))) {
    throw new Error(flag + ' braucht einen Wert, z.B. ' + flag + ' ' + VALUE_EXAMPLES[flag]);
  }
  return value;
}

const VALUE_EXAMPLES = { '--port': '3100', '--data-dir': './testdaten' };

function parsePort(value) {
  const port = Number(value);
  if (!/^\d+$/.test(value) || port < 1 || port > 65535) {
    throw new Error('--port braucht eine Zahl von 1 bis 65535, nicht ' + value);
  }
  return port;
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
