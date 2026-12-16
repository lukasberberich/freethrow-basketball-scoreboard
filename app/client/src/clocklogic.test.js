import { describe, expect, it } from 'vitest';
import {
  CLOCK_END,
  EARLY_END,
  TIMEOUT_WARN_AT,
  canStartOvertime,
  gameClockTick,
  getEarlyEnd,
  getNextPeriodState,
  timeoutClockTick,
} from './clocklogic.js';
import { getPreset } from './gametime.js';
import { minutes, seconds } from './main.js';

const adults = getPreset('Erwachsene 4x10');
const u12 = getPreset('U12 8x5');

/** @returns {import('./clocklogic.js').GameState} */
function state(overrides = {}) {
  return {
    timer: minutes(5),
    period: 1,
    isPause: false,
    homeTOL: 2,
    awayTOL: 2,
    homeFouls: 0,
    awayFouls: 0,
    homePoints: 0,
    awayPoints: 0,
    ...overrides,
  };
}

describe('gameClockTick while running', () => {
  it('counts down by one tenth', () => {
    expect(gameClockTick(state({ timer: 100 }), adults)).toEqual({
      timer: 99,
      homeTOL: 2,
      awayTOL: 2,
      buzzer: null,
      end: null,
    });
  });

  it('ends in the same tick in which the clock reaches 0 (buzzer with 0.0 on the display)', () => {
    expect(gameClockTick(state({ timer: 2 }), adults)).toMatchObject({ timer: 1, end: null, buzzer: null });
    expect(gameClockTick(state({ timer: 1 }), adults)).toMatchObject({
      timer: 0,
      buzzer: 'long',
      end: CLOCK_END.START_PAUSE,
    });
  });

  it('caps the TOL in the last tick as well', () => {
    expect(gameClockTick(state({ period: 4, timer: 1, homeTOL: 3, awayTOL: 3 }), adults)).toMatchObject({
      timer: 0,
      homeTOL: 2,
      awayTOL: 2,
      end: CLOCK_END.ASK_OVERTIME,
    });
  });

  describe('warning buzzer before the end of a pause', () => {
    it('plays the short buzzer exactly at warnBuzzerAt (30 s) in the pause after Q1', () => {
      const pause = state({ period: 1, isPause: true });
      expect(gameClockTick({ ...pause, timer: seconds(30) }, adults).buzzer).toBe('short');
      expect(gameClockTick({ ...pause, timer: seconds(30) + 1 }, adults).buzzer).toBeNull();
      expect(gameClockTick({ ...pause, timer: seconds(30) - 1 }, adults).buzzer).toBeNull();
    });

    it('not during game time', () => {
      expect(gameClockTick(state({ period: 1, timer: seconds(30) }), adults).buzzer).toBeNull();
    });

    it('not in the halftime (warnBuzzerAt null)', () => {
      expect(gameClockTick(state({ period: 2, isPause: true, timer: seconds(30) }), adults).buzzer).toBeNull();
    });

    it('not in PREGAME', () => {
      expect(gameClockTick(state({ period: 0, isPause: true, timer: seconds(30) }), adults).buzzer).toBeNull();
    });

    it('in the pause before an overtime (pauseAfter of the period before)', () => {
      expect(gameClockTick(state({ period: 4, isPause: true, timer: seconds(30) }), adults).buzzer).toBe('short');
      expect(gameClockTick(state({ period: 5, isPause: true, timer: seconds(30) }), adults).buzzer).toBe('short');
    });
  });

  describe('TOL cap in the last 2 minutes of Q4', () => {
    it('caps 3 TOL to 2 once less than 2 minutes are left', () => {
      const q4 = state({ period: 4, homeTOL: 3, awayTOL: 3 });
      expect(gameClockTick({ ...q4, timer: minutes(2) }, adults)).toMatchObject({ homeTOL: 3, awayTOL: 3 });
      expect(gameClockTick({ ...q4, timer: minutes(2) - 1 }, adults)).toMatchObject({ homeTOL: 2, awayTOL: 2 });
    });

    it('never raises TOL and caps each team on its own', () => {
      const result = gameClockTick(state({ period: 4, timer: seconds(10), homeTOL: 1, awayTOL: 3 }), adults);
      expect(result).toMatchObject({ homeTOL: 1, awayTOL: 2 });
    });

    it('only in Q4, not in other periods, overtimes or pauses', () => {
      const tol3 = { homeTOL: 3, awayTOL: 3, timer: seconds(10) };
      expect(gameClockTick(state({ ...tol3, period: 3 }), adults)).toMatchObject({ homeTOL: 3 });
      expect(gameClockTick(state({ ...tol3, period: 5 }), adults)).toMatchObject({ homeTOL: 3 });
      expect(gameClockTick(state({ ...tol3, period: 4, isPause: true }), adults)).toMatchObject({ homeTOL: 3 });
    });
  });
});

