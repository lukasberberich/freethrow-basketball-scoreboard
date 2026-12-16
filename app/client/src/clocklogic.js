import { getPeriodConfig, isLastPeriodOrLater } from './gametime.js';

/**
 * Rules of the game clock and the timeout clock as pure functions (no signals, audio, intervals or dialogs), so they
 * can be tested. The Controller calls them every tick (100 ms) and carries out the result. All times are in tenths of
 * a second.
 *
 * @typedef {import('./gametime.js').GameSettings} GameSettings
 * @typedef {{
 *   timer: number;
 *   period: number;
 *   isPause: boolean;
 *   homeTOL: number;
 *   awayTOL: number;
 *   homeFouls: number;
 *   awayFouls: number;
 *   homePoints: number;
 *   awayPoints: number;
 * }} GameState
 * @typedef {'short' | 'mid' | 'long' | null} Buzzer
 */

/**
 * What happens when the game clock has run out (`end` of gameClockTick):
 * - START_PAUSE: end of a period; the pause `pauseTimer` starts (the Controller waits 3 s first).
 * - NEXT_PERIOD: end of a pause or of PREGAME (or a period without pause); continue with getNextPeriodState().
 * - GAME_OVER: end of the last regular period or of an overtime, the clock stays stopped.
 * - ASK_OVERTIME: like GAME_OVER, but the score is tied, so the operator is asked to start an overtime.
 */
export const CLOCK_END = {
  START_PAUSE: 'START_PAUSE',
  NEXT_PERIOD: 'NEXT_PERIOD',
  GAME_OVER: 'GAME_OVER',
  ASK_OVERTIME: 'ASK_OVERTIME',
};

/** Short buzzer when the timeout clock reaches this value (10 s). */
export const TIMEOUT_WARN_AT = 100;

/**
 * One tick of the running game clock.
 *
 * Counts down by one, plays the warning buzzer (`warnBuzzerAt`) during a pause and caps the TOL (`tolCap`) during a
 * period. In the tick in which the clock reaches 0 (`end !== null`): long buzzer, the clock must be stopped and `end`
 * says what comes next.
 *
 * @param {GameState} state
 * @param {GameSettings} settings
 * @returns {{
 *   timer: number;
 *   homeTOL: number;
 *   awayTOL: number;
 *   buzzer: Buzzer;
 *   end: string | null;
 *   pauseTimer?: number;
 * }}
 */
export function gameClockTick(state, settings) {
  const { timer, period, isPause, homeTOL, awayTOL } = state;
  const config = getPeriodConfig(settings, period);

  if (timer <= 0) {
    // already run out when the tick starts: only with a late START message (negative timer)
    return { timer: 0, homeTOL, awayTOL, ...getGameClockEnd(state, settings) };
  }

  let buzzer = null;
  if (isPause && config?.warnBuzzerAt && timer === config.warnBuzzerAt) {
    buzzer = 'short';
  }

  let newHomeTOL = homeTOL;
  let newAwayTOL = awayTOL;
  const tolCap = config?.tolCap;
  if (tolCap && !isPause && timer < tolCap.remaining) {
    newHomeTOL = Math.min(homeTOL, tolCap.max);
    newAwayTOL = Math.min(awayTOL, tolCap.max);
  }

  const newTimer = timer - 1;
  if (newTimer <= 0) {
    // the clock shows 0 now: end in the same tick, so the buzzer comes with 0.0 on the display
    return { timer: 0, homeTOL: newHomeTOL, awayTOL: newAwayTOL, ...getGameClockEnd(state, settings) };
  }

  return { timer: newTimer, homeTOL: newHomeTOL, awayTOL: newAwayTOL, buzzer, end: null };
}

/**
 * What happens when the game clock reaches 0: long buzzer and the next step (`CLOCK_END`).
 *
 * @param {GameState} state
 * @param {GameSettings} settings
 * @returns {{ buzzer: Buzzer; end: string; pauseTimer?: number }}
 */
