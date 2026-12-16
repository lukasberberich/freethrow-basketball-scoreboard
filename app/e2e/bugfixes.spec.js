import { expect, playedSounds, test } from './fixtures.js';
import {
  CLOCK_RUNNING,
  CLOCK_STOPPED,
  clickMenu,
  expectAlert,
  gameClock,
  open,
  openDialogs,
  pauseClock,
  periodDisplay,
  points,
  pointsButton,
  reload,
  selectPeriod,
  setGameClock,
  startStopButton,
  syncDisplay,
} from './helpers.js';

// Bugs fixed in "Various Bugfixes" (3b016d5) that only show in the browser; the pure parts are tested in Vitest.

const T0 = new Date('2026-12-16T18:30:20+01:00');

test('Punkte: +2 und gleich wieder 2× -1 lässt keine alten Punkte auf der Anzeige stehen', async ({ context }) => {
  const controller = await context.newPage();
  const view = await context.newPage();
  await pauseClock(controller, T0);
  await pauseClock(view, T0);
  await open(controller, '/controller');
  await open(view, '/view');
  await selectPeriod(controller, 'Q 1');

  await pointsButton(controller, 'home', '+2').click();
  await pointsButton(controller, 'home', '-1').click();
  await pointsButton(controller, 'home', '-1').click();
  await syncDisplay(controller, view);

  // the "+2" animation would swap in its number after 1 s and end after 2 s
  await view.clock.runFor(3000);
  await expect(points(view, 'home')).toHaveText('0');
  await expect(points(controller, 'home')).toHaveText('0');
});

test('Leertaste startet die Gameclock nicht, solange ein Dialog offen ist', async ({ page }) => {
  await open(page, '/controller');
  await selectPeriod(page, 'Q 1');

  // focus on a select (period, game clock) or on a button (confirm dialog)
  const dialogs = [
    ['dialog.period-dialog', () => periodDisplay(page).click()],
    ['dialog.gameclock-dialog', () => gameClock(page).click()],
    ['dialog.confirm-dialog', () => clickMenu(page, 'RESET GAME')],
  ];
  for (const [selector, openDialog] of dialogs) {
    await openDialog();
    const dialog = page.locator(selector);
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Space');
    await expect(startStopButton(page)).toHaveText(CLOCK_STOPPED);
    // space may have pressed the focused button (cancel) and closed the dialog; on a select it opens its list, which
    // Escape would close instead of the dialog
    if (await dialog.isVisible()) {
      await dialog.locator('.cancel').click();
    }
    await expect(openDialogs(page)).toHaveCount(0);
  }

  // without a dialog the spacebar does toggle the clock
  await page.keyboard.press('Space');
  await expect(startStopButton(page)).toHaveText(CLOCK_RUNNING);
  await page.keyboard.press('Space');
  await expect(startStopButton(page)).toHaveText(CLOCK_STOPPED);
});

test('in den 3 s zwischen Periodenende und Pause sind Uhr, Periode und Spiel gesperrt', async ({ page }) => {
  await pauseClock(page, T0);
  await open(page, '/controller');
  await selectPeriod(page, 'Q 1');
  await setGameClock(page, { seconds: 1 });
  await startStopButton(page).click();
  await page.clock.runFor(1000);
  await expect(gameClock(page)).toHaveText('00.0');
  expect(await playedSounds(page)).toEqual(['buzzer_long.mp3']);

  // the clock stands, but the pause is about to start: every change by hand would be overwritten
  await periodDisplay(page).click();
  await expectAlert(page, 'GAMECLOCK LÄUFT');
  await gameClock(page).click();
  await expectAlert(page, 'GAMECLOCK NICHT EINSTELLBAR');
  await clickMenu(page, 'SPIELZEIT-EINSTELLUNGEN');
  await expectAlert(page, 'GAMECLOCK LÄUFT');
  await clickMenu(page, 'RESET GAME');
  await expectAlert(page, 'UHR MUSS ERST ANGEHALTEN WERDEN');

  await page.clock.runFor(3000);
  await expect(periodDisplay(page)).toHaveText('Q 1 - PAUSE');
  await expect(startStopButton(page)).toHaveText(CLOCK_RUNNING);
  await expect(gameClock(page)).toHaveText(/^0[12]:\d\d$/);
});

