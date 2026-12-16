import { expect, test } from './fixtures.js';
import { clockField, gameClock, open, periodDisplay, selectPeriod, setGameClock } from './helpers.js';

test.describe('Gameclock-Dialog', () => {
  /** Expects the fields to show minutes, seconds and tenths. */
  async function expectFields(page, minutes, seconds, tenthSeconds) {
    await expect(clockField(page, 'Minuten')).toHaveValue(minutes);
    await expect(clockField(page, 'Sekunden')).toHaveValue(seconds);
    await expect(clockField(page, 'Zehntel')).toHaveValue(tenthSeconds);
  }

  test('in ein Feld klicken und tippen, Enter übernimmt', async ({ page }) => {
    await open(page, '/controller');
    await selectPeriod(page, 'Q 1');
    await gameClock(page).click();
    const dialog = page.locator('dialog.gameclock-dialog');
    await expectFields(page, '15', '00', '0');
    await expect(clockField(page, 'Minuten')).toBeFocused();

    // a click selects the field's content, so typing replaces it
    await clockField(page, 'Sekunden').click();
    await page.keyboard.type('45');
    await clockField(page, 'Minuten').click();
    await page.keyboard.type('4');
    await expectFields(page, '4', '45', '0');
    // not above 59 seconds, no letters
    await clockField(page, 'Sekunden').click();
    await page.keyboard.type('7x5');
    await expect(clockField(page, 'Sekunden')).toHaveValue('59');
    await clockField(page, 'Zehntel').click();
    await page.keyboard.type('5');
    // leaving a field shows it with two digits again
    await expect(clockField(page, 'Minuten')).toHaveValue('04');
    await page.keyboard.press('Enter');
    await expect(dialog).not.toBeVisible();
    await expect(gameClock(page)).toHaveText('05:00');
  });

  test('▲ / ▼ mit Übertrag, Pfeiltasten und Mausrad', async ({ page }) => {
    await open(page, '/controller');
    await selectPeriod(page, 'Q 2');
    await setGameClock(page, { minutes: 10 });
    await gameClock(page).click();
    const dialog = page.locator('dialog.gameclock-dialog');

    await dialog.getByRole('button', { name: 'Zehntel minus' }).click();
    await expectFields(page, '09', '59', '9');
    await dialog.getByRole('button', { name: 'Sekunden plus' }).click();
    await expectFields(page, '10', '00', '9');
    await dialog.getByRole('button', { name: 'Minuten minus' }).click();
    await expectFields(page, '09', '00', '9');

    await clockField(page, 'Sekunden').click();
    await page.keyboard.press('ArrowDown');
    await expectFields(page, '08', '59', '9');

    await clockField(page, 'Minuten').hover();
    await page.mouse.wheel(0, -100);
    await expectFields(page, '09', '59', '9');

    // Abbrechen keeps the clock
    await dialog.locator('.cancel').click();
    await expect(gameClock(page)).toHaveText('10:00');
  });
});

test('Periodendialog: Kacheln mit der aktuellen Periode markiert', async ({ page }) => {
  await open(page, '/controller');
  await expect(periodDisplay(page)).toHaveText('PREGAME');

  await periodDisplay(page).click();
  const dialog = page.locator('dialog.period-dialog');
  await expect(dialog.getByRole('button', { name: 'PREGAME', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await dialog.getByRole('button', { name: 'Q 3 - PAUSE', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(periodDisplay(page)).toHaveText('Q 3 - PAUSE');

  await periodDisplay(page).click();
  await expect(dialog.getByRole('button', { name: 'Q 3 - PAUSE', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(dialog.getByRole('button', { name: 'Q 3', exact: true })).toHaveAttribute('aria-pressed', 'false');
  // overtimes only up to OT 5
  await expect(dialog.getByRole('button', { name: 'OT 5', exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'OT 6', exact: true })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'OT 1', exact: true }).click();
  await expect(periodDisplay(page)).toHaveText('OT 1');
});
