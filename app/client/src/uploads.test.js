import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addUploadedFiles,
  createUploadTracker,
  getOverwriteQuestion,
  getOverwrites,
  mergeUploadList,
  mergeVersions,
  uploadSrc,
  UPLOAD_TIMEOUT,
} from './uploads.js';

describe('createUploadTracker', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('resolves with the server answer for the matching action and file name', async () => {
    const tracker = createUploadTracker();
    const logo = tracker.wait('UPLOAD.LOGO', 'a.png');
    const sponsor = tracker.wait('UPLOAD.SPONSOR.ADD', 'a.png');
    tracker.handleResult({ upload: 'UPLOAD.SPONSOR.ADD', filename: 'a.png', ok: false });
    tracker.handleResult({ upload: 'UPLOAD.LOGO', filename: 'a.png', ok: true });
    await expect(logo).resolves.toBe(true);
    await expect(sponsor).resolves.toBe(false);
  });

  it('ignores answers nobody waits for', async () => {
    const tracker = createUploadTracker();
    const upload = tracker.wait('UPLOAD.LOGO', 'a.png');
    tracker.handleResult({ upload: 'UPLOAD.LOGO', filename: 'b.png', ok: true });
    tracker.handleResult(undefined);
    tracker.handleResult({ upload: 'UPLOAD.LOGO', filename: 'a.png', ok: true });
    await expect(upload).resolves.toBe(true);
  });

  it('counts a missing answer as failed after the timeout', async () => {
    const tracker = createUploadTracker();
    const upload = tracker.wait('UPLOAD.BACKGROUND', 'halle.jpg');
    vi.advanceTimersByTime(UPLOAD_TIMEOUT - 1);
    tracker.handleResult({ upload: 'UPLOAD.LOGO', filename: 'halle.jpg', ok: true });
    vi.advanceTimersByTime(1);
    await expect(upload).resolves.toBe(false);
    // a late answer changes nothing
    tracker.handleResult({ upload: 'UPLOAD.BACKGROUND', filename: 'halle.jpg', ok: true });
  });

  it('only counts ok === true as stored', async () => {
    const tracker = createUploadTracker();
    const upload = tracker.wait('UPLOAD.SOUND', 'horn.mp3');
    tracker.handleResult({ upload: 'UPLOAD.SOUND', filename: 'horn.mp3', ok: 'true' });
    await expect(upload).resolves.toBe(false);
  });

  it('fails an older upload of the same file when it is uploaded again', async () => {
    const tracker = createUploadTracker(1000);
    const first = tracker.wait('UPLOAD.LOGO', 'a.png');
    const second = tracker.wait('UPLOAD.LOGO', 'a.png');
    await expect(first).resolves.toBe(false);
    tracker.handleResult({ upload: 'UPLOAD.LOGO', filename: 'a.png', ok: true });
    await expect(second).resolves.toBe(true);
  });
});

describe('mergeUploadList', () => {
  it('replaces a deleted file with a new one when the length stays the same', () => {
    expect(mergeUploadList(['a.png', 'b.png'], ['a.png', 'c.png'])).toEqual(['a.png', 'c.png']);
  });

  it('keeps the local order and appends new files in the server order', () => {
    expect(mergeUploadList(['c.png', 'a.png'], ['a.png', 'b.png', 'c.png', 'd.png'])).toEqual([
      'c.png',
      'a.png',
      'b.png',
      'd.png',
    ]);
  });

  it('drops files that are gone from the server', () => {
    expect(mergeUploadList(['a.png', 'b.png', 'c.png'], ['c.png', 'a.png'])).toEqual(['a.png', 'c.png']);
  });

  it('fills an empty list and empties it', () => {
    expect(mergeUploadList([], ['b.png', 'a.png'])).toEqual(['b.png', 'a.png']);
    expect(mergeUploadList(['a.png'], [])).toEqual([]);
  });

  it('returns the same list if nothing changed (no re-render)', () => {
    const list = ['b.png', 'a.png'];
    expect(mergeUploadList(list, ['a.png', 'b.png'])).toBe(list);
  });
});

