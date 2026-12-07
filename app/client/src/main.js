import { ACTIONS } from '../../shared/actions.js';

// action names live in shared/ (also used by the server); re-exported so the client keeps using m.ACTIONS etc.
export { ACTIONS, READ_ACTIONS, GAMETIME_DB_KEY } from '../../shared/actions.js';
// soundboard helpers (also used by the server)
export * from '../../shared/soundboard.js';
export { safeFileName } from '../../shared/filenames.js';

/**
 *
 * @param {WebSocket} ws
 * @param {string} action
 */
export function readValue(ws, action) {
  ws.send(
    JSON.stringify({
      action: action,
    }),
  );
}

/**
 *
 * @param {WebSocket} ws
 * @param {*} object
 */
export function sendValue(ws, object) {
  object.time = getISOTime();
  ws.send(JSON.stringify(object));
}

/** Maximum width/height in px of uploaded images, per upload action. */
export const UPLOAD_IMAGE_SIZE = {
  [ACTIONS.UPLOAD.LOGO]: 256,
  [ACTIONS.UPLOAD.SPONSOR.ADD]: 1000,
  [ACTIONS.UPLOAD.BACKGROUND]: 1920,
};

/**
 * Scales an image so that it fits into maxSize x maxSize (aspect ratio kept, never enlarged) and returns it as a data
 * URL. The output format follows the file extension (png / jpg / jpeg / webp), because the server saves the file under
 * its original name.
 *
 * @param {File} file
 * @param {number} maxSize
 * @returns {Promise<string>}
 */
export async function scaleImage(file, maxSize) {
  const extension = file.name.split('.').pop().toLowerCase();
  const type = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' }[extension];
  if (!type) {
    throw new Error('Unsupported image type: ' + file.name);
  }

  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL(type, 0.9);
}

/** Largest sound file (bytes) the controller uploads; sent as base64 over the WebSocket. */
export const MAX_SOUND_FILE_SIZE = 20 * 1024 * 1024;

/**
 * Reads a file unchanged as a data URL (sounds are not converted, unlike images, see scaleImage).
 *
 * @param {File} file
 * @returns {Promise<string>}
 */
export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/**
 *
 * @returns dateTime as ISO-String
 */
export function getISOTime() {
  return new Date().toISOString();
}

/**
 *
 * @param {number} oldTimer in tenthseconds
 * @param {string} isoDateFromWebsocketRequest
 * @returns {number} timer in tenthSeconds
 */
export function getNewTimerToStart(oldTimer, isoDateFromWebsocketRequest) {
  var diffInMs = new Date() - new Date(isoDateFromWebsocketRequest);
  var oldTimerInMs = oldTimer * 100;
  var newTimerInMs = oldTimerInMs - diffInMs;

  return parseInt(newTimerInMs / 100);
}

export function minutes(value) {
  return value * 600;
}

export function seconds(value) {
  return value * 10;
}

/**
 *
 * @param {number} timer
 * @param {{displayMinutes: boolean; displayTenthSeconds: boolean; displayNull: boolean}} displayOptions
 * @returns {string}
 */
export function getTimeToDisplay(
  timer,
  displayOptions = { displayMinutes: true, displayTenthSeconds: true, displayNull: true },
) {
  if (!displayOptions.displayNull && timer === 0) {
    return ``;
  }

  let m, s, ts;

  if (displayOptions.displayMinutes) {
    m = parseInt(timer / 600);
    s = parseInt((timer % 600) / 10);
    ts = parseInt((timer % 600) % 10);

    if (m === 0 && displayOptions.displayTenthSeconds) {
      return `${double0(s)}.${ts}`;
    }

    if (s === 59 && ts > 0) {
      return `${double0(m + 1)}:${double0(0)}`;
    }

    return `${double0(m)}:${double0(ts > 0 ? s + 1 : s)}`;
  } else {
    s = parseInt(timer / 10);
    ts = parseInt(timer % 10);

    if (displayOptions.displayTenthSeconds) {
      return `${double0(s)}.${ts}`;
    }

    return `${double0(ts > 0 ? s + 1 : s)}`;
  }
}

/**
 *
 * @param {number} number
 * @returns string
 */
function double0(number) {
  return number < 10 ? '0' + number : number.toString();
}

/**
 *
 * @param {Function} getBackground
 * @param {Function} getTextColor
 * @returns
 */
/** Display without background image (main.css). Not --surface: the controller and its dialogs override that. */
export const NO_BACKGROUND_COLOR = 'var(--display-background)';

export function getMainStyle(getBackground, getTextColor, additionalStyles = {}) {
  const style = { ...additionalStyles };
  // no background image (none chosen, or the file is missing): plain dark gray
  style.background = NO_BACKGROUND_COLOR;
  if (getBackground()) {
    style.background = `${NO_BACKGROUND_COLOR} center / cover no-repeat url("/backgrounds/${getBackground()}")`;
  }

  style.color = getTextColor() ?? '#000000';

  return style;
}

