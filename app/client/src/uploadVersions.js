import { createSignal } from 'solid-js';
import { mergeVersions, uploadSrc } from './uploads';

// Versions of the uploaded files (UPLOAD.VERSIONS), one store per page: the Controller or BaseView feeds it from its
// WebSocket, every image URL reads it, so images reload when (and only when) their file was replaced.
const [versions, setVersions] = createSignal({});

/** Reactive '<folder>/<name>' -> version, for the pure helpers (m.getLogoSrc, m.getMainStyle). */
export const uploadVersions = versions;

/** @param {Record<string, number | null>} update value of an UPLOAD.VERSIONS message */
export function updateUploadVersions(update) {
  setVersions((current) => mergeVersions(current, update));
}

/** Reactive URL of an uploaded file, see uploadSrc. */
export function fileSrc(folder, name) {
  return uploadSrc(folder, name, versions());
}
