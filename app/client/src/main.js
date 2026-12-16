// action names live in shared/ (also used by the server); re-exported so the client keeps using m.ACTIONS etc.
export { ACTIONS, READ_ACTIONS, GAMETIME_DB_KEY } from '../../shared/actions.js';
// soundboard helpers (also used by the server)
export * from '../../shared/soundboard.js';
export { safeFileName } from '../../shared/filenames.js';
export { isHexColor } from '../../shared/colors.js';
import { transliterate } from '../../shared/filenames.js';
import { getWebSocketUrlFor } from '../../shared/websocket.js';

import { uploadSrc } from './uploads.js';

/** The server's WebSocket: same host and port as the page, path WEBSOCKET_PATH (shared/websocket.js). */
export function getWebSocketUrl() {
  return getWebSocketUrlFor(window.location);
}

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
  object.time = new Date().toISOString();
  ws.send(JSON.stringify(object));
}

/**
 * Time left of a clock received as START: its value minus the time elapsed since it was sent. Never below 0: a START
 * that ran out in the meantime (e.g. the stored one read back after the game ended) must not run the clock again.
 *
 * @param {number} oldTimer in tenthseconds
 * @param {string} isoDateFromWebsocketRequest
 * @returns {number} timer in tenthSeconds
 */
export function getNewTimerToStart(oldTimer, isoDateFromWebsocketRequest) {
  var diffInMs = new Date() - new Date(isoDateFromWebsocketRequest);
  var oldTimerInMs = oldTimer * 100;
  var newTimerInMs = oldTimerInMs - diffInMs;

  return Math.max(0, parseInt(newTimerInMs / 100));
}

export function minutes(value) {
  return value * 600;
}

export function seconds(value) {
  return value * 10;
}

/**
 * Timer until a time of day today (the game clock dialog's "Uhrzeit" mode, e.g. the pregame countdown to the tip-off).
 * The time has whole minutes, so for the current minute it is already past: then the result is <= 0 and the caller
 * must not start the clock (its first tick would end PREGAME at once).
 *
 * @param {string} time 'HH:MM' (value of an <input type="time">)
 * @param {Date} [now]
 * @returns {number} tenths of a second, <= 0 if the time has passed
 */
export function getTimerUntil(time, now = new Date()) {
  const [hours, minutes] = String(time).split(':').map(Number);
  const target = new Date(now);
  target.setHours(hours, minutes, 0, 0);
  return Math.trunc((target.getTime() - now.getTime()) / 100);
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

/** Display without background image (main.css). Not --surface: the controller and its dialogs override that. */
export const NO_BACKGROUND_COLOR = 'var(--display-background)';

/**
 * Style of /view, /stream and the display preview: background image (or plain dark gray) and text color.
 *
 * @param {Function} getBackground file name in backgrounds/ or ''
 * @param {Function} getTextColor
 * @param {object} [additionalStyles]
 * @param {Record<string, number>} [versions] file versions, see uploadSrc
 */
export function getMainStyle(getBackground, getTextColor, additionalStyles = {}, versions = {}) {
  const style = { ...additionalStyles };
  // no background image (none chosen, or the file is missing): plain dark gray
  style.background = NO_BACKGROUND_COLOR;
  if (getBackground()) {
    const url = uploadSrc('backgrounds', getBackground(), versions);
    style.background = `${NO_BACKGROUND_COLOR} center / cover no-repeat url("${url}")`;
  }

  style.color = getTextColor() ?? DEFAULT_DISPLAY_TEXT_COLOR;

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
 * Text reduced for searching file names: umlauts transliterated as in safeFileName (ä → ae), other accents dropped,
 * lower case, everything except letters and digits removed. So "Müller GmbH" finds "Mueller_GmbH.png".
 *
 * @param {string} text
 * @returns {string}
 */
function searchKey(text) {
  return transliterate(text)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * The file names that match a search: every word of `query` (split at spaces) must occur in the name, ignoring case,
 * umlaut spelling (ü = ue) and separators (`_`, `-`, `.`). An empty query keeps the whole list. The order is kept.
 * `keep` (e.g. the selected logo) stays in the list even when it does not match.
 *
 * @param {string[]} names
 * @param {string | null | undefined} query
 * @param {string | null} [keep]
 * @returns {string[]}
 */
export function filterFileNames(names, query, keep = null) {
  const words = String(query ?? '')
    .split(/\s+/)
    .map(searchKey)
    .filter((w) => w !== '');
  if (words.length === 0) {
    return names;
  }
  return names.filter((name) => {
    if (name === keep) {
      return true;
    }
    const key = searchKey(name);
    return words.every((w) => key.includes(w));
  });
}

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
 * A team's logo after `deleted` (file name) was deleted: null (no logo) if it was that file, else unchanged.
 *
 * @param {string | null} logo
 * @param {string} deleted
 * @returns {string | null}
 */
export function logoAfterDelete(logo, deleted) {
  const file = normalizeLogo(logo);
  return file && file === deleted ? null : logo;
}

/**
 * Background state after deleting an uploaded background: a deleted default is no default anymore, and a deleted
 * current background falls back to the default (or none).
 *
 * @param {{ background: string, defaultBackground: string | null }} state
 * @param {string} deleted file name
 * @returns {{ background: string, defaultBackground: string | null }}
 */
export function backgroundAfterDelete({ background, defaultBackground }, deleted) {
  const newDefault = defaultBackground === deleted ? null : defaultBackground;
  return { background: background === deleted ? (newDefault ?? '') : background, defaultBackground: newDefault };
}

/**
 * Image URL of a team logo: the uploaded file (with its version, see uploadSrc), or the basketball SVG without a logo.
 *
 * @param {string | null | undefined} logo file name in logos/
 * @param {Record<string, number>} [versions]
 * @returns {string}
 */
export function getLogoSrc(logo, versions = {}) {
  const file = normalizeLogo(logo);
  return file ? uploadSrc('logos', file, versions) : BASKETBALL_LOGO_URL;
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

/** Elements in which the spacebar types or picks something, so it must not toggle the game clock. */
const SPACE_KEY_TAGS = ['INPUT', 'SELECT', 'TEXTAREA'];

/**
 * Whether a key press toggles the game clock: the spacebar, unless a dialog is open (the game clock and period dialogs
 * are only allowed while the clock is stopped) or the focus is in a form field. A focused button outside a dialog does
 * not count: it keeps the focus after a click, and space must not press it again.
 *
 * @param {string} key KeyboardEvent.key
 * @param {{ tagName?: string, isContentEditable?: boolean } | null} target the focused element
 * @param {boolean} dialogOpen whether any <dialog> is open
 * @returns {boolean}
 */
export function isGameClockShortcut(key, target, dialogOpen) {
  if (key !== ' ' || dialogOpen) {
    return false;
  }
  return !SPACE_KEY_TAGS.includes(target?.tagName) && !target?.isContentEditable;
}
