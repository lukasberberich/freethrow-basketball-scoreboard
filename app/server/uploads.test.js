import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ACTIONS } from '../shared/actions.js';
import {
  decodeUpload,
  fileVersion,
  isNotModified,
  isUploadAction,
  listUploads,
  readUploadVersions,
  uploadCacheHeaders,
  uploadResult,
} from './uploads.js';

const PNG = 'data:image/png;base64,' + Buffer.from('png-bytes').toString('base64');

describe('isUploadAction', () => {
  it('knows the four upload actions', () => {
    expect(isUploadAction(ACTIONS.UPLOAD.LOGO)).toBe(true);
    expect(isUploadAction(ACTIONS.UPLOAD.SPONSOR.ADD)).toBe(true);
    expect(isUploadAction(ACTIONS.UPLOAD.BACKGROUND)).toBe(true);
    expect(isUploadAction(ACTIONS.UPLOAD.SOUND)).toBe(true);
  });

  it('is false for deletes, results and other actions', () => {
    expect(isUploadAction(ACTIONS.UPLOAD.LOGO_DELETE)).toBe(false);
    expect(isUploadAction(ACTIONS.UPLOAD.RESULT)).toBe(false);
    expect(isUploadAction(ACTIONS.HOME.POINTS)).toBe(false);
    expect(isUploadAction('toString')).toBe(false);
  });
});

describe('decodeUpload', () => {
  it('decodes an image into its folder', () => {
    for (const [action, folder] of [
      [ACTIONS.UPLOAD.LOGO, 'logos'],
      [ACTIONS.UPLOAD.SPONSOR.ADD, 'sponsors'],
      [ACTIONS.UPLOAD.BACKGROUND, 'backgrounds'],
    ]) {
      const upload = decodeUpload({ action, filename: 'mein logo.png', value: PNG });
      expect(upload.folder).toBe(folder);
      expect(upload.filename).toBe('mein_logo.png');
      expect(upload.data.toString()).toBe('png-bytes');
    }
  });

  it('accepts jpg, jpeg and webp images', () => {
    for (const type of ['jpg', 'jpeg', 'webp']) {
      const value = `data:image/${type};base64,AAAA`;
      expect(decodeUpload({ action: ACTIONS.UPLOAD.LOGO, filename: 'a.' + type, value }).data.length).toBe(3);
    }
  });

  it('stores the URL-safe name (shared/filenames.js), the same the controller computes', () => {
    const upload = decodeUpload({ action: ACTIONS.UPLOAD.SPONSOR.ADD, filename: 'Bäckerei Müller #1.png', value: PNG });
    expect(upload.filename).toBe('Baeckerei_Mueller_1.png');
  });

  it('strips paths from the file name (no path traversal)', () => {
    const upload = decodeUpload({ action: ACTIONS.UPLOAD.LOGO, filename: '../../server/main.png', value: PNG });
    expect(upload.filename).toBe('main.png');
  });

  it('refuses invalid file names', () => {
    for (const filename of ['', undefined, '..', '.hidden.png']) {
      expect(() => decodeUpload({ action: ACTIONS.UPLOAD.LOGO, filename, value: PNG })).toThrow('Invalid file name');
    }
  });

  it('refuses image data that is not a supported image', () => {
    for (const value of ['nope', 'data:image/gif;base64,AAAA', 'data:text/plain;base64,AAAA', undefined]) {
      expect(() => decodeUpload({ action: ACTIONS.UPLOAD.SPONSOR.ADD, filename: 'a.png', value })).toThrow(
        'Unsupported data',
      );
    }
  });

  it('refuses images whose name is not png / jpg / jpeg / webp, whatever the data says', () => {
    for (const filename of ['a.html', 'a.svg', 'a.gif', 'a.js', 'a.png.html', 'noextension']) {
      for (const action of [ACTIONS.UPLOAD.LOGO, ACTIONS.UPLOAD.SPONSOR.ADD, ACTIONS.UPLOAD.BACKGROUND]) {
        expect(() => decodeUpload({ action, filename, value: PNG })).toThrow('Unsupported image file');
      }
    }
  });

  it('accepts image extensions in any case', () => {
    expect(decodeUpload({ action: ACTIONS.UPLOAD.LOGO, filename: 'Logo.PNG', value: PNG }).filename).toBe('Logo.PNG');
  });

  it('stores sounds unchanged, whatever MIME type the browser sent', () => {
    for (const value of [
      'data:audio/mpeg;base64,AAAA',
      'data:;base64,AAAA',
      'data:application/octet-stream;base64,AAAA',
    ]) {
      const upload = decodeUpload({ action: ACTIONS.UPLOAD.SOUND, filename: 'tor horn.mp3', value });
      expect(upload).toMatchObject({ folder: 'sounds', filename: 'tor_horn.mp3' });
      expect(upload.data.length).toBe(3);
    }
  });

  it('refuses sounds without an audio extension or without data', () => {
    expect(() =>
      decodeUpload({ action: ACTIONS.UPLOAD.SOUND, filename: 'virus.exe', value: 'data:;base64,AAAA' }),
    ).toThrow('Unsupported sound file');
    expect(() => decodeUpload({ action: ACTIONS.UPLOAD.SOUND, filename: 'a.mp3', value: 'AAAA' })).toThrow(
      'Unsupported data',
    );
  });

  it('refuses other actions', () => {
    expect(() => decodeUpload({ action: ACTIONS.HOME.POINTS, filename: 'a.png', value: PNG })).toThrow(
      'Not an upload action',
    );
  });
});