describe('gameClockTick when the clock has run out', () => {
  it('end of a period: long buzzer and its pause starts', () => {
    expect(gameClockTick(state({ period: 1, timer: 0 }), adults)).toEqual({
      timer: 0,
      homeTOL: 2,
      awayTOL: 2,
      buzzer: 'long',
      end: CLOCK_END.START_PAUSE,
      pauseTimer: minutes(2),
    });
    expect(gameClockTick(state({ period: 2, timer: 0 }), adults)).toMatchObject({
      end: CLOCK_END.START_PAUSE,
      pauseTimer: minutes(15),
    });
  });

  it('a negative timer (late START message) also ends the period', () => {
    expect(gameClockTick(state({ period: 1, timer: -3 }), adults)).toMatchObject({ timer: 0, buzzer: 'long' });
  });

  it('a period without pause goes straight to the next period', () => {
    const settings = getPreset('Erwachsene 4x10');
    settings.periods[0].pauseAfter = 0;
    expect(gameClockTick(state({ period: 1, timer: 0 }), settings)).toMatchObject({
      buzzer: 'long',
      end: CLOCK_END.NEXT_PERIOD,
    });
  });

  it('end of a pause or of PREGAME: next period', () => {
    expect(gameClockTick(state({ period: 0, isPause: true, timer: 0 }), adults)).toMatchObject({
      buzzer: 'long',
      end: CLOCK_END.NEXT_PERIOD,
    });
    expect(gameClockTick(state({ period: 2, isPause: true, timer: 0 }), adults).end).toBe(CLOCK_END.NEXT_PERIOD);
  });

  it('PREGAME without pause flag (should not happen) still goes to Q1 instead of failing', () => {
    expect(gameClockTick(state({ period: 0, isPause: false, timer: 0 }), adults)).toMatchObject({
      buzzer: 'long',
      end: CLOCK_END.NEXT_PERIOD,
    });
  });

  it('end of the last period: game over, or ask for an overtime when tied', () => {
    expect(gameClockTick(state({ period: 4, timer: 0, homePoints: 80, awayPoints: 78 }), adults)).toMatchObject({
      buzzer: 'long',
      end: CLOCK_END.GAME_OVER,
    });
    expect(gameClockTick(state({ period: 4, timer: 0, homePoints: 80, awayPoints: 80 }), adults).end).toBe(
      CLOCK_END.ASK_OVERTIME,
    );
  });

  it('end of an overtime: same as the last period', () => {
    expect(gameClockTick(state({ period: 6, timer: 0, homePoints: 90, awayPoints: 91 }), adults).end).toBe(
      CLOCK_END.GAME_OVER,
    );
    expect(gameClockTick(state({ period: 6, timer: 0, homePoints: 90, awayPoints: 90 }), adults).end).toBe(
      CLOCK_END.ASK_OVERTIME,
    );
  });

  it('U12: period 4 is not the last one (halftime), period 8 is', () => {
    expect(gameClockTick(state({ period: 4, timer: 0 }), u12)).toMatchObject({
      end: CLOCK_END.START_PAUSE,
      pauseTimer: minutes(10),
    });
    expect(gameClockTick(state({ period: 8, timer: 0 }), u12).end).toBe(CLOCK_END.ASK_OVERTIME);
  });
});

