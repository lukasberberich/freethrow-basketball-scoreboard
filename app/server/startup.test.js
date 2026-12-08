import { describe, expect, it } from 'vitest';
import { getOpenCommand, getStartOptions } from './startup.js';

const argv = (...flags) => ['/usr/bin/node', '/repo/app/server/main.js', ...flags];

describe('getStartOptions', () => {
  it('runs locally without browser by default from the repo', () => {
    expect(getStartOptions(argv(), false)).toEqual({ isDevMode: false, host: false, openBrowser: false });
  });

  it('reads --dev, --host and --open from the repo', () => {
    expect(getStartOptions(argv('--dev', '--host', '--open'), false)).toEqual({
      isDevMode: true,
      host: true,
      openBrowser: true,
    });
  });

  it('listens in the network and opens the browser when packaged (started by double click)', () => {
    expect(getStartOptions(['C:\\Scoreboard\\freethrow-scoreboard.exe'], true)).toEqual({
      isDevMode: false,
      host: true,
      openBrowser: true,
    });
  });

  it('does not open the browser with --no-open', () => {
    expect(getStartOptions(['freethrow-scoreboard', '--no-open'], true).openBrowser).toBe(false);
    expect(getStartOptions(argv('--open', '--no-open'), false).openBrowser).toBe(false);
  });
});

describe('getOpenCommand', () => {
  const url = 'http://localhost:3000/controller';

  it('uses explorer on Windows, open on macOS and xdg-open elsewhere', () => {
    expect(getOpenCommand('win32', url)).toEqual({ command: 'explorer.exe', args: [url] });
    expect(getOpenCommand('darwin', url)).toEqual({ command: 'open', args: [url] });
    expect(getOpenCommand('linux', url)).toEqual({ command: 'xdg-open', args: [url] });
  });
});