/** Fallbacks until the server's config (config.json) has been read; the server's DEFAULT_CONFIG is authoritative. */
export const DEFAULT_DISPLAY_TEXT_COLOR = '#000000';
export const DEFAULT_CONTROLLER_COLORS = { background: '#2f3338', text: '#ffffff' };
/** Team color accents in the controller. Home: config.json (server default is authoritative); away: per game (DB). */
export const DEFAULT_HOME_COLOR = '#ffffff';
export const DEFAULT_AWAY_COLOR = '#000000';
/** Team defaults. Home: fallback until config.json is read (server DEFAULT_CONFIG is authoritative); away: per game. */
export const DEFAULT_HOME_NAME = 'HEIM';
export const DEFAULT_AWAY_NAME = 'GAST';

/**
 * Shown instead of a team logo while none is chosen (or the file is missing). No logo file is shipped. width/height like
 * an uploaded logo (256px): .points-logo takes its size from the image, an SVG without them would collapse to 0.
 */
export const BASKETBALL_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 100 100">
<defs><radialGradient id="g" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#f59a4a"/><stop offset="1" stop-color="#c4531a"/></radialGradient></defs>
<circle cx="50" cy="50" r="46" fill="url(#g)" stroke="#1a1a1a" stroke-width="3"/>
<g fill="none" stroke="#1a1a1a" stroke-width="3" stroke-linecap="round">
<path d="M50 4V96M4 50H96"/>
<path d="M19 17C35 31 35 69 19 83M81 17C65 31 65 69 81 83"/>
</g>
</svg>`;
export const BASKETBALL_LOGO_URL = 'data:image/svg+xml,' + encodeURIComponent(BASKETBALL_LOGO_SVG);

/**
 * A logo value from the server or DB as file name, or null for "no logo" (null, '', and the strings 'null' /
 * 'undefined' that older versions may have stored).
 *
 * @param {unknown} value
 * @returns {string | null}
 */
export function normalizeLogo(value) {
  if (typeof value !== 'string' && !(value instanceof String)) {
    return null;
  }
  const logo = String(value).trim();
  if (logo === '' || logo === 'null' || logo === 'undefined') {
    return null;
  }
  return logo;
}

/**
 * A team's logo after `deleted` (file name) was deleted: null (no logo) if it was that file, else unchanged. Compares
 * without the cache-busting suffix.
 *
 * @param {string | null} logo
 * @param {string} deleted
 * @returns {string | null}
 */
export function logoAfterDelete(logo, deleted) {
  const file = normalizeLogo(logo);
  return file && displayFileName(file) === displayFileName(deleted) ? null : logo;
}

/**
 * Image URL of a team logo: the uploaded file, or the basketball SVG without a logo.
 *
 * @param {string | null | undefined} logo file name in logos/ (may carry a `?<timestamp>` suffix)
 * @returns {string}
 */
export function getLogoSrc(logo) {
  const file = normalizeLogo(logo);
  return file ? '/logos/' + file : BASKETBALL_LOGO_URL;
}

/** Black or white, whichever is more readable on the given '#rrggbb' background. */
export function getContrastTextColor(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.179 ? '#000000' : '#ffffff';
}

/**
 * CSS `color-scheme` for a '#rrggbb' background, so native controls (select, checkbox, time input, scrollbars) match it.
 *
 * @param {string} hex
 * @returns {'dark' | 'light'}
 */
export function getColorScheme(hex) {
  return getContrastTextColor(hex) === '#ffffff' ? 'dark' : 'light';
}

/**
 * Team shown on the left of /view: like the controller (home left, or away left when the controller is swapped),
 * the other way round when the display is mirrored.
 *
 * @param {boolean} controllerSwapped CONFIG.CONTROLLER_SWAPPED
 * @param {boolean} displayMirrored CONFIG.DISPLAY_MIRRORED
 * @returns {'home' | 'away'}
 */
export function getLeftTeam(controllerSwapped, displayMirrored) {
  return !!controllerSwapped !== !!displayMirrored ? 'away' : 'home';
}

export function otherTeam(team) {
  return team === 'home' ? 'away' : 'home';
}

export function displayFileName(f) {
  return f ? f.split('?')[0] : f;
}

export function refreshFileName(f) {
  return f.split('?')[0] + '?' + new Date().valueOf();
}

/**
 * List of uploaded files after an upload: entries with the same name as an uploaded file are replaced, the uploaded
 * files are appended in upload order, all with a fresh cache-busting suffix (a file with the same name was overwritten).
 *
 * @param {string[]} list current file names (may carry a `?<timestamp>` suffix)
 * @param {string[]} filenames uploaded file names (without suffix)
 * @param {number} [timestamp] cache-busting suffix
 * @returns {string[]}
 */
export function addUploadedFiles(list, filenames, timestamp = new Date().valueOf()) {
  const names = new Set(filenames.map(displayFileName));
  return [...list.filter((f) => !names.has(displayFileName(f))), ...[...names].map((f) => f + '?' + timestamp)];
}

/**
 *
 * @param {string} id
 * @returns
 */
export function getElementById(id) {
  var result = document.getElementById(id);
  if (!result) {
    throw new Error('Element with ID ' + id + ' not found!');
  }
  return result;
}

/**
 *
 * @param {string} query
 * @returns
 */
export function querySelector(query) {
  var result = document.querySelector(query);
  if (!result) {
    throw new Error('Element with Query ' + query + ' not found!');
  }
  return result;
}
