import { expect, test } from './fixtures.js';
import { open, periodDisplay, points, pointsButton, reload, selectPeriod } from './helpers.js';

test('alle Seiten laden ohne Fehler', async ({ page }) => {
  for (const [route, title] of [
    ['/controller', 'Scoreboard - Controller'],
    ['/view', 'Scoreboard - View'],
    ['/stream', 'Scoreboard - Stream'],
  ]) {
    await page.goto(route);
    await expect(page).toHaveTitle(title);
  }
  await page.goto('/doc');
  await expect(page.locator('.manual h1').first()).toBeVisible();
});

test('Punkte aus dem Controller erscheinen auf Anzeige und Stream', async ({ context }) => {
  const controller = await context.newPage();
  const view = await context.newPage();
  const stream = await context.newPage();
  await open(controller, '/controller');
  await open(view, '/view');
  await open(stream, '/stream');

  // PREGAME shows no points on the displays
  await selectPeriod(controller, 'Q 1');

  await pointsButton(controller, 'home', '+2').click();
  await pointsButton(controller, 'away', '+3').click();
  await expect(points(controller, 'home')).toHaveText('2');
  await expect(points(controller, 'away')).toHaveText('3');

  for (const display of [view, stream]) {
    await expect(points(display, 'home')).toHaveText('2');
    await expect(points(display, 'away')).toHaveText('3');
  }
});

test('der Spielstand bleibt nach einem Neuladen erhalten', async ({ page }) => {
  await open(page, '/controller');
  await selectPeriod(page, 'Q 1');
  await pointsButton(page, 'home', '+1').click();
  await expect(points(page, 'home')).toHaveText('1');

  await reload(page);
  await expect(points(page, 'home')).toHaveText('1');
  await expect(periodDisplay(page)).toHaveText('Q 1');
});

test('jeder Test beginnt mit einem neuen Spiel', async ({ page }) => {
  await open(page, '/controller');
  await expect(points(page, 'home')).toHaveText('0');
  await expect(points(page, 'away')).toHaveText('0');
  await expect(periodDisplay(page)).toHaveText('PREGAME');
});