describe('addUploadedFiles', () => {
  it('appends all uploaded files in order', () => {
    expect(addUploadedFiles(['a.png'], ['b.png', 'c.jpg'])).toEqual(['a.png', 'b.png', 'c.jpg']);
  });

  it('moves overwritten files to the end instead of listing them twice', () => {
    expect(addUploadedFiles(['a.png', 'b.png', 'c.png'], ['b.png', 'a.png'])).toEqual(['c.png', 'b.png', 'a.png']);
  });

  it('works with an empty list and ignores duplicate uploads', () => {
    expect(addUploadedFiles([], ['a.png', 'a.png'])).toEqual(['a.png']);
  });
});

describe('uploadSrc', () => {
  const versions = { 'sponsors/a.png': 1733245200000, 'logos/b.png': 7 };

  it('adds the version of the file in its folder', () => {
    expect(uploadSrc('sponsors', 'a.png', versions)).toBe('/sponsors/a.png?v=1733245200000');
    expect(uploadSrc('logos', 'b.png', versions)).toBe('/logos/b.png?v=7');
  });

  it('has no version for unknown files or another folder', () => {
    expect(uploadSrc('logos', 'a.png', versions)).toBe('/logos/a.png');
    expect(uploadSrc('sounds', 'horn.mp3')).toBe('/sounds/horn.mp3');
  });

  it('encodes the file name (older uploads may contain spaces)', () => {
    expect(uploadSrc('sounds', 'mein horn.mp3')).toBe('/sounds/mein%20horn.mp3');
  });
});

describe('mergeVersions', () => {
  it('adds and updates versions without changing the old object', () => {
    const versions = { 'logos/a.png': 1 };
    expect(mergeVersions(versions, { 'logos/a.png': 2, 'sponsors/b.png': 3 })).toEqual({
      'logos/a.png': 2,
      'sponsors/b.png': 3,
    });
    expect(versions).toEqual({ 'logos/a.png': 1 });
  });

  it('removes deleted files (null)', () => {
    expect(mergeVersions({ 'logos/a.png': 1, 'logos/b.png': 2 }, { 'logos/a.png': null })).toEqual({
      'logos/b.png': 2,
    });
  });

  it('ignores an empty update', () => {
    expect(mergeVersions({ 'logos/a.png': 1 }, undefined)).toEqual({ 'logos/a.png': 1 });
  });
});

describe('getOverwrites', () => {
  it('marks files whose name is already uploaded', () => {
    expect(getOverwrites(['a.png', 'b.png', 'c.png'], ['b.png', 'x.png'])).toEqual([false, true, false]);
  });

  it('marks a later file with the same name as an earlier one of the selection', () => {
    // logo.svg and logo.png are both stored as logo.png: the first is new, the second would overwrite it
    expect(getOverwrites(['logo.png', 'other.png', 'logo.png'], [])).toEqual([false, false, true]);
  });

  it('never marks unusable files (they fail on upload)', () => {
    expect(getOverwrites([null, null, 'a.png'], ['a.png'])).toEqual([false, false, true]);
  });

  it('is all false without uploads so far', () => {
    expect(getOverwrites(['a.png', 'b.png'], [])).toEqual([false, false]);
  });
});

describe('getOverwriteQuestion', () => {
  it('names the files once', () => {
    expect(getOverwriteQuestion(['logo.png'])).toBe('logo.png GIBT ES SCHON. ERSETZEN?');
    expect(getOverwriteQuestion(['a.png', 'b.png', 'a.png'])).toBe('a.png, b.png GIBT ES SCHON. ERSETZEN?');
  });

  it('counts the rest beyond max', () => {
    expect(getOverwriteQuestion(['a', 'b', 'c', 'd', 'e'])).toBe('a, b, c UND 2 WEITERE GIBT ES SCHON. ERSETZEN?');
    expect(getOverwriteQuestion(['a', 'b', 'c', 'd'], 3)).toBe('a, b, c UND 1 WEITERE GIBT ES SCHON. ERSETZEN?');
    expect(getOverwriteQuestion(['a', 'b', 'c'])).toBe('a, b, c GIBT ES SCHON. ERSETZEN?');
  });
});
