import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PRESET_NAME,
  PRESETS,
  getNumberOfPeriods,
  getPeriodConfig,
  getPeriodDisplay,
  getPeriodOptions,
  getPeriodTiles,
  getPreset,
  isLastPeriodOrLater,
  isOvertime,
  parseSettings,
} from './gametime.js';
import { minutes, seconds } from './main.js';

const adults = getPreset('Erwachsene 4x10');
const u12 = getPreset('U12 8x5');

describe('getPreset', () => {
  it('returns a copy, so changes do not leak into PRESETS', () => {
    const settings = getPreset('Erwachsene 4x10');
    settings.periods[0].duration = 1;
    expect(PRESETS['Erwachsene 4x10'].periods[0].duration).toBe(minutes(10));
  });

  it('falls back to the default preset for unknown names', () => {
    expect(getPreset('gibt es nicht').preset).toBe(DEFAULT_PRESET_NAME);
  });
});

describe('preset Erwachsene 4x10', () => {
  it('has 4 periods of 10 minutes', () => {
    expect(getNumberOfPeriods(adults)).toBe(4);
    expect(adults.periods.every((p) => p.duration === minutes(10))).toBe(true);
  });

  it('sets 2 TOL in the first half and 3 TOL in the second half', () => {
    expect(adults.periods.map((p) => p.setTol)).toEqual([2, null, 3, null]);
  });

  it('has a 15 minute halftime without warning buzzer', () => {
    expect(adults.periods[1].pauseAfter).toBe(minutes(15));
    expect(adults.periods[1].warnBuzzerAt).toBeNull();
    expect(adults.periods[0].warnBuzzerAt).toBe(seconds(30));
  });

  it('caps TOL at 2 in the last 2 minutes of period 4 only', () => {
    expect(adults.periods[3].tolCap).toEqual({ max: 2, remaining: minutes(2) });
    expect(adults.periods.slice(0, 3).every((p) => p.tolCap === null)).toBe(true);
  });

  it('overtime: 5 minutes, 1 TOL, fouls are kept', () => {
    expect(adults.overtime).toMatchObject({ duration: minutes(5), setTol: 1, resetFouls: false });
  });
});

describe('preset U12 8x5', () => {
  it('has 8 periods of 5 minutes, 10 minute halftime after period 4', () => {
    expect(getNumberOfPeriods(u12)).toBe(8);
    expect(u12.periods.map((p) => p.pauseAfter / 600)).toEqual([1, 1, 1, 10, 1, 1, 1, 1]);
  });

  it('has no timeouts', () => {
    expect(u12.periods[0].setTol).toBe(0);
    expect(u12.overtime.setTol).toBe(0);
  });
});

describe('parseSettings', () => {
  it('maps null (server default) to the default preset', () => {
    expect(parseSettings(null)).toEqual(getPreset(DEFAULT_PRESET_NAME));
  });

  it('parses a JSON string from the DB', () => {
    expect(parseSettings(JSON.stringify(u12))).toEqual(u12);
  });

  it('returns objects unchanged', () => {
    expect(parseSettings(u12)).toBe(u12);
  });

  it.each([
    ['invalid JSON', '{kaputt'],
    ['no periods', JSON.stringify({ periods: [], overtime: {} })],
    ['no overtime', JSON.stringify({ periods: [{}] })],
    ['the string "null"', 'null'],
    ['empty string', ''],
  ])('falls back to the default preset for %s', (_, value) => {
    expect(parseSettings(value).preset).toBe(DEFAULT_PRESET_NAME);
  });
});

describe('isOvertime / isLastPeriodOrLater', () => {
  it.each([
    [0, false, false],
    [1, false, false],
    [3, false, false],
    [4, false, true],
    [5, true, true],
    [6, true, true],
  ])('period %i: overtime=%s, lastOrLater=%s', (period, overtime, lastOrLater) => {
    expect(isOvertime(adults, period)).toBe(overtime);
    expect(isLastPeriodOrLater(adults, period)).toBe(lastOrLater);
  });

  it('depends on the number of periods', () => {
    expect(isLastPeriodOrLater(u12, 4)).toBe(false);
    expect(isLastPeriodOrLater(u12, 8)).toBe(true);
    expect(isOvertime(u12, 8)).toBe(false);
    expect(isOvertime(u12, 9)).toBe(true);
  });
});

