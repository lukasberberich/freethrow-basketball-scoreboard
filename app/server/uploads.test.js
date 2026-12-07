import { describe, expect, it } from 'vitest';
import { ACTIONS } from '../shared/actions.js';
import { decodeUpload, isUploadAction, uploadResult } from './uploads.js';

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
