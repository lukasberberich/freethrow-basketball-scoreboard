import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  addUploadedFiles,
  BASKETBALL_LOGO_URL,
  displayFileName,
  getColorScheme,
  getContrastTextColor,
  getLeftTeam,
  getLogoSrc,
  getMainStyle,
  NO_BACKGROUND_COLOR,
  logoAfterDelete,
  getNewTimerToStart,
  getTimeToDisplay,
  minutes,
  normalizeLogo,
  otherTeam,
  seconds,
} from './main.js';

describe('minutes / seconds', () => {
  it('convert to tenths of a second', () => {
    expect(minutes(10)).toBe(6000);
    expect(minutes(1.5)).toBe(900);
    expect(seconds(24)).toBe(240);
  });
});

describe('getTimeToDisplay', () => {
  describe('default (minutes, tenths below one minute)', () => {
    it.each([
      [minutes(10), '10:00'],
      [minutes(1), '01:00'],
      [seconds(599), '09:59'],
      [minutes(60) - seconds(1), '59:59'],
      // above one minute, seconds are rounded up: 09:59.9 shows 10:00, 01:00.5 shows 01:01
      [minutes(10) - 1, '10:00'],
      [minutes(1) + 5, '01:01'],
      [minutes(1) + seconds(59) + 9, '02:00'],
      // below one minute, tenths are shown
      [minutes(1) - 1, '59.9'],
      [seconds(5), '05.0'],
      [3, '00.3'],
      [0, '00.0'],
    ])('%i -> %s', (timer, text) => {
      expect(getTimeToDisplay(timer)).toBe(text);
    });
  });

  it('without tenths, shows mm:ss below one minute as well (rounded up)', () => {
    const options = { displayMinutes: true, displayTenthSeconds: false, displayNull: true };
    expect(getTimeToDisplay(seconds(30), options)).toBe('00:30');
    expect(getTimeToDisplay(seconds(30) - 1, options)).toBe('00:30');
    expect(getTimeToDisplay(1, options)).toBe('00:01');
  });

  it('without minutes, shows seconds (e.g. timeout clock)', () => {
    const withTenths = { displayMinutes: false, displayTenthSeconds: true, displayNull: true };
    const withoutTenths = { displayMinutes: false, displayTenthSeconds: false, displayNull: true };
    expect(getTimeToDisplay(seconds(60), withTenths)).toBe('60.0');
    expect(getTimeToDisplay(seconds(60), withoutTenths)).toBe('60');
    expect(getTimeToDisplay(seconds(9) + 1, withoutTenths)).toBe('10');
    expect(getTimeToDisplay(seconds(5), withoutTenths)).toBe('05');
  });

  it('displayNull: false hides 0 only', () => {
    const options = { displayMinutes: false, displayTenthSeconds: false, displayNull: false };
    expect(getTimeToDisplay(0, options)).toBe('');
    expect(getTimeToDisplay(1, options)).toBe('01');
  });
});

describe('getNewTimerToStart', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('subtracts the time elapsed since the message was sent', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-03T18:00:01.500Z'));
    expect(getNewTimerToStart(minutes(10), '2026-12-03T18:00:00.000Z')).toBe(minutes(10) - 15);
  });

  it('keeps the timer when no time has passed', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-03T18:00:00.000Z'));
    expect(getNewTimerToStart(seconds(24), '2026-12-03T18:00:00.000Z')).toBe(seconds(24));
  });

  it('drops partial tenths', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-03T18:00:00.050Z'));
    expect(getNewTimerToStart(100, '2026-12-03T18:00:00.000Z')).toBe(99);
  });
});

describe('displayFileName', () => {
  it('strips the cache-busting suffix', () => {
    expect(displayFileName('logos/team.png?1733245200000')).toBe('logos/team.png');
    expect(displayFileName('logos/team.png')).toBe('logos/team.png');
  });
});

describe('addUploadedFiles', () => {
  it('appends all uploaded files in order with a cache-busting suffix', () => {
    expect(addUploadedFiles(['a.png?1'], ['b.png', 'c.jpg'], 5)).toEqual(['a.png?1', 'b.png?5', 'c.jpg?5']);
  });

  it('replaces files with the same name instead of listing them twice', () => {
    expect(addUploadedFiles(['a.png?1', 'b.png', 'c.png?2'], ['b.png', 'a.png'], 7)).toEqual([
      'c.png?2',
      'b.png?7',
      'a.png?7',
    ]);
  });

  it('works with an empty list and ignores duplicate uploads', () => {
    expect(addUploadedFiles([], ['a.png', 'a.png'], 3)).toEqual(['a.png?3']);
  });
});

