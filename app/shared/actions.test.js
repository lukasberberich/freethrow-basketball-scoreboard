import { describe, expect, it } from 'vitest';
import { ACTIONS, GAMETIME_DB_KEY, READ_ACTIONS } from './actions.js';

/** All string values of a nested action object. */
function leaves(object) {
  return Object.values(object).flatMap((value) => (typeof value === 'string' ? [value] : leaves(value)));
}

const writeActions = leaves(ACTIONS);
const readActions = leaves(READ_ACTIONS);

describe('shared actions', () => {
  it('has no duplicate action names', () => {
    expect(new Set(writeActions).size).toBe(writeActions.length);
    expect(new Set(readActions).size).toBe(readActions.length);
  });

  it('names every action after its own path (ACTIONS.HOME.POINTS = HOME.POINTS, READ_ACTIONS.X = READ.X)', () => {
    // the only exceptions: UPLOAD.LOGO / BACKGROUND / SOUND are strings, so their deletes can't be nested below them
    const exceptions = {
      'UPLOAD.LOGO_DELETE': 'UPLOAD.LOGO.DELETE',
      'UPLOAD.BACKGROUND_DELETE': 'UPLOAD.BACKGROUND.DELETE',
      'UPLOAD.SOUND_DELETE': 'UPLOAD.SOUND.DELETE',
    };
    const check = (object, prefix) => {
      for (const [key, value] of Object.entries(object)) {
        const name = prefix ? `${prefix}.${key}` : key;
        if (typeof value === 'string') {
          expect(value).toBe(exceptions[name] ?? name);
        } else {
          check(value, name);
        }
      }
    };
    check(ACTIONS, '');
    check(READ_ACTIONS, 'READ');
  });

  it('answers every READ action with an existing write action (the server replies with the stored action name)', () => {
    for (const read of readActions) {
      expect(read.startsWith('READ.')).toBe(true);
      const answer = read.substring('READ.'.length);
      if (answer.startsWith('UPLOAD.AVAILABLE_')) {
        // file listings: answered with the READ action itself
        continue;
      }
      if (answer === GAMETIME_DB_KEY) {
        // answered with the last stored TIME.GAMECLOCK.SET|START|PAUSE
        expect(Object.values(ACTIONS.TIME.GAMECLOCK).every((a) => a.startsWith(GAMETIME_DB_KEY + '.'))).toBe(true);
        continue;
      }
      expect(writeActions).toContain(answer);
    }
  });

  it('has a READ action for every CONFIG action', () => {
    for (const action of leaves(ACTIONS.CONFIG)) {
      expect(readActions).toContain('READ.' + action);
    }
  });
});