describe('getNextPeriodState', () => {
  const fouled = state({ homeFouls: 4, awayFouls: 6, homeTOL: 1, awayTOL: 0, homePoints: 10, isPause: true });

  it('PREGAME -> Q1: 10 minutes, 2 TOL, fouls reset, game time', () => {
    expect(getNextPeriodState({ ...fouled, period: 0 }, adults)).toEqual({
      period: 1,
      timer: minutes(10),
      isPause: false,
      homeFouls: 0,
      awayFouls: 0,
      homeTOL: 2,
      awayTOL: 2,
    });
  });

  it('Q1 -> Q2: TOL stay, fouls reset', () => {
    expect(getNextPeriodState({ ...fouled, period: 1 }, adults)).toMatchObject({
      period: 2,
      homeTOL: 1,
      awayTOL: 0,
      homeFouls: 0,
      awayFouls: 0,
    });
  });

  it('Q2 -> Q3: 3 TOL for the second half', () => {
    expect(getNextPeriodState({ ...fouled, period: 2 }, adults)).toMatchObject({ period: 3, homeTOL: 3, awayTOL: 3 });
  });

  it('Q4 -> OT 1: 5 minutes, 1 TOL, fouls are kept', () => {
    expect(getNextPeriodState({ ...fouled, period: 4 }, adults)).toEqual({
      period: 5,
      timer: minutes(5),
      isPause: false,
      homeFouls: 4,
      awayFouls: 6,
      homeTOL: 1,
      awayTOL: 1,
    });
  });

  it('U12: 0 TOL in period 1, unchanged later', () => {
    expect(getNextPeriodState({ ...fouled, period: 0 }, u12)).toMatchObject({ timer: minutes(5), homeTOL: 0 });
    expect(getNextPeriodState({ ...fouled, period: 1 }, u12)).toMatchObject({ homeTOL: 1, awayTOL: 0 });
  });

  it('setTol 0 is applied (not treated as "unchanged")', () => {
    expect(getNextPeriodState({ ...fouled, period: 8 }, u12)).toMatchObject({ homeTOL: 0, awayTOL: 0 });
  });
});

describe('canStartOvertime', () => {
  const endOfGame = state({ period: 4, timer: 0, homePoints: 70, awayPoints: 70 });

  it('after the last period with the clock run out and a tied score', () => {
    expect(canStartOvertime(endOfGame, adults)).toBe(true);
    expect(canStartOvertime({ ...endOfGame, period: 5 }, adults)).toBe(true);
  });

  it.each([
    ['before the last period', { period: 3 }],
    ['clock still has time', { timer: 1 }],
    ['during the pause', { isPause: true }],
    ['score not tied', { homePoints: 71 }],
  ])('not %s', (_, overrides) => {
    expect(canStartOvertime({ ...endOfGame, ...overrides }, adults)).toBe(false);
  });
});

describe('timeoutClockTick', () => {
  it('counts down and plays the short buzzer at 10 s', () => {
    expect(TIMEOUT_WARN_AT).toBe(seconds(10));
    expect(timeoutClockTick(seconds(60))).toEqual({ timer: seconds(60) - 1, buzzer: null, end: false });
    expect(timeoutClockTick(seconds(10))).toEqual({ timer: seconds(10) - 1, buzzer: 'short', end: false });
    expect(timeoutClockTick(2)).toEqual({ timer: 1, buzzer: null, end: false });
  });

  it('ends with the mid buzzer in the tick in which it reaches 0', () => {
    expect(timeoutClockTick(1)).toEqual({ timer: 0, buzzer: 'mid', end: true });
    expect(timeoutClockTick(0)).toEqual({ timer: 0, buzzer: 'mid', end: true });
  });

  it('a full timeout: 600 ticks, one short and one mid buzzer', () => {
    let timer = seconds(60);
    const buzzers = [];
    let ticks = 0;
    for (;;) {
      ticks++;
      const result = timeoutClockTick(timer);
      if (result.buzzer) {
        buzzers.push(result.buzzer);
      }
      if (result.end) {
        break;
      }
      timer = result.timer;
    }
    expect(ticks).toBe(seconds(60));
    expect(buzzers).toEqual(['short', 'mid']);
  });
});

