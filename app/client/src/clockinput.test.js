import { describe, expect, it } from 'vitest';
import {
  clampClockTime,
  formatClockField,
  joinClockTime,
  MAX_CLOCK_TIME,
  parseClockField,
  sanitizeClockField,
  splitClockTime,
  stepClockTime,
} from './clockinput.js';
import { minutes, seconds } from './main.js';

describe('clampClockTime / splitClockTime / joinClockTime', () => {
  it('limits to 0 … 90:59.9', () => {
    expect(MAX_CLOCK_TIME).toBe(minutes(90) + seconds(59) + 9);
    expect(clampClockTime(-5)).toBe(0);
    expect(clampClockTime(MAX_CLOCK_TIME + 1)).toBe(MAX_CLOCK_TIME);
    expect(clampClockTime(undefined)).toBe(0);
  });

  it('splits into minutes, seconds and tenths and joins them again', () => {
    const time = minutes(10) + seconds(5) + 3;
    expect(splitClockTime(time)).toEqual({ minutes: 10, seconds: 5, tenthSeconds: 3 });
    expect(joinClockTime(splitClockTime(time))).toBe(time);
    expect(splitClockTime(0)).toEqual({ minutes: 0, seconds: 0, tenthSeconds: 0 });
  });
});

describe('stepClockTime', () => {
  it('carries into the next field', () => {
    expect(stepClockTime(seconds(59) + 9, 'tenthSeconds', 1)).toBe(minutes(1));
    expect(stepClockTime(minutes(1), 'seconds', -1)).toBe(seconds(59));
    expect(stepClockTime(minutes(1), 'tenthSeconds', -1)).toBe(seconds(59) + 9);
    expect(stepClockTime(minutes(1), 'minutes', 1)).toBe(minutes(2));
  });

  it('stops at 0 and at the maximum', () => {
    expect(stepClockTime(seconds(30), 'minutes', -1)).toBe(0);
    expect(stepClockTime(minutes(90) + seconds(30), 'minutes', 1)).toBe(MAX_CLOCK_TIME);
  });
});

describe('sanitizeClockField', () => {
  it('keeps digits only, as many as the field has', () => {
    expect(sanitizeClockField('minutes', '1a2')).toBe('12');
    expect(sanitizeClockField('minutes', '123')).toBe('12');
    expect(sanitizeClockField('tenthSeconds', '57')).toBe('5');
    expect(sanitizeClockField('seconds', ' ')).toBe('');
  });

  it('does not go above the largest value', () => {
    expect(sanitizeClockField('minutes', '95')).toBe('90');
    expect(sanitizeClockField('seconds', '75')).toBe('59');
    expect(sanitizeClockField('seconds', '7')).toBe('7');
  });
});

describe('parseClockField / formatClockField', () => {
  it('reads an empty field as 0', () => {
    expect(parseClockField('')).toBe(0);
    expect(parseClockField('07')).toBe(7);
  });

  it('shows minutes and seconds with two digits', () => {
    expect(formatClockField('minutes', 5)).toBe('05');
    expect(formatClockField('seconds', 0)).toBe('00');
    expect(formatClockField('tenthSeconds', 3)).toBe('3');
  });
});
