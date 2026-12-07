import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addUploadedFiles,
  createUploadTracker,
  getOverwriteQuestion,
  getOverwrites,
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

describe('getOverwrites', () => {
  it('marks files whose name is already uploaded, ignoring the cache-busting suffix', () => {
    expect(getOverwrites(['a.png', 'b.png', 'c.png'], ['b.png?123', 'x.png'])).toEqual([false, true, false]);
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