/**
 * Plays a game tick by tick the way the Controller does: START_PAUSE starts the pause, NEXT_PERIOD applies
 * getNextPeriodState and the clock is started again right away (on the Controller the operator does that). Stops at
 * GAME_OVER / ASK_OVERTIME. `onTick(state)` may change the state before each tick (points, fouls, timeouts).
 *
 * @returns {{ state: import('./clocklogic.js').GameState; events: string[]; end: string }}
 */
function playGame(settings, startState, onTick = () => {}) {
  let s = { ...startState };
  const events = [];
  const label = () => (s.isPause ? `pause ${s.period}` : `period ${s.period}`);
  for (let i = 0; i < 1_000_000; i++) {
    onTick(s);
    const result = gameClockTick(s, settings);
    if (result.buzzer) {
      // the value on the display right after the tick
      events.push(`${label()}: ${result.buzzer} buzzer, display ${result.timer}`);
    }
    s = { ...s, timer: result.timer, homeTOL: result.homeTOL, awayTOL: result.awayTOL };
    if (result.end === null) {
      continue;
    }
    events.push(`${label()}: ${result.end}`);
    if (result.end === CLOCK_END.START_PAUSE) {
      s = { ...s, timer: result.pauseTimer, isPause: true };
    } else if (result.end === CLOCK_END.NEXT_PERIOD) {
      s = { ...s, ...getNextPeriodState(s, settings) };
    } else {
      return { state: s, events, end: result.end };
    }
  }
  throw new Error('game did not end');
}

