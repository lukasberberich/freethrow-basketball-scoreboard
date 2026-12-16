import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test as base, expect } from '@playwright/test';

const SERVER_MAIN = fileURLToPath(new URL('../server/main.js', import.meta.url));
// printed by main.js once the server listens
const READY_TEXT = 'Scoreboard ist unter';
const START_TIMEOUT = 10_000;

/**
 * Playwright `test` with a scoreboard per test:
 * - `scoreboard`: own server (app/server/main.js on app/dist) with a free port and a fresh, empty data folder, so every
 *   test starts with a new game and no uploads; `baseURL` points to it (`page.goto('/controller')`).
 * - every page of the test records the sounds it plays (`playedSounds(page)`), the buzzers only play on the controller.
 * - a JavaScript error on any page (`pageerror`) fails the test.
 */
export const test = base.extend({
  scoreboard: async ({}, use, testInfo) => {
    const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'scoreboard-e2e-'));
    const port = await getFreePort();
    const server = await startServer(port, dataDir);
    try {
      await use({ url: `http://127.0.0.1:${port}`, port, dataDir });
    } finally {
      await stopServer(server.process);
      if (testInfo.status !== testInfo.expectedStatus) {
        await testInfo.attach('server.log', { body: server.output(), contentType: 'text/plain' });
      }
      await fs.rm(dataDir, { recursive: true, force: true });
    }
  },

  baseURL: async ({ scoreboard }, use) => {
    await use(scoreboard.url);
  },

  context: async ({ context }, use) => {
    const errors = [];
    context.on('weberror', (error) => errors.push(error.error().message));
    await context.addInitScript(recordPlayedSounds);
    await use(context);
    expect(errors, 'JavaScript-Fehler auf einer Seite').toEqual([]);
  },
});

export { expect };

/** File names (without folder and ?v=) of the sounds a page has played so far, in order. */
export async function playedSounds(page) {
  const sources = await page.evaluate(() => window.__playedSounds);
  return sources.map((src) => decodeURIComponent(new URL(src).pathname.split('/').pop()));
}

/** Runs in every page before its own scripts: wraps play() so tests can see which sounds were started. */
function recordPlayedSounds() {
  window.__playedSounds = [];
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...args) {
    window.__playedSounds.push(this.currentSrc || this.src);
    return play.apply(this, args);
  };
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.unref();
    probe.on('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

/** Starts the server and waits until it listens; rejects with its output if it exits or does not start in time. */
function startServer(port, dataDir) {
  const child = spawn(process.execPath, [SERVER_MAIN, '--port', String(port), '--data-dir', dataDir], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  const result = { process: child, output: () => output };
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`Server startet nicht innerhalb von ${START_TIMEOUT} ms:\n${output}`));
    }, START_TIMEOUT);
    const onData = (data) => {
      output += data;
      if (output.includes(READY_TEXT)) {
        clearTimeout(timer);
        resolve(result);
      }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Server beendet (Code ${code}):\n${output}`));
    });
  });
}

function stopServer(child) {
  if (child.exitCode !== null) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    child.once('exit', () => resolve());
    child.kill();
  });
}
