import fs from 'node:fs';
import path from 'node:path';
import { ACTIONS, READ_ACTIONS } from '../shared/actions.js';
import { isSoundFile } from '../shared/soundboard.js';
import { isStoredImageFile, safeFileName } from '../shared/filenames.js';

/** Upload actions and the folder in uploadDir their files go to. */
export const UPLOAD_ACTION_FOLDERS = {
  [ACTIONS.UPLOAD.LOGO]: 'logos',
  [ACTIONS.UPLOAD.SPONSOR.ADD]: 'sponsors',
  [ACTIONS.UPLOAD.BACKGROUND]: 'backgrounds',
  [ACTIONS.UPLOAD.SOUND]: 'sounds',
};

/** Delete actions and the folder in uploadDir they delete from. */
export const UPLOAD_DELETE_FOLDERS = {
  [ACTIONS.UPLOAD.LOGO_DELETE]: 'logos',
  [ACTIONS.UPLOAD.SPONSOR.DELETE]: 'sponsors',
  [ACTIONS.UPLOAD.BACKGROUND_DELETE]: 'backgrounds',
  [ACTIONS.UPLOAD.SOUND_DELETE]: 'sounds',
};

/** READ.UPLOAD.AVAILABLE_* and the folder in uploadDir they list. */
export const UPLOAD_LIST_FOLDERS = {
  [READ_ACTIONS.UPLOAD.AVAILABLE_LOGOS]: 'logos',
  [READ_ACTIONS.UPLOAD.AVAILABLE_SPONSORS]: 'sponsors',
  [READ_ACTIONS.UPLOAD.AVAILABLE_BACKGROUNDS]: 'backgrounds',
  [READ_ACTIONS.UPLOAD.AVAILABLE_SOUNDS]: 'sounds',
};

/**
 * The uploaded files of a folder in uploadDir, without hidden files; in sounds/ only sound files.
 *
 * @param {string} uploadDir
 * @param {string} folder
 * @returns {string[]}
 */
export function listUploads(uploadDir, folder) {
  const folderPath = path.join(uploadDir, folder);
  if (!fs.existsSync(folderPath)) {
    return [];
  }
  const files = fs.readdirSync(folderPath).filter((file) => !file.startsWith('.'));
  return folder === 'sounds' ? files.filter(isSoundFile) : files;
}

export function isUploadAction(action) {
  return Object.hasOwn(UPLOAD_ACTION_FOLDERS, action);
}

/**
 * Checks an upload message and decodes its data URL. Images are already scaled by the controller (m.scaleImage); their
 * file name and data URL must both be png / jpg / jpeg / webp (shared/filenames.js), so no other file type (e.g. .html,
 * .svg with a script) can be stored and served from the scoreboard's origin. Sounds are stored unchanged, their data
 * URL's MIME type is not checked (browsers send '' or application/octet-stream for some audio files), only the file
 * extension (shared/soundboard.js).
 *
 * @param {{ action: string, filename?: string, value?: string }} object
 * @returns {{ folder: string, filename: string, data: Buffer }} filename: safeFileName (no path, URL-safe)
 * @throws {Error} unknown action, invalid file name, unsupported type or data
 */
export function decodeUpload({ action, filename, value }) {
  if (!isUploadAction(action)) {
    throw new Error('Not an upload action: ' + action);
  }
  const name = safeFileName(filename);
  if (!name) {
    throw new Error('Invalid file name ' + filename);
  }
  const isSound = action === ACTIONS.UPLOAD.SOUND;
  if (isSound && !isSoundFile(name)) {
    throw new Error('Unsupported sound file ' + name);
  }
  if (!isSound && !isStoredImageFile(name)) {
    throw new Error('Unsupported image file ' + name);
  }
  const pattern = isSound ? /^data:[^,;]*;base64,(.*)$/s : /^data:image\/(?:png|jpg|jpeg|webp);base64,(.*)$/s;
  const matches = pattern.exec(String(value ?? ''));
  if (!matches) {
    throw new Error('Unsupported data for ' + name);
  }
  return { folder: UPLOAD_ACTION_FOLDERS[action], filename: name, data: Buffer.from(matches[1], 'base64') };
}

/**
 * The server's answer to the uploading client only, once the file is stored (or the upload failed). `filename` is the
 * name the client sent, so it can match the answer to its upload.
 *
 * @param {{ action: string, filename?: string }} upload the upload message
 * @param {unknown} [error] why it failed; none = stored
 */
export function uploadResult(upload, error) {
  return {
    action: ACTIONS.UPLOAD.RESULT,
    value: { upload: upload.action, filename: String(upload.filename ?? ''), ok: !error },
    time: new Date().toISOString(),
  };
}

/** Version of a file: its mtime in ms (changes whenever the file is written). */
export function fileVersion(stats) {
  return Math.round(stats.mtimeMs);
}

/**
 * Versions of all uploaded files, for READ.UPLOAD.VERSIONS: '<folder>/<file>' -> fileVersion. Hidden files and missing
 * folders are skipped.
 *
 * @param {string} uploadDir
 * @param {string[]} folders
 * @returns {Record<string, number>}
 */
export function readUploadVersions(uploadDir, folders) {
  const versions = {};
  for (const folder of folders) {
    const folderPath = path.join(uploadDir, folder);
    if (!fs.existsSync(folderPath)) {
      continue;
    }
    for (const file of fs.readdirSync(folderPath)) {
      if (file.startsWith('.')) {
        continue;
      }
      const stats = fs.statSync(path.join(folderPath, file));
      if (stats.isFile()) {
        versions[`${folder}/${file}`] = fileVersion(stats);
      }
    }
  }
  return versions;
}

/**
 * HTTP headers for a file in an upload folder. With `?v=` (the client's versioned URL) the content of that URL never
 * changes, so the browser may keep it for good; without, it must ask every time (answered with 304 if unchanged, see
 * isNotModified).
 *
 * @param {string} search query of the request URL, e.g. '?v=1733245200000'
 * @param {number} mtimeMs
 */
export function uploadCacheHeaders(search, mtimeMs) {
  return {
    'Cache-Control': new URLSearchParams(search).has('v') ? 'public, max-age=31536000, immutable' : 'no-cache',
    'Last-Modified': new Date(mtimeMs).toUTCString(),
  };
}

/**
 * Whether the browser's copy (If-Modified-Since) is still current. Last-Modified has whole seconds only.
 *
 * @param {number} mtimeMs
 * @param {string | undefined} ifModifiedSince request header
 */
export function isNotModified(mtimeMs, ifModifiedSince) {
  const since = Date.parse(ifModifiedSince ?? '');
  return !Number.isNaN(since) && Math.floor(mtimeMs / 1000) * 1000 <= since;
}
