import { expect, playedSounds, test } from './fixtures.js';
import {
  CLOCK_STOPPED,
  gameClock,
  open,
  pauseClock,
  periodDisplay,
  selectPeriod,
  setGameClock,
  startStopButton,
} from './helpers.js';

const T0 = new Date('2026-03-01T18:00:00');

const timeoutButton = (page, team) => page.locator(`#${team} .timeout-button`);
const tol = (page, team) => page.locator(`#${team} .TOL-container .display`);
const earlyEndButton = (page) => page.locator('#early-end button');

test('der TIMEOUT-Knopf zeigt die Restzeit, VORZEITIG BEENDEN stoppt das Timeout', async ({ page }) => {
  await pauseClock(page, T0);
  await open(page, '/controller');
  await selectPeriod(page, 'Q 1');
  await expect(earlyEndButton(page)).toBeDisabled();
  await expect(tol(page, 'home')).toHaveText('2');

  await timeoutButton(page, 'home').click();
  await expect(timeoutButton(page, 'home')).toHaveText('60');
  await expect(tol(page, 'home')).toHaveText('1');
  // only one timeout at a time
  await expect(timeoutButton(page, 'home')).toBeDisabled();
  await expect(timeoutButton(page, 'away')).toBeDisabled();
  await expect(timeoutButton(page, 'away')).toHaveText('TIMEOUT');

  await page.clock.runFor(5000);
  await expect(timeoutButton(page, 'home')).toHaveText('55');

  await expect(earlyEndButton(page)).toHaveText('⏭ TIMEOUT');
  await earlyEndButton(page).click();
  await expect(timeoutButton(page, 'home')).toHaveText('TIMEOUT');
  await expect(timeoutButton(page, 'home')).toBeEnabled();
  await expect(timeoutButton(page, 'away')).toBeEnabled();
  // not given back
  await expect(tol(page, 'home')).toHaveText('1');
  await expect(earlyEndButton(page)).toBeDisabled();
  // no buzzer of the stopped timeout
  await page.clock.runFor(60_000);
  expect(await playedSounds(page)).toEqual([]);
});

test('der TIMEOUT-Knopf ist bei T.O.L 0 ausgegraut', async ({ page }) => {
  await open(page, '/controller');
  await selectPeriod(page, 'Q 1');
  await tol(page, 'away').click();
  const dialog = page.locator('dialog[open]');
  await dialog.locator('input').fill('0');
  await dialog.getByRole('button', { name: 'OK' }).click();
  await expect(timeoutButton(page, 'away')).toBeDisabled();
  await expect(timeoutButton(page, 'home')).toBeEnabled();
});

test('VORZEITIG BEENDEN beendet die Pause nach Bestätigung und stellt die nächste Periode ein', async ({ page }) => {
  await open(page, '/controller');
  await selectPeriod(page, 'Q 1 - PAUSE');
  await startStopButton(page).click();
  await expect(earlyEndButton(page)).toHaveText('⏭ PAUSE');

  await earlyEndButton(page).click();
  const confirm = page.locator('dialog.confirm-dialog');
  await expect(confirm).toContainText('PAUSE BEENDEN UND Q 2 EINSTELLEN?');
  await confirm.getByRole('button', { name: 'OK' }).click();

  await expect(periodDisplay(page)).toHaveText('Q 2');
  await expect(startStopButton(page)).toHaveText(CLOCK_STOPPED);
  await expect(gameClock(page)).toHaveText('10:00');
  await expect(earlyEndButton(page)).toBeDisabled();
});

test('VORZEITIG BEENDEN im PREGAME stellt die erste Periode ein, Abbrechen ändert nichts', async ({ page }) => {
  await open(page, '/controller');
  await expect(earlyEndButton(page)).toHaveText('⏭ PREGAME');

  await earlyEndButton(page).click();
  const confirm = page.locator('dialog.confirm-dialog');
  await expect(confirm).toContainText('PREGAME BEENDEN UND Q 1 EINSTELLEN?');
  await confirm.locator('.cancel').click();
  await expect(periodDisplay(page)).toHaveText('PREGAME');

  await earlyEndButton(page).click();
  await confirm.getByRole('button', { name: 'OK' }).click();
  await expect(periodDisplay(page)).toHaveText('Q 1');
  await expect(gameClock(page)).toHaveText('10:00');
});

test('die Pause lässt sich schon in den 3 s vor ihrem Start beenden', async ({ page }) => {
  await pauseClock(page, T0);
  await open(page, '/controller');
  await selectPeriod(page, 'Q 1');
  await setGameClock(page, { tenthSeconds: 5 });
  await startStopButton(page).click();
  await page.clock.runFor(1000);
  // period over, the pause starts in 3 s
  await expect(gameClock(page)).toHaveText('00.0');
  await expect(periodDisplay(page)).toHaveText('Q 1');
  await expect(earlyEndButton(page)).toHaveText('⏭ PAUSE');

  await earlyEndButton(page).click();
  await page.locator('dialog.confirm-dialog').getByRole('button', { name: 'OK' }).click();
  await expect(periodDisplay(page)).toHaveText('Q 2');

  // the pending pause start must not overwrite that
  await page.clock.runFor(5000);
  await expect(periodDisplay(page)).toHaveText('Q 2');
  await expect(startStopButton(page)).toHaveText(CLOCK_STOPPED);
  await expect(gameClock(page)).toHaveText('10:00');
});
