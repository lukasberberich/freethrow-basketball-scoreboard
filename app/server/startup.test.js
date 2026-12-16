import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getOpenCommand, getStartOptions } from './startup.js';

const argv = (...flags) => ['/usr/bin/node', '/repo/app/server/main.js', ...flags];
const cwd = path.join(path.sep, 'repo');

describe('getStartOptions', () => {
  it('runs locally without browser by default from the repo', () => {
    expect(getStartOptions(argv(), false, cwd)).toEqual({
      isDevMode: false,
      host: false,
      openBrowser: false,
      port: 3000,
      dataDir: null,
    });
  });

  it('reads --dev, --host and --open from the repo', () => {
    expect(getStartOptions(argv('--dev', '--host', '--open'), false, cwd)).toEqual({
      isDevMode: true,
      host: true,
      openBrowser: true,
      port: 3000,
      dataDir: null,
    });
  });

  it('listens in the network and opens the browser when packaged (started by double click)', () => {
    expect(getStartOptions(['C:\\Scoreboard\\freethrow-scoreboard.exe'], true, cwd)).toEqual({
      isDevMode: false,
      host: true,
      openBrowser: true,
      port: 3000,
      dataDir: null,
    });
  });

  it('does not open the browser with --no-open', () => {
    expect(getStartOptions(['freethrow-scoreboard', '--no-open'], true, cwd).openBrowser).toBe(false);
    expect(getStartOptions(argv('--open', '--no-open'), false, cwd).openBrowser).toBe(false);
  });

  it('reads --data-dir <folder> and --data-dir=<folder> as an absolute path', () => {
    const absolute = path.join(path.sep, 'tmp', 'scoreboard-test');
    expect(getStartOptions(argv('--data-dir', absolute), false, cwd).dataDir).toBe(absolute);
    expect(getStartOptions(argv('--data-dir=' + absolute, '--dev'), false, cwd)).toEqual({
      isDevMode: true,
      host: false,
      openBrowser: false,
      port: 3000,
      dataDir: absolute,
    });
  });

  it('resolves a relative --data-dir against the working directory', () => {
    expect(getStartOptions(argv('--data-dir', 'testdaten'), false, cwd).dataDir).toBe(path.join(cwd, 'testdaten'));
  });

  it('takes the last --data-dir', () => {
    expect(getStartOptions(argv('--data-dir', 'a', '--data-dir=b'), false, cwd).dataDir).toBe(path.join(cwd, 'b'));
  });
  it('reads --port <n> and --port=<n>', () => {
    expect(getStartOptions(argv('--port', '3100'), false, cwd).port).toBe(3100);
    expect(getStartOptions(argv('--port=80', '--dev'), false, cwd)).toMatchObject({ isDevMode: true, port: 80 });
    expect(getStartOptions(['freethrow-scoreboard', '--port', '8000'], true, cwd).port).toBe(8000);
  });

  it('refuses --port without a valid port', () => {
    expect(() => getStartOptions(argv('--port'), false, cwd)).toThrow('--port braucht einen Wert');
    expect(() => getStartOptions(argv('--port', '--dev'), false, cwd)).toThrow('--port braucht einen Wert');
    for (const value of ['0', '65536', '-1', '30.5', 'abc', '3000x']) {
      expect(() => getStartOptions(argv('--port', value), false, cwd)).toThrow('--port braucht eine Zahl');
    }
    expect(getStartOptions(argv('--port', '65535'), false, cwd).port).toBe(65535);
  });

  it('refuses --data-dir without a folder', () => {
    expect(() => getStartOptions(argv('--data-dir'), false, cwd)).toThrow('--data-dir braucht einen Wert');
    expect(() => getStartOptions(argv('--data-dir='), false, cwd)).toThrow('--data-dir braucht einen Wert');
    expect(() => getStartOptions(argv('--data-dir', '--dev'), false, cwd)).toThrow('--data-dir braucht einen Wert');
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