describe('getPeriodConfig', () => {
  it('returns null for PREGAME', () => {
    expect(getPeriodConfig(adults, 0)).toBeNull();
  });

  it('returns the config of regular periods (1-based)', () => {
    expect(getPeriodConfig(adults, 1)).toBe(adults.periods[0]);
    expect(getPeriodConfig(adults, 4)).toBe(adults.periods[3]);
  });

  it('returns the overtime config for every overtime', () => {
    expect(getPeriodConfig(adults, 5)).toBe(adults.overtime);
    expect(getPeriodConfig(adults, 7)).toBe(adults.overtime);
  });
});

describe('getPeriodDisplay', () => {
  it.each([
    [0, 'PREGAME'],
    [1, 'Q 1'],
    [4, 'Q 4'],
    [5, 'OT 1'],
    [6, 'OT 2'],
  ])('Erwachsene: period %i -> %s', (period, label) => {
    expect(getPeriodDisplay(adults, period)).toBe(label);
  });

  it('uses the period label of the preset', () => {
    expect(getPeriodDisplay(u12, 8)).toBe('P 8');
    expect(getPeriodDisplay(u12, 9)).toBe('OT 1');
  });

  it('shows only the number when the label is empty', () => {
    expect(getPeriodDisplay({ ...adults, periodLabel: '' }, 2)).toBe('2');
  });
});

describe('getPeriodOptions', () => {
  it('starts with PREGAME and lists every period with and without pause', () => {
    const options = getPeriodOptions(adults, 1);
    expect(options.map((o) => o.label)).toEqual([
      'PREGAME',
      'Q 1',
      'Q 1 - PAUSE',
      'Q 2',
      'Q 2 - PAUSE',
      'Q 3',
      'Q 3 - PAUSE',
      'Q 4',
      'Q 4 - PAUSE',
      'OT 1',
    ]);
    expect(options[0]).toEqual({ label: 'PREGAME', period: 0, isCurrentlyPause: true });
    expect(options[2]).toEqual({ label: 'Q 1 - PAUSE', period: 1, isCurrentlyPause: true });
  });

  it('has 5 overtimes by default and no pause after the last one', () => {
    const options = getPeriodOptions(adults);
    expect(options.at(-1)).toEqual({ label: 'OT 5', period: 9, isCurrentlyPause: false });
  });
});

describe('getPeriodTiles', () => {
  it('groups PREGAME, the periods and the overtimes with the pause after each', () => {
    const tiles = getPeriodTiles(adults, 2);
    expect(tiles.pregame).toEqual({ label: 'PREGAME', period: 0, isCurrentlyPause: true });
    expect(tiles.periods.map((c) => [c.play.label, c.pause?.label])).toEqual([
      ['Q 1', 'Q 1 - PAUSE'],
      ['Q 2', 'Q 2 - PAUSE'],
      ['Q 3', 'Q 3 - PAUSE'],
      ['Q 4', 'Q 4 - PAUSE'],
    ]);
    // no pause after the last overtime offered
    expect(tiles.overtimes.map((c) => [c.play.label, c.pause?.label])).toEqual([
      ['OT 1', 'OT 1 - PAUSE'],
      ['OT 2', undefined],
    ]);
  });

  it('holds every option of getPeriodOptions once', () => {
    const tiles = getPeriodTiles(u12);
    const all = [tiles.pregame, ...[...tiles.periods, ...tiles.overtimes].flatMap((c) => [c.play, c.pause])];
    expect(all.filter(Boolean)).toEqual(getPeriodOptions(u12));
  });
});
