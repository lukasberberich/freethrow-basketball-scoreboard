/**
 * Soundboard: 6 buttons in the controller, each with a name and an uploaded sound (file name in uploads/sounds/). Stored
 * in config.json (CONFIG.SOUNDBOARD). Shared by the server (normalizes what it stores) and the client.
 */

export const SOUNDBOARD_SIZE = 6;
export const MAX_SOUND_NAME_LENGTH = 20;
/** Audio formats browsers can play; the server stores only files with these extensions. */
export const SOUND_EXTENSIONS = ['mp3', 'wav', 'ogg', 'oga', 'opus', 'm4a', 'aac', 'webm', 'flac'];

/** @returns {{ name: string, sound: string | null }[]} */
export function emptySoundboard() {
  return Array.from({ length: SOUNDBOARD_SIZE }, () => ({ name: '', sound: null }));
}

/**
 * Only the file name (no folders, no cache-busting `?<timestamp>`), or null for none or a hidden file.
 *
 * @param {unknown} value
 * @returns {string | null}
 */
export function soundFileName(value) {
  if (typeof value !== 'string' && !(value instanceof String)) {
    return null;
  }
  const file = String(value).split('?')[0].split(/[\\/]/).pop().trim();
  if (file === '' || file.startsWith('.') || file === 'null' || file === 'undefined') {
    return null;
  }
  return file;
}

/** Whether `filename` has one of SOUND_EXTENSIONS (case ignored). */
export function isSoundFile(filename) {
  const file = soundFileName(filename);
  if (!file || !file.includes('.')) {
    return false;
  }
  return SOUND_EXTENSIONS.includes(file.split('.').pop().toLowerCase());
}

/**
 * Always SOUNDBOARD_SIZE slots `{ name, sound }`: name trimmed and cut to MAX_SOUND_NAME_LENGTH, sound a file name with
 * a sound extension or null. Anything else (missing, wrong type, too many slots) is fixed.
 *
 * @param {unknown} value
 * @returns {{ name: string, sound: string | null }[]}
 */
export function normalizeSoundboard(value) {
  const slots = Array.isArray(value) ? value : [];
  return emptySoundboard().map((empty, i) => {
    const slot = slots[i];
    if (!slot || typeof slot !== 'object') {
      return empty;
    }
    const name = typeof slot.name === 'string' ? slot.name.trim().slice(0, MAX_SOUND_NAME_LENGTH) : '';
    const sound = isSoundFile(slot.sound) ? soundFileName(slot.sound) : null;
    return { name, sound };
  });
}

/**
 * The soundboard after `deleted` (file name) was deleted: slots with that sound have none anymore, their names stay.
 *
 * @param {{ name: string, sound: string | null }[]} soundboard
 * @param {string} deleted
 */
export function soundboardAfterDelete(soundboard, deleted) {
  const file = soundFileName(deleted);
  return normalizeSoundboard(soundboard).map((slot) => (slot.sound === file ? { ...slot, sound: null } : slot));
}

/**
 * Text on a soundboard button: the name, or without one the file name without extension, or '' for an empty slot.
 *
 * @param {{ name: string, sound: string | null }} slot
 */
export function getSoundLabel(slot) {
  if (slot?.name) {
    return slot.name;
  }
  const file = soundFileName(slot?.sound);
  if (!file) {
    return '';
  }
  return file.includes('.') ? file.slice(0, file.lastIndexOf('.')) : file;
}

/**
 * Indexes of the soundboard buttons the controller shows: only those with a sound, in their order. Indexes (not slots),
 * because playing and stopping goes by the button's position in CONFIG.SOUNDBOARD.
 *
 * @param {{ name: string, sound: string | null }[]} soundboard
 * @returns {number[]}
 */
export function visibleSoundboardSlots(soundboard) {
  return normalizeSoundboard(soundboard).flatMap((slot, i) => (slot.sound ? [i] : []));
}