for (const tied of [true, false]) {
  test(`Neuladen nach Spielende spielt keinen Buzzer erneut (${tied ? 'unentschieden' : 'entschieden'})`, async ({
    page,
  }) => {
    await open(page, '/controller');
    await selectPeriod(page, 'Q 4');
    if (!tied) {
      await pointsButton(page, 'home', '+1').click();
    }
    await setGameClock(page, { tenthSeconds: 5 });
    await startStopButton(page).click();

    const overtimeDialog = page.locator('dialog.confirm-dialog');
    if (tied) {
      await expect(overtimeDialog).toBeVisible();
      await expect(overtimeDialog).toContainText('VERLÄNGERUNG STARTEN?');
      await overtimeDialog.locator('.cancel').click();
    }
    await expect(gameClock(page)).toHaveText('00.0');
    await expect(startStopButton(page)).toHaveText(CLOCK_STOPPED);
    expect(await playedSounds(page)).toEqual(['buzzer_long.mp3']);

    await reload(page);
    // time for the clock to tick, if it wrongly started again
    await page.waitForTimeout(500);
    expect(await playedSounds(page)).toEqual([]);
    await expect(openDialogs(page)).toHaveCount(0);
    await expect(gameClock(page)).toHaveText('00.0');
    await expect(startStopButton(page)).toHaveText(CLOCK_STOPPED);
  });
}

test('Sponsoren abspielen ohne Sponsoren lässt die Anzeige unverändert', async ({ context }) => {
  const controller = await context.newPage();
  const view = await context.newPage();
  await open(controller, '/controller');
  await open(view, '/view');
  await selectPeriod(controller, 'Q 1');

  await controller.locator('#sponsors').getByRole('button', { name: '⏵' }).click();
  await expectAlert(controller, 'KEINE SPONSOREN');
  await syncDisplay(controller, view);

  // with sponsors playing, the team blocks shrink to make room for the carousel (rs-4 instead of rs-12)
  await expect(view.locator('#home')).toHaveClass(/\brs-12\b/);
  await expect(view.locator('#away')).toHaveClass(/\brs-12\b/);
});

test.describe('PREGAME bis zu einer Uhrzeit', () => {
  test.use({ timezoneId: 'Europe/Berlin' });

  test('eine Uhrzeit in der laufenden Minute wird abgelehnt, eine spätere gestartet', async ({ page }) => {
    await pauseClock(page, T0); // 18:30:20
    await open(page, '/controller');
    await expect(periodDisplay(page)).toHaveText('PREGAME');

    await gameClock(page).click();
    const dialog = page.locator('dialog.gameclock-dialog');
    await dialog.locator('select').first().selectOption('uhrzeit');
    await dialog.locator('input[name="uhrzeit"]').fill('18:30');
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expectAlert(page, 'UHRZEIT LIEGT IN DER VERGANGENHEIT');
    await expect(startStopButton(page)).toHaveText(CLOCK_STOPPED);
    await expect(periodDisplay(page)).toHaveText('PREGAME');

    // the dialog stays open for another time
    await dialog.locator('input[name="uhrzeit"]').fill('18:45');
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect(dialog).not.toBeVisible();
    await expect(startStopButton(page)).toHaveText(CLOCK_RUNNING);
    await expect(gameClock(page)).toHaveText('14:40');
    await page.clock.runFor(1000);
    await expect(gameClock(page)).toHaveText('14:39');
    await expect(periodDisplay(page)).toHaveText('PREGAME');
  });
});
