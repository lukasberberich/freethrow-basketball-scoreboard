import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  backgroundAfterDelete,
  BASKETBALL_LOGO_URL,
  filterFileNames,
  getColorScheme,
  getContrastTextColor,
  getLeftTeam,
  getLogoSrc,
  getMainStyle,
  NO_BACKGROUND_COLOR,
  logoAfterDelete,
  getNewTimerToStart,
  getTimeToDisplay,
  getTimerUntil,
  isGameClockShortcut,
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

  it('never returns less than 0 for a START that has run out', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-03T20:00:00.000Z'));
    expect(getNewTimerToStart(seconds(5), '2026-12-03T18:00:00.000Z')).toBe(0);
  });

  it('drops partial tenths', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-03T18:00:00.050Z'));
    expect(getNewTimerToStart(100, '2026-12-03T18:00:00.000Z')).toBe(99);
  });
});

describe('normalizeLogo', () => {
  it('keeps a file name', () => {
    expect(normalizeLogo('team.png')).toBe('team.png');
  });

  it('maps every form of "no logo" to null', () => {
    for (const value of [null, undefined, '', '  ', 'null', 'undefined', 0, false]) {
      expect(normalizeLogo(value)).toBeNull();
    }
  });
});

describe('logoAfterDelete', () => {
  it('removes the deleted logo', () => {
    expect(logoAfterDelete('team.png', 'team.png')).toBeNull();
  });

  it('keeps another logo or no logo', () => {
    expect(logoAfterDelete('other.png', 'team.png')).toBe('other.png');
    expect(logoAfterDelete(null, 'team.png')).toBeNull();
    expect(logoAfterDelete('', 'team.png')).toBe('');
  });
});