describe('uploadResult', () => {
  it('answers with the upload action and the file name the client sent', () => {
    const result = uploadResult({ action: ACTIONS.UPLOAD.LOGO, filename: 'a b.png' });
    expect(result.action).toBe(ACTIONS.UPLOAD.RESULT);
    expect(result.value).toEqual({ upload: ACTIONS.UPLOAD.LOGO, filename: 'a b.png', ok: true });
    expect(typeof result.time).toBe('string');
  });

  it('reports a failure', () => {
    const result = uploadResult({ action: ACTIONS.UPLOAD.SOUND }, new Error('disk full'));
    expect(result.value).toEqual({ upload: ACTIONS.UPLOAD.SOUND, filename: '', ok: false });
  });
});

describe('readUploadVersions', () => {
  it('lists every file of the upload folders with its mtime, without hidden files and missing folders', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uploads-'));
    try {
      fs.mkdirSync(path.join(dir, 'logos'));
      fs.mkdirSync(path.join(dir, 'logos', 'subfolder'));
      fs.writeFileSync(path.join(dir, 'logos', 'a.png'), 'a');
      fs.writeFileSync(path.join(dir, 'logos', '.hidden'), 'x');
      const mtime = new Date('2026-12-05T10:00:00.250Z');
      fs.utimesSync(path.join(dir, 'logos', 'a.png'), mtime, mtime);
      expect(readUploadVersions(dir, ['logos', 'sponsors'])).toEqual({ 'logos/a.png': mtime.getTime() });
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('listUploads', () => {
  it('lists the files of a folder without hidden files, and only sound files in sounds/', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uploads-'));
    try {
      fs.mkdirSync(path.join(dir, 'logos'));
      fs.writeFileSync(path.join(dir, 'logos', 'a.png'), 'a');
      fs.writeFileSync(path.join(dir, 'logos', '.DS_Store'), 'x');
      fs.mkdirSync(path.join(dir, 'sounds'));
      fs.writeFileSync(path.join(dir, 'sounds', 'horn.mp3'), 'a');
      fs.writeFileSync(path.join(dir, 'sounds', 'notes.txt'), 'a');
      expect(listUploads(dir, 'logos')).toEqual(['a.png']);
      expect(listUploads(dir, 'sounds')).toEqual(['horn.mp3']);
      expect(listUploads(dir, 'sponsors')).toEqual([]);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('fileVersion', () => {
  it('is the mtime in whole ms', () => {
    expect(fileVersion({ mtimeMs: 1733245200000.6 })).toBe(1733245200001);
  });
});

describe('uploadCacheHeaders', () => {
  const mtime = Date.parse('2026-12-05T10:00:00Z');

  it('caches versioned URLs for good', () => {
    expect(uploadCacheHeaders('?v=123', mtime)).toEqual({
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Last-Modified': 'Sat, 05 Dec 2026 10:00:00 GMT',
    });
  });

  it('makes the browser ask every time without a version', () => {
    expect(uploadCacheHeaders('', mtime)['Cache-Control']).toBe('no-cache');
    expect(uploadCacheHeaders('?123', mtime)['Cache-Control']).toBe('no-cache');
  });
});

describe('isNotModified', () => {
  const mtime = Date.parse('2026-12-05T10:00:00.700Z');

  it('is true if the browser has this second or later (Last-Modified has whole seconds)', () => {
    expect(isNotModified(mtime, 'Sat, 05 Dec 2026 10:00:00 GMT')).toBe(true);
    expect(isNotModified(mtime, 'Sat, 05 Dec 2026 10:05:00 GMT')).toBe(true);
  });

  it('is false for an older copy or without a valid header', () => {
    expect(isNotModified(mtime, 'Sat, 05 Dec 2026 09:59:59 GMT')).toBe(false);
    expect(isNotModified(mtime, undefined)).toBe(false);
    expect(isNotModified(mtime, 'gestern')).toBe(false);
  });
});
