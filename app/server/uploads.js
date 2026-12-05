import { ACTIONS } from '../shared/actions.js';
import { isSoundFile } from '../shared/soundboard.js';
import { uploadFileName } from './security.js';

/** Upload actions and the folder in uploadDir their files go to. */
export const UPLOAD_ACTION_FOLDERS = {
  [ACTIONS.UPLOAD.LOGO]: 'logos',
  [ACTIONS.UPLOAD.SPONSOR.ADD]: 'sponsors',
  [ACTIONS.UPLOAD.BACKGROUND]: 'backgrounds',
  [ACTIONS.UPLOAD.SOUND]: 'sounds',
};

export function isUploadAction(action) {
  return Object.hasOwn(UPLOAD_ACTION_FOLDERS, action);
}

/**
 * Checks an upload message and decodes its data URL. Images are already scaled by the controller (m.scaleImage) and
 * must be png / jpg / jpeg / webp; sounds are stored unchanged, their data URL's MIME type is not checked (browsers send
 * '' or application/octet-stream for some audio files), only the file extension (shared/soundboard.js).
 *
 * @param {{ action: string, filename?: string, value?: string }} object
 * @returns {{ folder: string, filename: string, data: Buffer }} filename without path (no path traversal, security.js)
 * @throws {Error} unknown action, invalid file name, unsupported type or data
 */
export function decodeUpload({ action, filename, value }) {
  if (!isUploadAction(action)) {
    throw new Error('Not an upload action: ' + action);
  }
  const name = uploadFileName(filename);
  if (!name) {
    throw new Error('Invalid file name ' + filename);
  }
  const isSound = action === ACTIONS.UPLOAD.SOUND;
  if (isSound && !isSoundFile(name)) {
    throw new Error('Unsupported sound file ' + name);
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
