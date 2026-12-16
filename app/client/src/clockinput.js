import { minutes, seconds } from './main.js';

/**
 * Input of the game clock dialog: one field each for minutes, seconds and tenths, with ▲ / ▼ steppers. All times are in
 * tenths of a second.
 */

/** Largest time the dialog sets: 90:59.9 */
export const MAX_CLOCK_TIME = minutes(91) - 1;

/** The fields of the dialog: step of ▲ / ▼, digits and largest value. */
export const CLOCK_FIELDS = {
  minutes: { step: minutes(1), digits: 2, max: 90 },
  seconds: { step: seconds(1), digits: 2, max: 59 },
  tenthSeconds: { step: 1, digits: 1, max: 9 },
};

/**
 * @param {number} timer time in tenths of a second (e.g. 6000 = 10:00.0)
 * @returns {number} timer limited to 0 … MAX_CLOCK_TIME, whole tenths
 */
export function clampClockTime(timer) {
  return Math.min(MAX_CLOCK_TIME, Math.max(0, Math.trunc(Number(timer) || 0)));
}

/**
 * @param {number} timer time in tenths of a second (e.g. 455 = 00:45.5)
 * @returns {{ minutes: number; seconds: number; tenthSeconds: number }}
 */
export function splitClockTime(timer) {
  const t = clampClockTime(timer);
  return { minutes: Math.trunc(t / 600), seconds: Math.trunc((t % 600) / 10), tenthSeconds: t % 10 };
}

/**
 * @param {{ minutes: number; seconds: number; tenthSeconds: number }} parts the values of the fields
 * @returns {number} time in tenths of a second, limited to 0 … MAX_CLOCK_TIME
 */
export function joinClockTime(parts) {
  return clampClockTime(minutes(parts.minutes) + seconds(parts.seconds) + parts.tenthSeconds);
}

/**
 * One ▲ / ▼ step: carries into the next field (00:59.9 + 0.1 = 01:00.0) and stops at 0 and MAX_CLOCK_TIME.
 *
 * @param {number} timer time in tenths of a second
 * @param {keyof CLOCK_FIELDS} field the field whose ▲ / ▼ was used
 * @param {1 | -1} direction 1 = ▲ (more time), -1 = ▼
 * @returns {number} new time in tenths of a second
 */
export function stepClockTime(timer, field, direction) {
  return clampClockTime(timer + direction * CLOCK_FIELDS[field].step);
}

/**
 * What a field keeps of the typed text: digits only, at most as many as the field has, and not above its largest value
 * (`75` seconds = `59`). '' stays '' while the field is being edited.
 *
 * @param {keyof CLOCK_FIELDS} field
 * @param {string} text the field's text as typed
 * @returns {string} the text the field keeps
 */
export function sanitizeClockField(field, text) {
  const { digits, max } = CLOCK_FIELDS[field];
  const value = String(text).replace(/\D/g, '').slice(0, digits);
  if (value === '') {
    return '';
  }
  return Number(value) > max ? String(max) : value;
}

/**
 * @param {string} text a field's text, as returned by sanitizeClockField
 * @returns {number} its value ('' = 0)
 */
export function parseClockField(text) {
  return Number(text) || 0;
}

/**
 * @param {keyof CLOCK_FIELDS} field
 * @param {number} value minutes, seconds or tenths (not tenths of a second in total)
 * @returns {string} the field's value as shown: minutes and seconds with two digits
 */
export function formatClockField(field, value) {
  return String(value).padStart(CLOCK_FIELDS[field].digits, '0');
}
