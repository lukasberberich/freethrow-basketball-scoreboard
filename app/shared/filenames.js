const UMLAUTS = { ä: 'ae', ö: 'oe', ü: 'ue', Ä: 'Ae', Ö: 'Oe', Ü: 'Ue', ß: 'ss' };

/**
 * Name under which an uploaded file is stored, used by the controller (before sending) and the server (decodeUpload),
 * so both agree on it. Only the base name (no path traversal), umlauts transliterated (ä → ae), other accents dropped
 * (é → e), every character except `A-Z a-z 0-9 . _ -` replaced by `_` (runs collapsed, none right before the extension). So the name works in a URL as
 * it is: no `%` encoding, no `#` or `?` (the client's cache-busting suffix starts with `?`). Returns '' for an empty
 * name or a dot file (incl. `.` / `..`): nothing may be written then.
 *
 * @param {string | null | undefined} name
 * @returns {string}
 */
export function safeFileName(name) {
  const base = String(name ?? '')
    .split(/[/\\]/)
    .pop();
  const safe = base
    .replace(/[\u00e4\u00f6\u00fc\u00c4\u00d6\u00dc\u00df]/g, (c) => UMLAUTS[c])
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/_+(?=\.[^.]*$)/, '');
  if (safe === '' || safe.startsWith('.')) {
    return '';
  }
  return safe;
}