describe('getLogoSrc', () => {
  it('points to the uploaded logo, with its version if known', () => {
    expect(getLogoSrc('team.png')).toBe('/logos/team.png');
    expect(getLogoSrc('team.png', { 'logos/team.png': 1733245200000 })).toBe('/logos/team.png?v=1733245200000');
    expect(getLogoSrc('team.png', { 'sponsors/team.png': 5 })).toBe('/logos/team.png');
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

  it('loads the background with its version', () => {
    expect(
      getMainStyle(
        () => 'hall.jpg',
        () => null,
        { height: '10vw' },
        { 'backgrounds/hall.jpg': 42 },
      ),
    ).toEqual({
      height: '10vw',
      background: 'var(--display-background) center / cover no-repeat url("/backgrounds/hall.jpg?v=42")',
      color: '#000000',
    });
  });
});

describe('filterFileNames', () => {
  const names = ['Autohaus_Mueller.png', 'Baeckerei-Schmidt.jpg', 'Sparkasse.webp', 'Mueller_Bau.png'];

  it('keeps the whole list for an empty or missing query', () => {
    expect(filterFileNames(names, '')).toEqual(names);
    expect(filterFileNames(names, '   ')).toEqual(names);
    expect(filterFileNames(names, null)).toEqual(names);
  });

  it('ignores case and keeps the order', () => {
    expect(filterFileNames(names, 'MUELLER')).toEqual(['Autohaus_Mueller.png', 'Mueller_Bau.png']);
  });

  it('finds transliterated umlauts when typed with umlauts', () => {
    expect(filterFileNames(names, 'Müller')).toEqual(['Autohaus_Mueller.png', 'Mueller_Bau.png']);
    expect(filterFileNames(names, 'bäck')).toEqual(['Baeckerei-Schmidt.jpg']);
  });

  it('ignores separators in names and query', () => {
    expect(filterFileNames(names, 'autohausmueller')).toEqual(['Autohaus_Mueller.png']);
    expect(filterFileNames(names, 'baeckerei_schmidt')).toEqual(['Baeckerei-Schmidt.jpg']);
  });

  it('requires every word of the query', () => {
    expect(filterFileNames(names, 'mueller bau')).toEqual(['Mueller_Bau.png']);
    expect(filterFileNames(names, 'mueller sparkasse')).toEqual([]);
  });

  it('finds file extensions and ignores accents', () => {
    expect(filterFileNames(names, '.png')).toEqual(['Autohaus_Mueller.png', 'Mueller_Bau.png']);
    expect(filterFileNames(['Cafe_Lena.png'], 'Café')).toEqual(['Cafe_Lena.png']);
  });

  it('returns an empty list when nothing matches', () => {
    expect(filterFileNames(names, 'xyz')).toEqual([]);
  });

  it('always keeps the given name, in its place', () => {
    expect(filterFileNames(names, 'mueller', 'Sparkasse.webp')).toEqual([
      'Autohaus_Mueller.png',
      'Sparkasse.webp',
      'Mueller_Bau.png',
    ]);
    expect(filterFileNames(names, 'xyz', 'Sparkasse.webp')).toEqual(['Sparkasse.webp']);
    expect(filterFileNames(names, 'xyz', null)).toEqual([]);
    expect(filterFileNames(names, 'xyz', 'Gibts_nicht.png')).toEqual([]);
  });
});

describe('backgroundAfterDelete', () => {
  it('keeps everything when another file is deleted', () => {
    expect(backgroundAfterDelete({ background: 'a.jpg', defaultBackground: 'b.jpg' }, 'c.jpg')).toEqual({
      background: 'a.jpg',
      defaultBackground: 'b.jpg',
    });
  });

  it('falls back to the default when the current background is deleted', () => {
    expect(backgroundAfterDelete({ background: 'a.jpg', defaultBackground: 'b.jpg' }, 'a.jpg')).toEqual({
      background: 'b.jpg',
      defaultBackground: 'b.jpg',
    });
  });

  it('clears the default, and the current background with it when they are the same file', () => {
    expect(backgroundAfterDelete({ background: 'a.jpg', defaultBackground: 'a.jpg' }, 'a.jpg')).toEqual({
      background: '',
      defaultBackground: null,
    });
    expect(backgroundAfterDelete({ background: 'c.jpg', defaultBackground: 'a.jpg' }, 'a.jpg')).toEqual({
      background: 'c.jpg',
      defaultBackground: null,
    });
  });
});

describe('isGameClockShortcut', () => {
  const button = { tagName: 'BUTTON' };

  it('toggles the clock with space on the page and on a focused button', () => {
    expect(isGameClockShortcut(' ', { tagName: 'BODY' }, false)).toBe(true);
    expect(isGameClockShortcut(' ', button, false)).toBe(true);
    expect(isGameClockShortcut(' ', null, false)).toBe(true);
  });

  it('ignores other keys', () => {
    expect(isGameClockShortcut('Enter', button, false)).toBe(false);
    expect(isGameClockShortcut('a', { tagName: 'BODY' }, false)).toBe(false);
  });

  it('ignores space in form fields', () => {
    for (const tagName of ['INPUT', 'SELECT', 'TEXTAREA']) {
      expect(isGameClockShortcut(' ', { tagName }, false)).toBe(false);
    }
    expect(isGameClockShortcut(' ', { tagName: 'DIV', isContentEditable: true }, false)).toBe(false);
  });

  it('ignores space while a dialog is open, also on its buttons', () => {
    expect(isGameClockShortcut(' ', button, true)).toBe(false);
    expect(isGameClockShortcut(' ', { tagName: 'BODY' }, true)).toBe(false);
  });
});

describe('getTimerUntil', () => {
  const now = new Date(2026, 11, 13, 18, 59, 30, 0); // local time 18:59:30.0

  it('counts the tenths of a second until the time today', () => {
    expect(getTimerUntil('19:00', now)).toBe(seconds(30));
    expect(getTimerUntil('20:15', now)).toBe(minutes(75) + seconds(30));
  });

  it('is <= 0 for the current minute and earlier times', () => {
    expect(getTimerUntil('18:59', now)).toBe(-seconds(30));
    expect(getTimerUntil('18:00', now)).toBeLessThan(0);
  });

  it('drops partial tenths', () => {
    expect(getTimerUntil('19:00', new Date(2026, 11, 13, 18, 59, 59, 950))).toBe(0);
    expect(getTimerUntil('19:00', new Date(2026, 11, 13, 18, 59, 59, 850))).toBe(1);
  });
});
