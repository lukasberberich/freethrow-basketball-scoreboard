import { describe, expect, it } from 'vitest';
import { isStoredImageFile, safeFileName } from './filenames.js';

describe('safeFileName', () => {
  it('keeps plain names', () => {
    expect(safeFileName('logo.png')).toBe('logo.png');
    expect(safeFileName('Halle-2024_v2.JPG')).toBe('Halle-2024_v2.JPG');
  });

  it('transliterates umlauts and drops other accents', () => {
    expect(safeFileName('Größe.png')).toBe('Groesse.png');
    expect(safeFileName('ÄÖÜ äöü ß.webp')).toBe('AeOeUe_aeoeue_ss.webp');
    expect(safeFileName('Café Señor.jpg')).toBe('Cafe_Senor.jpg');
  });

  it('replaces everything that is not URL-safe by single underscores, none before the extension', () => {
    expect(safeFileName('mein logo.png')).toBe('mein_logo.png');
    expect(safeFileName('logo #1?.png')).toBe('logo_1.png');
    expect(safeFileName('Sponsor (neu) & Co%20.png')).toBe('Sponsor_neu_Co_20.png');
    expect(safeFileName('a   b.png')).toBe('a_b.png');
  });

  it('strips every path, also Windows paths (no path traversal)', () => {
    expect(safeFileName('../../app/server/main.js')).toBe('main.js');
    expect(safeFileName('C:\\Bilder\\Ölmühle.webp')).toBe('Oelmuehle.webp');
    expect(safeFileName('sponsors/../../config.json')).toBe('config.json');
  });

  it('refuses empty names, dot files and names without usable characters', () => {
    for (const name of ['', undefined, null, '.', '..', '.hidden.png', 'logos/..', '日本.png']) {
      expect(safeFileName(name)).toBe('');
    }
  });
});

describe('isStoredImageFile', () => {
  it('accepts png, jpg, jpeg and webp in any case', () => {
    for (const name of ['a.png', 'a.jpg', 'a.jpeg', 'a.webp', 'A.PNG', 'b.JpEg']) {
      expect(isStoredImageFile(name)).toBe(true);
    }
  });

  it('refuses other types and names without an extension', () => {
    for (const name of ['a.html', 'a.svg', 'a.gif', 'a.png.html', 'png', '', null, undefined]) {
      expect(isStoredImageFile(name)).toBe(false);
    }
  });
});
