import { displayFileName } from './main.js';

/** How long (ms) the controller waits for the server's UPLOAD.RESULT before it counts an upload as failed. */
export const UPLOAD_TIMEOUT = 30_000;

/**
 * Matches the server's UPLOAD.RESULT answers (server/uploads.js) to the uploads waiting for them, by upload action and
 * file name. Register with `wait()` before sending the upload, pass every UPLOAD.RESULT value to `handleResult()`.
 *
 * @param {number} [timeout] ms until a missing answer counts as failed (connection lost, server restarted)
 */
export function createUploadTracker(timeout = UPLOAD_TIMEOUT) {
  const pending = new Map();
  const keyOf = (action, filename) => action + '\n' + filename;

  function finish(key, ok) {
    const done = pending.get(key);
    if (done) {
      pending.delete(key);
      done(ok);
    }
  }

  return {
    /**
     * @param {string} action upload action, e.g. ACTIONS.UPLOAD.LOGO
     * @param {string} filename the name sent with the upload
     * @returns {Promise<boolean>} true once the server stored the file; false if it failed or did not answer in time
     */
    wait(action, filename) {
      const key = keyOf(action, filename);
      // the same file again: the older upload is not answered separately anymore
      finish(key, false);
      return new Promise((resolve) => {
        const timer = setTimeout(() => finish(key, false), timeout);
        pending.set(key, (ok) => {
          clearTimeout(timer);
          resolve(ok);
        });
      });
    },

    /** @param {{ upload: string, filename: string, ok: boolean }} value an UPLOAD.RESULT value */
    handleResult(value) {
      if (value) {
        finish(keyOf(value.upload, value.filename), value.ok === true);
      }
    },
  };
}

/** Largest sound file (bytes) the controller uploads; sent as base64 over the WebSocket. */
export const MAX_SOUND_FILE_SIZE = 20 * 1024 * 1024;

/**
 * Reads a file unchanged as a data URL (sounds are not converted, unlike images, see scaleImage in images.js).
 *
 * @param {File} file
 * @returns {Promise<string>}
 */
export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/**
 * List of uploaded files after an upload: entries with the same name as an uploaded file are replaced, the uploaded
 * files are appended in upload order, all with a fresh cache-busting suffix (a file with the same name was overwritten).
 *
 * @param {string[]} list current file names (may carry a `?<timestamp>` suffix)
 * @param {string[]} filenames uploaded file names (without suffix)
 * @param {number} [timestamp] cache-busting suffix
 * @returns {string[]}
 */
export function addUploadedFiles(list, filenames, timestamp = new Date().valueOf()) {
  const names = new Set(filenames.map(displayFileName));
  return [...list.filter((f) => !names.has(displayFileName(f))), ...[...names].map((f) => f + '?' + timestamp)];
}

/**
 * Which of the files to upload would overwrite a file: its name is already in `list` or comes earlier in the same
 * selection (e.g. `logo.svg` and `logo.png` are both stored as `logo.png`).
 *
 * @param {(string | null)[]} filenames names the files are stored under, in upload order (null = unusable, is skipped)
 * @param {string[]} list file names already uploaded (may carry a `?<timestamp>` suffix)
 * @returns {boolean[]} per file
 */
export function getOverwrites(filenames, list) {
  const taken = new Set(list.map(displayFileName));
  return filenames.map((filename) => {
    if (!filename) {
      return false;
    }
    const overwrites = taken.has(filename);
    taken.add(filename);
    return overwrites;
  });
}

/**
 * Question before overwriting files, at most `max` names (the rest counted).
 *
 * @param {string[]} names
 */
export function getOverwriteQuestion(names, max = 3) {
  const unique = [...new Set(names)];
  const shown = unique.slice(0, max).join(', ');
  const more = unique.length - max;
  return `${more > 0 ? `${shown} UND ${more} WEITERE` : shown} GIBT ES SCHON. ERSETZEN?`;
}
