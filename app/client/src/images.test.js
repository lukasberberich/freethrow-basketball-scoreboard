import { describe, expect, it } from 'vitest';
import { isStoredImageFile } from '../../shared/filenames.js';
import {
  getScaledSize,
  getSvgSize,
  getUploadImageTarget,
  UPLOAD_IMAGE_ACCEPT,
  UPLOAD_IMAGE_EXTENSIONS,
} from './images.js';

describe('getUploadImageTarget', () => {
  it('only produces names the server stores (isStoredImageFile, shared/filenames.js)', () => {
    for (const extension of UPLOAD_IMAGE_EXTENSIONS) {
      expect(isStoredImageFile(getUploadImageTarget('bild.' + extension).filename)).toBe(true);
    }
  });

  it('keeps png, jpg, jpeg and webp with their own type', () => {
    expect(getUploadImageTarget('a.png')).toEqual({ filename: 'a.png', type: 'image/png', vector: false });
    expect(getUploadImageTarget('a.JPG')).toEqual({ filename: 'a.JPG', type: 'image/jpeg', vector: false });
    expect(getUploadImageTarget('a.jpeg')).toEqual({ filename: 'a.jpeg', type: 'image/jpeg', vector: false });
    expect(getUploadImageTarget('a.webp')).toEqual({ filename: 'a.webp', type: 'image/webp', vector: false });
  });

  it('converts gif, bmp, avif and svg to png; svg is rendered as a vector', () => {
    expect(getUploadImageTarget('anim.gif')).toEqual({ filename: 'anim.png', type: 'image/png', vector: false });
    expect(getUploadImageTarget('scan.BMP')).toEqual({ filename: 'scan.png', type: 'image/png', vector: false });
    expect(getUploadImageTarget('foto.avif')).toEqual({ filename: 'foto.png', type: 'image/png', vector: false });
    expect(getUploadImageTarget('Vereinslogo Süd.svg')).toEqual({
      filename: 'Vereinslogo_Sued.png',
      type: 'image/png',
      vector: true,
    });
  });

  it('refuses other formats and unusable names', () => {
    for (const name of ['foto.heic', 'film.mp4', 'ohne-endung', '', '.hidden.png', '日本.png']) {
      expect(getUploadImageTarget(name)).toBeNull();
    }
  });

  it('accepts every supported extension in the file dialog', () => {
    expect(UPLOAD_IMAGE_ACCEPT).toBe('.png, .jpg, .jpeg, .webp, .gif, .bmp, .avif, .svg');
  });
});

describe('getScaledSize', () => {
  it('shrinks pixel images to maxSize, keeping the aspect ratio', () => {
    expect(getScaledSize(4000, 2000, 1000)).toEqual({ width: 1000, height: 500 });
    expect(getScaledSize(300, 900, 256)).toEqual({ width: 85, height: 256 });
  });

  it('never enlarges pixel images', () => {
    expect(getScaledSize(100, 50, 1000)).toEqual({ width: 100, height: 50 });
  });

  it('draws vector images at maxSize', () => {
    expect(getScaledSize(24, 12, 256, true)).toEqual({ width: 256, height: 128 });
    expect(getScaledSize(4000, 2000, 256, true)).toEqual({ width: 256, height: 128 });
  });

  it('keeps at least one pixel per side', () => {
    expect(getScaledSize(10000, 1, 100)).toEqual({ width: 100, height: 1 });
  });
});

describe('getSvgSize', () => {
  it('uses absolute width and height', () => {
    expect(getSvgSize('200', '100', '0 0 10 10')).toEqual({ width: 200, height: 100 });
    expect(getSvgSize('20mm', '10mm', null)).toEqual({ width: 20, height: 10 });
  });

  it('falls back to the viewBox, also for percentages', () => {
    expect(getSvgSize(null, null, '0 0 512 256')).toEqual({ width: 512, height: 256 });
    expect(getSvgSize('100%', '100%', '0,0,40,20')).toEqual({ width: 40, height: 20 });
  });

  it('takes the missing side from the viewBox aspect ratio', () => {
    expect(getSvgSize('100', null, '0 0 40 20')).toEqual({ width: 100, height: 50 });
    expect(getSvgSize(null, '30px', '0 0 40 20')).toEqual({ width: 60, height: 30 });
  });

  it('uses the browser default 300 x 150 without usable attributes', () => {
    expect(getSvgSize(null, null, null)).toEqual({ width: 300, height: 150 });
    expect(getSvgSize('0', 'auto', '0 0 0 0')).toEqual({ width: 300, height: 150 });
    expect(getSvgSize('80', null, null)).toEqual({ width: 80, height: 150 });
  });
});
