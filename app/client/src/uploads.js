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