describe('full game', () => {
  const pregame = state({ period: 0, isPause: true, timer: minutes(15), homeTOL: 5, awayTOL: 5 });

  it('Erwachsene 4x10: PREGAME, 4 periods with pauses, buzzers in the right places', () => {
    const { events, state: end } = playGame(adults, { ...pregame, homePoints: 80, awayPoints: 78 });
    expect(events).toEqual([
      'pause 0: long buzzer, display 0',
      'pause 0: NEXT_PERIOD',
      'period 1: long buzzer, display 0',
      'period 1: START_PAUSE',
      'pause 1: short buzzer, display 299',
      'pause 1: long buzzer, display 0',
      'pause 1: NEXT_PERIOD',
      'period 2: long buzzer, display 0',
      'period 2: START_PAUSE',
      'pause 2: long buzzer, display 0',
      'pause 2: NEXT_PERIOD',
      'period 3: long buzzer, display 0',
      'period 3: START_PAUSE',
      'pause 3: short buzzer, display 299',
      'pause 3: long buzzer, display 0',
      'pause 3: NEXT_PERIOD',
      'period 4: long buzzer, display 0',
      'period 4: GAME_OVER',
    ]);
    expect(end).toMatchObject({ period: 4, timer: 0, isPause: false });
  });

  it('takes exactly as many ticks as the clocks say', () => {
    let ticks = 0;
    playGame(adults, { ...pregame, homePoints: 1 }, () => ticks++);
    const clockTime = minutes(15) + 4 * minutes(10) + minutes(2) + minutes(15) + minutes(2);
    expect(ticks).toBe(clockTime);
  });

  it('TOL and fouls over a game', () => {
    const log = [];
    let lastPeriod = -1;
    const { state: end } = playGame(adults, { ...pregame, homePoints: 1 }, (s) => {
      if (s.period !== lastPeriod) {
        log.push(`${s.period}: TOL ${s.homeTOL}/${s.awayTOL}, fouls ${s.homeFouls}/${s.awayFouls}`);
        lastPeriod = s.period;
      }
      // home takes a timeout and commits a foul in every period; away takes all its timeouts in Q4 (before 2 min)
      if (!s.isPause && s.timer === minutes(5)) {
        s.homeTOL = Math.max(0, s.homeTOL - 1);
        s.homeFouls++;
      }
      if (!s.isPause && s.period === 4 && s.timer === minutes(3)) {
        s.awayTOL = 0;
      }
    });
    expect(log).toEqual([
      '0: TOL 5/5, fouls 0/0',
      '1: TOL 2/2, fouls 0/0',
      '2: TOL 1/2, fouls 0/0',
      '3: TOL 3/3, fouls 0/0',
      '4: TOL 2/3, fouls 0/0',
    ]);
    // Q4: home 2 -> 1 (timeout), cap 2 does not raise it; away 0
    expect(end).toMatchObject({ homeTOL: 1, awayTOL: 0, homeFouls: 1, awayFouls: 0 });
  });

  it('tied after Q4: overtime with pause, 1 TOL, fouls kept, then game over', () => {
    const first = playGame(adults, { ...pregame, homePoints: 70, awayPoints: 70, homeFouls: 0 }, (s) => {
      if (s.period === 4 && !s.isPause && s.timer === minutes(1)) {
        s.homeFouls = 5;
      }
    });
    expect(first.end).toBe(CLOCK_END.ASK_OVERTIME);
    expect(canStartOvertime(first.state, adults)).toBe(true);

    // what startOvertime() in the Controller does: the pause after Q4, then the clock runs
    const beforeOvertime = { ...first.state, isPause: true, timer: adults.periods[3].pauseAfter };
    const overtime = playGame(adults, beforeOvertime, (s) => {
      if (s.period === 5 && s.timer === 1) {
        s.homePoints = 72;
      }
    });
    expect(overtime.events).toEqual([
      'pause 4: short buzzer, display 299',
      'pause 4: long buzzer, display 0',
      'pause 4: NEXT_PERIOD',
      'period 5: long buzzer, display 0',
      'period 5: GAME_OVER',
    ]);
    expect(overtime.state).toMatchObject({ period: 5, homeTOL: 1, awayTOL: 1, homeFouls: 5 });
  });

  it('U12 8x5: 8 periods, 1 minute pauses, 10 minute halftime', () => {
    const { events } = playGame(u12, { ...pregame, homePoints: 1 });
    const pauses = events.filter((e) => e.endsWith('START_PAUSE')).length;
    expect(pauses).toBe(7);
    expect(events.at(-1)).toBe('period 8: GAME_OVER');
    // warning buzzer in every pause (30 s), incl. halftime
    expect(events.filter((e) => e.includes('short buzzer'))).toHaveLength(7);
  });
});

describe('getEarlyEnd', () => {
  const base = { timeoutRunning: false, period: 2, isPause: false, pauseStarting: false };

  it('ends a running timeout first, also during a pause', () => {
    expect(getEarlyEnd({ ...base, timeoutRunning: true })).toBe(EARLY_END.TIMEOUT);
    expect(getEarlyEnd({ ...base, timeoutRunning: true, isPause: true })).toBe(EARLY_END.TIMEOUT);
    expect(getEarlyEnd({ ...base, timeoutRunning: true, period: 0 })).toBe(EARLY_END.TIMEOUT);
  });

  it('ends the pause, also in the 3 s before it starts', () => {
    expect(getEarlyEnd({ ...base, isPause: true })).toBe(EARLY_END.PAUSE);
    expect(getEarlyEnd({ ...base, pauseStarting: true })).toBe(EARLY_END.PAUSE);
  });

  it('ends PREGAME (period 0), even if the pause flag is wrong', () => {
    expect(getEarlyEnd({ ...base, period: 0, isPause: true })).toBe(EARLY_END.PREGAME);
    expect(getEarlyEnd({ ...base, period: 0, isPause: false })).toBe(EARLY_END.PREGAME);
  });

  it('has nothing to end during game time', () => {
    expect(getEarlyEnd(base)).toBe(null);
  });
});
