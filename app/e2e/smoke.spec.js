import { expect, test } from './fixtures.js';

/** Selects a period in the controller's period dialog (label as in gametime.js, e.g. 'Q 1'). */
async function selectPeriod(controller, label) {
  await controller.locator('#period .display').click();
  const dialog = controller.locator('dialog.period-dialog');
  await dialog.locator('select').selectOption({ label });
  await dialog.getByRole('button', { name: 'OK' }).click();
  await expect(dialog).not.toBeVisible();
}

const points = (page, team) => page.locator(`#${team} .points-container .display`);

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
  await controller.goto('/controller');
  await view.goto('/view');
  await stream.goto('/stream');

  // PREGAME shows no points on the displays
  await selectPeriod(controller, 'Q 1');

  await controller.locator('#home').getByRole('button', { name: '+2', exact: true }).click();
  await controller.locator('#away').getByRole('button', { name: '+3', exact: true }).click();
  await expect(points(controller, 'home')).toHaveText('2');
  await expect(points(controller, 'away')).toHaveText('3');

  for (const display of [view, stream]) {
    await expect(points(display, 'home')).toHaveText('2');
    await expect(points(display, 'away')).toHaveText('3');
  }
});

test('der Spielstand bleibt nach einem Neuladen erhalten', async ({ page }) => {
  await page.goto('/controller');
  await selectPeriod(page, 'Q 1');
  await page.locator('#home').getByRole('button', { name: '+1', exact: true }).click();
  await expect(points(page, 'home')).toHaveText('1');

  await page.reload();
  await expect(points(page, 'home')).toHaveText('1');
  await expect(page.locator('#period .display')).toHaveText('Q 1');
});

test('jeder Test beginnt mit einem neuen Spiel', async ({ page }) => {
  await page.goto('/controller');
  await expect(points(page, 'home')).toHaveText('0');
  await expect(points(page, 'away')).toHaveText('0');
  await expect(page.locator('#period .display')).toHaveText('PREGAME');
});
