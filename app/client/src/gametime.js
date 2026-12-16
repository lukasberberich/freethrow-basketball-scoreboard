import { minutes, seconds } from './main.js';

/**
 * Game time structure ("Spielzeit-Einstellungen"). All times are in tenths of a second.
 *
 * @typedef {{ max: number; remaining: number }} TolCap
 *   During the period, once less than `remaining` is left on the clock, both teams' TOL are capped at `max`.
 * @typedef {{
 *   duration: number;
 *   pauseAfter: number;
 *   setTol: number | null;
 *   resetFouls: boolean;
 *   warnBuzzerAt: number | null;
 *   tolCap: TolCap | null;
 * }} PeriodConfig
 *   `setTol`: TOL of both teams at the start of the period (`null` = unchanged).
 *   `pauseAfter`: pause after this period. For the last regular period and for overtimes it is only used when an
 *   overtime is started (pause before the next overtime).
 *   `warnBuzzerAt`: short buzzer this long before the end of `pauseAfter` (`null` = no buzzer).
 * @typedef {{
 *   preset: string;
 *   periodLabel: string;
 *   pregameClock: number;
 *   periods: PeriodConfig[];
 *   overtime: PeriodConfig;
 * }} GameSettings
 */

export const CUSTOM_PRESET_NAME = 'Benutzerdefiniert';

/** @param {Partial<PeriodConfig>} config */
function period(config) {
  return {
    duration: minutes(10),
    pauseAfter: minutes(2),
    setTol: null,
    resetFouls: true,
    warnBuzzerAt: seconds(30),
    tolCap: null,
    ...config,
  };
}

/** @type {Record<string, GameSettings>} */
export const PRESETS = {
  'Erwachsene 4x10': {
    preset: 'Erwachsene 4x10',
    periodLabel: 'Q',
    pregameClock: minutes(15),
    periods: [
      period({ setTol: 2 }),
      period({ pauseAfter: minutes(15), warnBuzzerAt: null }),
      period({ setTol: 3 }),
      period({ tolCap: { max: 2, remaining: minutes(2) } }),
    ],
    overtime: period({ duration: minutes(5), setTol: 1, resetFouls: false }),
  },
  'U12 8x5': {
    preset: 'U12 8x5',
    periodLabel: 'P',
    pregameClock: minutes(15),
    // pauses of 1 min, halftime (after period 4) 10 min
    periods: Array.from({ length: 8 }, (_, i) =>
      period({ duration: minutes(5), pauseAfter: minutes(i === 3 ? 10 : 1), setTol: i === 0 ? 0 : null }),
    ),
    overtime: period({ duration: minutes(5), pauseAfter: minutes(1), setTol: 0, resetFouls: false }),
  },
};

export const DEFAULT_PRESET_NAME = 'Erwachsene 4x10';

/** @returns {GameSettings} a fresh copy, safe to modify */
export function getPreset(name) {
  return structuredClone(PRESETS[name] ?? PRESETS[DEFAULT_PRESET_NAME]);
}

export const DEFAULT_SETTINGS = getPreset(DEFAULT_PRESET_NAME);

/**
 * Parses settings as stored in the DB. Falls back to the default preset for `null` or invalid values.
 *
 * @param {unknown} value
 * @returns {GameSettings}
 */
export function parseSettings(value) {
  if (value && typeof value === 'object') {
    return value;
  }
  try {
    const settings = JSON.parse(value);
    if (settings && Array.isArray(settings.periods) && settings.periods.length > 0 && settings.overtime) {
      return settings;
    }
  } catch (e) {
    // fall through to the default
  }
  return getPreset(DEFAULT_PRESET_NAME);
}

/** @returns {number} number of regular periods */
export function getNumberOfPeriods(settings) {
  return settings.periods.length;
}

/** @returns {boolean} true for overtime periods */
export function isOvertime(settings, period) {
  return period > settings.periods.length;
}

/** @returns {boolean} true for the last regular period and every overtime */
export function isLastPeriodOrLater(settings, period) {
  return period >= settings.periods.length;
}

/**
 * @param {GameSettings} settings
 * @param {number} period 1-based; > number of periods = overtime
 * @returns {PeriodConfig | null} null for PREGAME (0)
 */
export function getPeriodConfig(settings, period) {
  if (period <= 0) {
    return null;
  }
  return isOvertime(settings, period) ? settings.overtime : settings.periods[period - 1];
}

/**
 * @param {GameSettings} settings
 * @param {number} period
 * @returns {string} e.g. 'PREGAME', 'Q 1', 'OT 2'
 */
export function getPeriodDisplay(settings, period) {
  if (period === 0) {
    return 'PREGAME';
  }
  if (!isOvertime(settings, period)) {
    return `${settings.periodLabel} ${period}`.trim();
  }
  return 'OT ' + (period - settings.periods.length);
}

/** Overtimes offered in the period dialog. */
export const MAX_OVERTIMES = 5;

/**
 * Options for the period selection dialog: PREGAME, every period with and without pause, overtimes.
 *
 * @returns {{ label: string; period: number; isCurrentlyPause: boolean }[]}
 */
export function getPeriodOptions(settings, maxOvertimes = MAX_OVERTIMES) {
  const options = [{ label: getPeriodDisplay(settings, 0), period: 0, isCurrentlyPause: true }];
  const lastPeriod = settings.periods.length + maxOvertimes;
  for (let p = 1; p <= lastPeriod; p++) {
    const label = getPeriodDisplay(settings, p);
    options.push({ label, period: p, isCurrentlyPause: false });
    if (p < lastPeriod) {
      options.push({ label: label + ' - PAUSE', period: p, isCurrentlyPause: true });
    }
  }
  return options;
}

/**
 * The options of `getPeriodOptions` grouped for the period dialog's tiles: PREGAME, then one column per period (the
 * period and the pause after it), regular periods and overtimes apart.
 *
 * @param {GameSettings} settings the game time settings (number of periods, period label)
 * @param {number} [maxOvertimes] overtimes offered; the last one has no pause after it
 * @returns {{
 *   pregame: { label: string; period: number; isCurrentlyPause: boolean };
 *   periods: { play: object; pause: object | null }[];
 *   overtimes: { play: object; pause: object | null }[];
 * }}
 */
export function getPeriodTiles(settings, maxOvertimes = MAX_OVERTIMES) {
  const options = getPeriodOptions(settings, maxOvertimes);
  const columns = [];
  for (const option of options.slice(1)) {
    if (option.isCurrentlyPause) {
      columns[columns.length - 1].pause = option;
    } else {
      columns.push({ play: option, pause: null });
    }
  }
  return {
    pregame: options[0],
    periods: columns.filter((c) => !isOvertime(settings, c.play.period)),
    overtimes: columns.filter((c) => isOvertime(settings, c.play.period)),
  };
}