describe('normalizeLogo', () => {
  it('keeps a file name', () => {
    expect(normalizeLogo('team.png')).toBe('team.png');
    expect(normalizeLogo('team.png?1733245200000')).toBe('team.png?1733245200000');
  });

  it('maps every form of "no logo" to null', () => {
    for (const value of [null, undefined, '', '  ', 'null', 'undefined', 0, false]) {
      expect(normalizeLogo(value)).toBeNull();
    }
  });
});

describe('logoAfterDelete', () => {
  it('removes the deleted logo, also with a cache-busting suffix', () => {
    expect(logoAfterDelete('team.png', 'team.png')).toBeNull();
    expect(logoAfterDelete('team.png?1733245200000', 'team.png')).toBeNull();
  });

  it('keeps another logo or no logo', () => {
    expect(logoAfterDelete('other.png?1733245200000', 'team.png')).toBe('other.png?1733245200000');
    expect(logoAfterDelete(null, 'team.png')).toBeNull();
    expect(logoAfterDelete('', 'team.png')).toBe('');
  });
});

describe('getLogoSrc', () => {
  it('points to the uploaded logo', () => {
    expect(getLogoSrc('team.png?1733245200000')).toBe('/logos/team.png?1733245200000');
  });

  it('shows the basketball SVG without a logo', () => {
    expect(getLogoSrc(null)).toBe(BASKETBALL_LOGO_URL);
    expect(getLogoSrc('')).toBe(BASKETBALL_LOGO_URL);
    expect(getLogoSrc('null')).toBe(BASKETBALL_LOGO_URL);
  });

  it('is a valid SVG data URL', () => {
    expect(BASKETBALL_LOGO_URL.startsWith('data:image/svg+xml,')).toBe(true);
    expect(decodeURIComponent(BASKETBALL_LOGO_URL.slice('data:image/svg+xml,'.length))).toMatch(/^<svg[\s\S]*<\/svg>$/);
  });
});

describe('getLeftTeam', () => {
  it.each([
    // controllerSwapped, displayMirrored, team on the left of the display
    [false, false, 'home'], // like the controller
    [true, false, 'away'], // controller swapped, display follows
    [false, true, 'away'], // display mirrored
    [true, true, 'home'], // swapped and mirrored cancel out
  ])('swapped %s, mirrored %s -> %s', (swapped, mirrored, expected) => {
    expect(getLeftTeam(swapped, mirrored)).toBe(expected);
  });

  it('treats missing values as false', () => {
    expect(getLeftTeam(undefined, null)).toBe('home');
  });
});

describe('otherTeam', () => {
  it('returns the opposing team', () => {
    expect(otherTeam('home')).toBe('away');
    expect(otherTeam('away')).toBe('home');
  });
});

describe('getContrastTextColor / getColorScheme', () => {
  it('uses white text and a dark scheme on dark backgrounds', () => {
    expect(getContrastTextColor('#2e3033')).toBe('#ffffff');
    expect(getColorScheme('#2e3033')).toBe('dark');
    expect(getColorScheme('#000000')).toBe('dark');
  });

  it('uses black text and a light scheme on light backgrounds', () => {
    expect(getContrastTextColor('#ffffff')).toBe('#000000');
    expect(getColorScheme('#ffffff')).toBe('light');
    expect(getColorScheme('#e9ecef')).toBe('light');
  });
});

describe('getMainStyle', () => {
  it('uses the display gray without background, never --surface (overridden in the controller and dialogs)', () => {
    expect(NO_BACKGROUND_COLOR).toBe('var(--display-background)');
    expect(
      getMainStyle(
        () => '',
        () => '#ffffff',
      ),
    ).toEqual({ background: NO_BACKGROUND_COLOR, color: '#ffffff' });
  });

  it('puts the background image over the gray', () => {
    expect(
      getMainStyle(
        () => 'hall.jpg',
        () => null,
      ).background,
    ).toBe('var(--display-background) center / cover no-repeat url("/backgrounds/hall.jpg")');
  });
});
