/**
 * Command line options of the server. The packaged version (Node SEA, see scripts/package.js) is started by a double
 * click on the executable, without arguments, so it always listens in the network (like --host) and opens controller
 * and view in the browser (like --open); --no-open turns that off.
 *
 * @param {string[]} argv process.argv
 * @param {boolean} isPackaged
 * @returns {{ isDevMode: boolean, host: boolean, openBrowser: boolean }}
 */
export function getStartOptions(argv, isPackaged) {
  return {
    isDevMode: argv.includes('--dev'),
    host: isPackaged || argv.includes('--host'),
    openBrowser: (isPackaged || argv.includes('--open')) && !argv.includes('--no-open'),
  };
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
