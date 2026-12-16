import { describe, expect, it } from 'vitest';
import {
  emptySoundboard,
  getSoundLabel,
  isSoundFile,
  MAX_SOUND_NAME_LENGTH,
  normalizeSoundboard,
  SOUNDBOARD_SIZE,
  soundboardAfterDelete,
  soundFileName,
  visibleSoundboardSlots,
} from './soundboard.js';

describe('soundFileName', () => {
  it('keeps only the file name, without folders and cache-busting suffix', () => {
    expect(soundFileName('swish.mp3')).toBe('swish.mp3');
    expect(soundFileName('swish.mp3?1700000000000')).toBe('swish.mp3');
    expect(soundFileName('../../etc/passwd')).toBe('passwd');
    expect(soundFileName('..\\..\\x.mp3')).toBe('x.mp3');
  });

  it('returns null for none, hidden files and stored null strings', () => {
    for (const value of [null, undefined, '', '  ', '.hidden.mp3', 'null', 'undefined', 42, {}, 'folder/']) {
      expect(soundFileName(value)).toBe(null);
    }
  });
});

describe('isSoundFile', () => {
  it('accepts audio extensions, case ignored', () => {
    expect(isSoundFile('a.mp3')).toBe(true);
    expect(isSoundFile('A.WAV')).toBe(true);
    expect(isSoundFile('a.m4a?123')).toBe(true);
  });

  it('rejects other files', () => {
    expect(isSoundFile('a.png')).toBe(false);
    expect(isSoundFile('mp3')).toBe(false);
    expect(isSoundFile('a.mp3.exe')).toBe(false);
    expect(isSoundFile(null)).toBe(false);
  });
});

describe('normalizeSoundboard', () => {
  it('gives empty slots for missing or invalid values', () => {
    expect(emptySoundboard()).toHaveLength(SOUNDBOARD_SIZE);
    for (const value of [undefined, null, 'x', {}, []]) {
      expect(normalizeSoundboard(value)).toEqual(emptySoundboard());
    }
  });

  it('keeps valid slots and fills up to the fixed size', () => {
    const result = normalizeSoundboard([{ name: ' +3 ', sound: 'swish.mp3' }]);
    expect(result).toHaveLength(SOUNDBOARD_SIZE);
    expect(result[0]).toEqual({ name: '+3', sound: 'swish.mp3' });
    expect(result.slice(1)).toEqual(emptySoundboard().slice(1));
  });

  it('drops extra slots, cuts long names, strips paths and suffixes, drops non-audio files', () => {
    const input = Array.from({ length: 8 }, () => ({ name: 'x'.repeat(50), sound: '../up/a.mp3?99' }));
    input[1] = { name: 42, sound: 'bild.png' };
    input[2] = null;
    const result = normalizeSoundboard(input);
    expect(result).toHaveLength(SOUNDBOARD_SIZE);
    expect(result[0]).toEqual({ name: 'x'.repeat(MAX_SOUND_NAME_LENGTH), sound: 'a.mp3' });
    expect(result[1]).toEqual({ name: '', sound: null });
    expect(result[2]).toEqual({ name: '', sound: null });
  });

  it('returns new objects (the input is not changed)', () => {
    const input = [{ name: 'a', sound: 'a.mp3' }];
    const result = normalizeSoundboard(input);
    result[0].name = 'b';
    expect(input[0].name).toBe('a');
  });
});

describe('soundboardAfterDelete', () => {
  it('removes the deleted sound from every slot, names stay', () => {
    const board = normalizeSoundboard([
      { name: 'A', sound: 'a.mp3' },
      { name: 'B', sound: 'b.mp3' },
      { name: 'A2', sound: 'a.mp3' },
    ]);
    const result = soundboardAfterDelete(board, 'a.mp3?123');
    expect(result[0]).toEqual({ name: 'A', sound: null });
    expect(result[1]).toEqual({ name: 'B', sound: 'b.mp3' });
    expect(result[2]).toEqual({ name: 'A2', sound: null });
  });
});

describe('getSoundLabel', () => {
  it('prefers the name, else the file name without extension', () => {
    expect(getSoundLabel({ name: 'AUSGEFOULT', sound: 'x.mp3' })).toBe('AUSGEFOULT');
    expect(getSoundLabel({ name: '', sound: 'swish.sound.mp3' })).toBe('swish.sound');
    expect(getSoundLabel({ name: '', sound: null })).toBe('');
    expect(getSoundLabel(undefined)).toBe('');
  });
});

describe('visibleSoundboardSlots', () => {
  it('lists the indexes of the buttons with a sound, in order', () => {
    const board = normalizeSoundboard([
      { name: 'A', sound: null },
      { name: '', sound: 'b.mp3' },
      { name: 'C', sound: null },
      { name: 'D', sound: 'd.mp3' },
    ]);
    expect(visibleSoundboardSlots(board)).toEqual([1, 3]);
  });

  it('hides buttons with a name but without a sound', () => {
    expect(visibleSoundboardSlots([{ name: 'NUR NAME', sound: null }])).toEqual([]);
  });

  it('shows nothing for an empty or invalid soundboard', () => {
    expect(visibleSoundboardSlots(emptySoundboard())).toEqual([]);
    expect(visibleSoundboardSlots(undefined)).toEqual([]);
  });

  it('ignores sounds without a sound extension (normalized away)', () => {
    expect(visibleSoundboardSlots([{ name: 'X', sound: 'bild.png' }])).toEqual([]);
  });
});
