import fs from 'node:fs';
import { expect, test } from './fixtures.js';
import { clickMenu, open, reload, selectPeriod } from './helpers.js';

const sponsorDialog = (controller) => controller.locator('dialog.sponsor-settings-dialog');
const sponsorRow = (controller, file) => sponsorDialog(controller).locator('.sponsor').filter({ hasText: file });
const sponsorToggle = (controller) => controller.locator('#sponsors .sponsors-toggle');

/** A small image file for the file input (SVG: the controller rasterizes it, stored as <name>.png). */
function sponsorImage(name, color) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><rect width="40" height="20" fill="${color}"/></svg>`;
  return { name: `${name}.svg`, mimeType: 'image/svg+xml', buffer: Buffer.from(svg) };
}

/** Uploads sponsors through the dialog (menu SPONSOREN-EINSTELLUNGEN), which stays open. */
async function uploadSponsors(controller, files) {
  await clickMenu(controller, 'SPONSOREN-EINSTELLUNGEN');
  await expect(sponsorDialog(controller)).toBeVisible();
  await sponsorDialog(controller).locator('input[type=file]').setInputFiles(files);
  for (const file of files) {
    await expect(sponsorRow(controller, file.name.replace(/\.svg$/, '.png'))).toBeVisible();
  }
}

test('Sponsoren im Dialog hochladen, Sponsor of the Day erst mit Übernehmen', async ({ context }) => {
  const controller = await context.newPage();
  const view = await context.newPage();
  await open(controller, '/controller');
  await open(view, '/view');

  await uploadSponsors(controller, [sponsorImage('alpha', 'red'), sponsorImage('beta', 'blue')]);

  // Abbrechen: the star chosen in the dialog is not applied
  await sponsorRow(controller, 'alpha.png').getByRole('button', { name: '☆' }).click();
  await sponsorDialog(controller).getByRole('button', { name: 'Abbrechen' }).click();
  await expect(controller.locator('#sponsors .sponsor-of-the-day')).toHaveText('KEINER');

  // the uploads themselves stay; Übernehmen applies the star
  await clickMenu(controller, 'SPONSOREN-EINSTELLUNGEN');
  await expect(sponsorDialog(controller).locator('.sponsor')).toHaveCount(2);
  await sponsorRow(controller, 'beta.png').getByRole('button', { name: '☆' }).click();
  await sponsorDialog(controller).getByRole('button', { name: 'Übernehmen' }).click();
  await expect(sponsorDialog(controller)).not.toBeVisible();

  await expect(controller.locator('#sponsors .sponsor-of-the-day img')).toHaveAttribute('src', /\/sponsors\/beta\.png/);
  // PREGAME on the display shows the sponsor of the day
  await expect(view.locator('#sponsor-of-the-day')).toHaveAttribute('style', /\/sponsors\/beta\.png/);
});

test('Sponsoren im Dialog suchen und mit Rückfrage entfernen', async ({ page }) => {
  await open(page, '/controller');
  await uploadSponsors(page, [sponsorImage('alpha', 'red'), sponsorImage('beta', 'blue')]);
  const dialog = sponsorDialog(page);

  await dialog.getByPlaceholder('SPONSOREN SUCHEN').fill('alp');
  await expect(dialog.locator('.sponsor')).toHaveCount(1);
  await dialog.getByPlaceholder('SPONSOREN SUCHEN').fill('xyz');
  await expect(dialog.getByText('KEINE TREFFER')).toBeVisible();
  await dialog.getByPlaceholder('SPONSOREN SUCHEN').fill('');

  // removing asks first; Abbrechen keeps it
  await sponsorRow(page, 'alpha.png').getByRole('button', { name: '×' }).click();
  const confirm = page.locator('dialog.confirm-dialog');
  await expect(confirm).toContainText('SPONSOR "alpha.png" WIRKLICH ENTFERNEN?');
  await confirm.getByRole('button', { name: 'Abbrechen' }).click();
  await expect(dialog.locator('.sponsor')).toHaveCount(2);

  await sponsorRow(page, 'alpha.png').getByRole('button', { name: '×' }).click();
  await confirm.getByRole('button', { name: 'OK' }).click();
  await expect(dialog.locator('.sponsor')).toHaveCount(1);
  await expect(sponsorRow(page, 'beta.png')).toBeVisible();

  // deleted on the server: still gone after a reload
  await reload(page);
  await clickMenu(page, 'SPONSOREN-EINSTELLUNGEN');
  await expect(dialog.locator('.sponsor')).toHaveCount(1);
});

test('ein Knopf startet und stoppt die Sponsoren auf der Anzeige', async ({ context }) => {
  const controller = await context.newPage();
  const view = await context.newPage();
  await open(controller, '/controller');
  await open(view, '/view');
  await uploadSponsors(controller, [sponsorImage('alpha', 'red')]);
  await sponsorDialog(controller).getByRole('button', { name: 'Übernehmen' }).click();
  await selectPeriod(controller, 'Q 1');

  await expect(sponsorToggle(controller)).toHaveText('⏵');
  await sponsorToggle(controller).click();
  await expect(sponsorToggle(controller)).toHaveText('⏹');
  await expect(sponsorToggle(controller)).toHaveClass(/\bplaying\b/);
  // with sponsors playing, the team blocks shrink to make room for the carousel
  await expect(view.locator('#home')).toHaveClass(/\brs-4\b/);

  await sponsorToggle(controller).click();
  await expect(sponsorToggle(controller)).toHaveText('⏵');
  await expect(sponsorToggle(controller)).not.toHaveClass(/\bplaying\b/);
  await expect(view.locator('#home')).toHaveClass(/\brs-12\b/);
});

test('das Soundboard zeigt nur Knöpfe mit Sound', async ({ page }) => {
  await open(page, '/controller');
  const soundboard = page.locator('#soundboard');
  await expect(soundboard.getByText('KEINE SOUNDS BELEGT')).toBeVisible();

  // the hint's button opens the soundboard settings
  await soundboard.getByRole('button', { name: 'SOUNDBOARD-EINSTELLUNGEN' }).click();
  const dialog = page.locator('dialog.soundboard-settings-dialog');
  await expect(dialog).toBeVisible();
  const mp3 = fs.readFileSync(new URL('../client/public/audio/buzzer_short.mp3', import.meta.url));
  await dialog.locator('input[type=file]').setInputFiles({ name: 'horn.mp3', mimeType: 'audio/mpeg', buffer: mp3 });
  await expect(dialog.locator('.sound .file')).toHaveText(['horn.mp3']);

  // only the third button gets a sound; the first has a name but no sound
  await dialog.locator('input.name').nth(0).fill('NUR NAME');
  await dialog.locator('input.name').nth(2).fill('HORN');
  await dialog.locator('select').nth(2).selectOption('horn.mp3');
  await dialog.getByRole('button', { name: 'Übernehmen' }).click();

  await expect(soundboard.locator('button')).toHaveText(['HORN']);
  await reload(page);
  await expect(soundboard.locator('button')).toHaveText(['HORN']);
});

test('Live-Vorschau der Anzeige lässt sich abschalten', async ({ page }) => {
  await open(page, '/controller');
  const preview = page.locator('#preview iframe');
  await expect(preview).toHaveAttribute('src', '/view');
  // the iframe really shows the display
  await expect(page.frameLocator('#preview iframe').locator('#time-container')).toBeVisible();

  await clickMenu(page, 'CONTROLLER-EINSTELLUNGEN');
  const dialog = page.locator('dialog.controller-settings-dialog');
  await dialog.getByText('LIVE-VORSCHAU DER ANZEIGE').click();
  await dialog.getByRole('button', { name: 'Übernehmen' }).click();
  await expect(page.locator('#preview')).toHaveCount(0);
  // its place stays empty: the other tiles keep their size
  await expect(page.locator('#sponsors')).toHaveClass(/\bcs-3\b/);
  await expect(page.locator('#soundboard')).toHaveClass(/\bcs-4\b/);

  // stored in config.json
  await reload(page);
  await expect(page.locator('#preview')).toHaveCount(0);
});

test('im PREGAME ist der Sponsoren-Knopf gesperrt, zurück ins PREGAME stoppt die Sponsoren', async ({ context }) => {
  const controller = await context.newPage();
  const view = await context.newPage();
  await open(controller, '/controller');
  await open(view, '/view');
  await uploadSponsors(controller, [sponsorImage('alpha', 'red')]);
  await sponsorDialog(controller).getByRole('button', { name: 'Übernehmen' }).click();

  // PREGAME: the display shows the sponsors on its own
  await expect(sponsorToggle(controller)).toHaveText('⏵');
  await expect(sponsorToggle(controller)).toBeDisabled();

  await selectPeriod(controller, 'Q 1');
  await expect(sponsorToggle(controller)).toBeEnabled();
  await sponsorToggle(controller).click();
  await expect(view.locator('#home')).toHaveClass(/\brs-4\b/);

  // back to PREGAME while they play: stopped, so they do not show up again once the game starts
  await selectPeriod(controller, 'PREGAME');
  await expect(sponsorToggle(controller)).toHaveText('⏵');
  await expect(sponsorToggle(controller)).toBeDisabled();
  await selectPeriod(controller, 'Q 1');
  await expect(sponsorToggle(controller)).not.toHaveClass(/\bplaying\b/);
  await expect(view.locator('#home')).toHaveClass(/\brs-12\b/);
});