function getGameClockEnd(state, settings) {
  const { period, isPause } = state;
  if (isPause || period === 0) {
    // end of a pause or of the PREGAME countdown (period 0 is always PREGAME, even if the pause flag is wrong)
    return { buzzer: 'long', end: CLOCK_END.NEXT_PERIOD };
  }
  // end of a period
  if (isLastPeriodOrLater(settings, period)) {
    // end of the game, unless an overtime is started
    const tied = state.homePoints === state.awayPoints;
    return { buzzer: 'long', end: tied ? CLOCK_END.ASK_OVERTIME : CLOCK_END.GAME_OVER };
  }
  const pauseAfter = getPeriodConfig(settings, period).pauseAfter;
  if (pauseAfter > 0) {
    return { buzzer: 'long', end: CLOCK_END.START_PAUSE, pauseTimer: pauseAfter };
  }
  return { buzzer: 'long', end: CLOCK_END.NEXT_PERIOD };
}

/**
 * One tick of the running timeout clock: short buzzer at 10 s, counts down; in the tick in which it reaches 0, mid
 * buzzer and `end: true` (stop the clock).
 *
 * @param {number} timer
 * @returns {{ timer: number; buzzer: Buzzer; end: boolean }}
 */
export function timeoutClockTick(timer) {
  if (timer <= 1) {
    return { timer: 0, buzzer: 'mid', end: true };
  }
  return { timer: timer - 1, buzzer: timer === TIMEOUT_WARN_AT ? 'short' : null, end: false };
}

/**
 * State at the start of the next period (regular or overtime): its duration on the (stopped) clock, game time instead
 * of pause, and its `resetFouls` / `setTol`. All other values stay.
 *
 * @param {GameState} state
 * @param {GameSettings} settings
 * @returns {{ period: number; timer: number; isPause: boolean; homeFouls: number; awayFouls: number;
 *   homeTOL: number; awayTOL: number }}
 */
export function getNextPeriodState(state, settings) {
  const period = state.period + 1;
  const config = getPeriodConfig(settings, period);
  const hasSetTol = config.setTol !== null && config.setTol !== undefined;
  return {
    period,
    timer: config.duration,
    isPause: false,
    homeFouls: config.resetFouls ? 0 : state.homeFouls,
    awayFouls: config.resetFouls ? 0 : state.awayFouls,
    homeTOL: hasSetTol ? config.setTol : state.homeTOL,
    awayTOL: hasSetTol ? config.setTol : state.awayTOL,
  };
}

/**
 * An overtime can only be started after the last regular period (or an overtime), when the game clock has run out
 * (not in the pause) and the score is tied.
 *
 * @param {GameState} state
 * @param {GameSettings} settings
 */
export function canStartOvertime(state, settings) {
  return (
    isLastPeriodOrLater(settings, state.period) &&
    !state.isPause &&
    state.timer === 0 &&
    state.homePoints === state.awayPoints
  );
}

/** What the "end early" button ends (getEarlyEnd). */
export const EARLY_END = {
  TIMEOUT: 'TIMEOUT',
  PAUSE: 'PAUSE',
  PREGAME: 'PREGAME',
};

/**
 * What the "end early" button would end now: a running timeout first, otherwise the pause (also while the clock is
 * stopped, and in the 3 s before it starts) or the PREGAME countdown. `null` = nothing to end (button disabled).
 *
 * @param {{ timeoutRunning: boolean; period: number; isPause: boolean; pauseStarting: boolean }} state
 * @returns {string | null} an EARLY_END value
 */
export function getEarlyEnd({ timeoutRunning, period, isPause, pauseStarting }) {
  if (timeoutRunning) {
    return EARLY_END.TIMEOUT;
  }
  if (period === 0) {
    return EARLY_END.PREGAME;
  }
  if (isPause || pauseStarting) {
    return EARLY_END.PAUSE;
  }
  return null;
}
