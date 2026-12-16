import { expect } from './fixtures.js';

/**
 * Opens a route and waits until the page's WebSocket has answered all `READ.*` of its `init()`. Without this, an answer
 * arriving late could overwrite what the test just did (e.g. the period it selected).
 *
 * With a paused fake clock (`pauseClock`), reconnecting-websocket only connects once its timer runs, so the clock is
 * moved on a little.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} route e.g. '/controller'
 */
export async function open(page, route) {
  await whileConnecting(page, () => page.goto(route));
}

/** Reloads the page, like `open`. */
export async function reload(page) {
  await whileConnecting(page, () => page.reload());
}

async function whileConnecting(page, navigate) {
  const ready = waitForInitReplies(page);
  await navigate();
  if (pausedPages.has(page)) {
    await page.clock.runFor(10);
  }
  await ready;
}

/**
 * Resolves once every open WebSocket of the page has had all its READ.* answered. The controller's live preview (an
 * iframe with /view) opens a second one; the page's own socket opens first, so it is always among them.
 */
function waitForInitReplies(page) {
  return new Promise((resolve) => {
    const sockets = [];
    const check = () => {
      if (sockets.every((s) => s.reads > 0 && s.replies >= s.reads)) {
        page.off('websocket', onSocket);
        resolve();
      }
    };
    const onSocket = (ws) => {
      // init() sends all READ.* at once on open; the server answers each one once
      const socket = { reads: 0, replies: 0 };
      sockets.push(socket);
      ws.on('framesent', (frame) => {
        if (String(frame.payload).includes('"action":"READ.')) {
          socket.reads++;
        }
      });
      ws.on('framereceived', () => {
        socket.replies++;
        check();
      });
      // e.g. the preview's iframe, removed again once the controller read that the preview is off
      ws.on('close', () => {
        sockets.splice(sockets.indexOf(socket), 1);
        check();
      });
    };
    page.on('websocket', onSocket);
  });
}

/** Pages with a paused fake clock (pauseClock). */
const pausedPages = new WeakSet();

/**
 * Fake clock that only moves with `page.clock.runFor(ms)` (Date, setTimeout, setInterval), from `time` on; call before
 * `open`. It stays in place across reloads. Pages that work together (controller and view) need the same time, the
 * displays compute a running clock from the controller's message time.
 *
 * @param {import('@playwright/test').Page} page
 * @param {Date} time
 */
export async function pauseClock(page, time) {
  await page.clock.install({ time });
  await page.clock.pauseAt(time);
  pausedPages.add(page);
}

/** The menu (⋮) of the controller opens on hover. */
export async function clickMenu(controller, label) {
  await controller.locator('#menu .dropbtn').hover();
  await controller.locator('#menu .dropdown-content').getByText(label, { exact: true }).click();
}

/** Selects a period in the controller's period dialog (label as in gametime.js, e.g. 'Q 1' or 'Q 1 - PAUSE'). */
export async function selectPeriod(controller, label) {
  await controller.locator('#period .display').click();
  const dialog = controller.locator('dialog.period-dialog');
  await dialog.getByRole('button', { name: label, exact: true }).click();
  await expect(dialog).not.toBeVisible();
}

/** Sets the stopped game clock with its dialog (mode "Ablaufzeit"), by typing into its fields. */
export async function setGameClock(controller, { minutes = 0, seconds = 0, tenthSeconds = 0 }) {
  await gameClock(controller).click();
  const dialog = controller.locator('dialog.gameclock-dialog');
  await clockField(controller, 'Minuten').fill(String(minutes));
  await clockField(controller, 'Sekunden').fill(String(seconds));
  await clockField(controller, 'Zehntel').fill(String(tenthSeconds));
  await dialog.getByRole('button', { name: 'OK' }).click();
  await expect(dialog).not.toBeVisible();
}

/** A field of the game clock dialog: 'Minuten', 'Sekunden' or 'Zehntel'. */
export const clockField = (controller, name) =>
  controller.locator('dialog.gameclock-dialog').getByRole('textbox', { name, exact: true });

/** Expects the alert dialog with this title and closes it with OK. */
export async function expectAlert(page, title) {
  const dialog = page.locator('dialog.alert-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('h4')).toHaveText(title);
  await dialog.getByRole('button', { name: 'OK' }).click();
  await expect(dialog).not.toBeVisible();
}

export const points = (page, team) => page.locator(`#${team} .points-container .display`);
export const pointsButton = (controller, team, label) =>
  controller.locator(`#${team}`).getByRole('button', { name: label, exact: true });
export const gameClock = (controller) => controller.locator('#game-clock .game-clock-time');
export const periodDisplay = (controller) => controller.locator('#period .display');
export const startStopButton = (controller) => controller.locator('#game-clock .time-button');
export const openDialogs = (page) => page.locator('dialog[open]');

/** Labels of the start/stop button: the symbol shows what a click does. */
export const CLOCK_STOPPED = '⏵';
export const CLOCK_RUNNING = '⏸';
export const fouls = (view, team) => view.locator(`#${team} .fouls-container .display`);
export const foulButton = (controller, team) =>
  controller.locator(`#${team} .foul-container`).getByRole('button', { name: '+', exact: true });

/**
 * Waits until the display has received everything the controller sent so far: adds a foul (shown at once, unlike
 * points) and waits for it. The server relays in order, so all earlier messages have arrived then.
 *
 * @param {'home' | 'away'} team the team whose fouls may change
 */
export async function syncDisplay(controller, display, team = 'away') {
  const current = Number(await fouls(display, team).textContent());
  await foulButton(controller, team).click();
  await expect(fouls(display, team)).toHaveText(String(current + 1));
}
