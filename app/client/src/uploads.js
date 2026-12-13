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
 * List of uploaded files after an upload: the uploaded files are appended in upload order, files with the same name
 * (overwritten on the server) are not listed twice. The changed image shows through its new version (uploadSrc).
 *
 * @param {string[]} list current file names
 * @param {string[]} filenames uploaded file names
 * @returns {string[]}
 */
export function addUploadedFiles(list, filenames) {
  const names = new Set(filenames);
  return [...list.filter((f) => !names.has(f)), ...names];
}

/**
 * The local list brought in line with the server's (READ.UPLOAD.AVAILABLE_*): files gone from the server are dropped,
 * the local order of the others is kept, new ones are appended in the server's order. Returns `list` itself if nothing
 * changed, so the signal does not re-render.
 *
 * @param {string[]} list local list (its order is the controller's)
 * @param {string[]} available the files on the server
 * @returns {string[]}
 */
export function mergeUploadList(list, available) {
  const onServer = new Set(available);
  const kept = list.filter((f) => onServer.has(f));
  const local = new Set(kept);
  const merged = [...kept, ...available.filter((f) => !local.has(f))];
  const unchanged = merged.length === list.length && merged.every((f, i) => f === list[i]);
  return unchanged ? list : merged;
}

/**
 * URL of an uploaded file, with its version (file mtime from the server, see UPLOAD.VERSIONS) as `?v=`: the URL changes
 * when the file is replaced, so open pages load the new file and the browser may cache every version for good.
 *
 * @param {string} folder 'logos' | 'sponsors' | 'backgrounds' | 'sounds'
 * @param {string} name file name
 * @param {Record<string, number>} [versions] '<folder>/<name>' -> version
 * @returns {string}
 */
export function uploadSrc(folder, name, versions = {}) {
  const version = versions[`${folder}/${name}`];
  return `/${folder}/${encodeURIComponent(name)}` + (version ? `?v=${version}` : '');
}

/**
 * Versions after an UPLOAD.VERSIONS message (all files on load, single files after an upload or delete).
 *
 * @param {Record<string, number>} versions
 * @param {Record<string, number | null>} update null = file deleted
 * @returns {Record<string, number>}
 */
export function mergeVersions(versions, update) {
  const merged = { ...versions };
  for (const [key, version] of Object.entries(update ?? {})) {
    if (version == null) {
      delete merged[key];
    } else {
      merged[key] = version;
    }
  }
  return merged;
}

/**
 * Which of the files to upload would overwrite a file: its name is already in `list` or comes earlier in the same
 * selection (e.g. `logo.svg` and `logo.png` are both stored as `logo.png`).
 *
 * @param {(string | null)[]} filenames names the files are stored under, in upload order (null = unusable, is skipped)
 * @param {string[]} list file names already uploaded
 * @returns {boolean[]} per file
 */
export function getOverwrites(filenames, list) {
  const taken = new Set(list);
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
