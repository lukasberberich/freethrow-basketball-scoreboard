import { createEffect, createSignal, For, Index, on, Show } from 'solid-js';
import * as m from '../main';
import { fileSrc } from '../uploadVersions';
import { dropFiles } from '../dropFiles';
import { LoadingSpinner } from './LoadingSpinner';
import { DANGER_DIALOG_STYLE, openConfirmDialog } from './ConfirmDialog';

const [open, setOpen] = createSignal(false);
const [slots, setSlots] = createSignal(m.emptySoundboard());
// an upload is running
const [loading, setLoading] = createSignal(false);
// file name played as preview in the dialog, or null
const [previewing, setPreviewing] = createSignal(null);
let previewAudio = null;
let availableSounds = () => [];
let uploadSound = () => {};
let deleteSound = () => {};
let applySettings = () => {};

/**
 * Opens the soundboard settings: name and sound of the 6 buttons (config.json, CONFIG.SOUNDBOARD). Sounds are uploaded
 * (below the list of uploaded sounds) to uploads/sounds/ and deleted right away; the buttons are saved only with
 * "Übernehmen" (`applyFn`).
 *
 * @param {{ name: string, sound: string | null }[]} current
 * @param {Function} availableSoundsFn signal getter with the uploaded sounds
 * @param {Function} uploadSoundFn (input, setLoading, onUploaded) => void
 * @param {Function} deleteSoundFn (filename) => void, deletes the file on the server right away
 * @param {Function} applyFn (soundboard) => void
 */
export function openSoundboardSettingsDialog(current, availableSoundsFn, uploadSoundFn, deleteSoundFn, applyFn) {
  setSlots(m.normalizeSoundboard(current));
  availableSounds = availableSoundsFn;
  uploadSound = uploadSoundFn;
  deleteSound = deleteSoundFn;
  applySettings = applyFn;
  setOpen(true);
}

function closeSoundboardSettingsDialog() {
  stopPreview();
  setOpen(false);
}

function setSlotValue(index, key, value) {
  setSlots(slots().map((slot, i) => (i === index ? { ...slot, [key]: value } : slot)));
}

function stopPreview() {
  if (previewAudio) {
    previewAudio.pause();
    previewAudio = null;
  }
  setPreviewing(null);
}

/** Plays a sound in the dialog; a second click on the same sound stops it. */
function togglePreview(sound) {
  const file = m.soundFileName(sound);
  const wasPlaying = previewing() === file;
  stopPreview();
  if (!file || wasPlaying) {
    return;
  }
  previewAudio = new Audio(fileSrc('sounds', file));
  previewAudio.onended = () => stopPreview();
  setPreviewing(file);
  previewAudio.play().catch(() => stopPreview());
}

/** Deletes right away (not only on "Übernehmen"); buttons with this sound in the dialog get none. */
function confirmDeleteSound(sound) {
  const file = m.soundFileName(sound);
  openConfirmDialog(
    `SOUND "${file}" WIRKLICH ENTFERNEN?`,
    () => {
      if (previewing() === file) {
        stopPreview();
      }
      deleteSound(file);
      setSlots(m.soundboardAfterDelete(slots(), file));
    },
    DANGER_DIALOG_STYLE,
  );
}

export function SoundboardSettingsDialog() {
  let dialog;
  let uploadInput;
  createEffect(on(open, (v) => (v ? dialog.showModal() : dialog.close())));

  /** Uploaded sounds, plus the slot's own sound if its file is missing (so the select still shows it). */
  const soundOptions = (slot) => {
    const files = availableSounds().map((f) => m.soundFileName(f));
    return slot.sound && !files.includes(slot.sound) ? [...files, slot.sound] : files;
  };

  return (
    <>
      <dialog
        class="soundboard-settings-dialog"
        ref={dialog}
        onClose={() => {
          stopPreview();
          setOpen(false);
        }}
      >
        <Show when={open()}>
          <div class="labelContainer">
            <label>SOUNDBOARD-EINSTELLUNGEN</label>
            <div class="hint">Name und Sound der 6 Knöpfe; wird dauerhaft gespeichert.</div>
          </div>

          <div class="slots">
            <span class="head">KNOPF</span>
            <span class="head">NAME</span>
            <span class="head">SOUND</span>
            <span />
            <Index each={slots()}>
              {(slot, i) => (
                <>
                  <span class="number">{i + 1}</span>
                  <input
                    type="text"
                    class="name"
                    maxLength={m.MAX_SOUND_NAME_LENGTH}
                    placeholder={m.getSoundLabel({ name: '', sound: slot().sound })}
                    value={slot().name}
                    onInput={(e) => setSlotValue(i, 'name', e.currentTarget.value)}
                  />
                  <select
                    value={slot().sound ?? ''}
                    onChange={(e) => setSlotValue(i, 'sound', e.currentTarget.value || null)}
                  >
                    <option value="">KEIN SOUND</option>
                    <For each={soundOptions(slot())}>
                      {(file) => (
                        <option value={file} selected={file === slot().sound}>
                          {file}
                        </option>
                      )}
                    </For>
                  </select>
                  <button
                    type="button"
                    class="btn icon"
                    title="Probehören"
                    disabled={!slot().sound}
                    onClick={() => togglePreview(slot().sound)}
                  >
                    {slot().sound && previewing() === slot().sound ? '⏹' : '⏵'}
                  </button>
                </>
              )}
            </Index>
          </div>

          {/* not the list itself as drop zone: it scrolls (see .drop-target in main.css) */}
          <div class="sound-upload" data-drop-label="SOUND HOCHLADEN" {...dropFiles(() => uploadInput, loading)}>
            <label class="section">HOCHGELADENE SOUNDS</label>
            <div class="sounds">
              <Show when={availableSounds().length === 0}>
                <div class="hint">Noch keine Sounds hochgeladen.</div>
              </Show>
              <For each={availableSounds()}>
                {(sound) => (
                  <div class="sound">
                    <button type="button" class="btn icon" title="Probehören" onClick={() => togglePreview(sound)}>
                      {previewing() === m.soundFileName(sound) ? '⏹' : '⏵'}
                    </button>
                    <span class="file">{m.soundFileName(sound)}</span>
                    <button
                      type="button"
                      class="remove"
                      title="Sound entfernen"
                      onClick={() => confirmDeleteSound(sound)}
                    >
                      ×
                    </button>
                  </div>
                )}
              </For>
              <Show when={loading()}>
                <div class="loading">
                  <LoadingSpinner color="currentColor" size="24" />
                </div>
              </Show>
            </div>
            <button type="button" class="btn upload" disabled={loading()} onClick={() => uploadInput.click()}>
              SOUND HOCHLADEN
            </button>
            <div class="hint drop-hint">oder Sound hierher ziehen</div>
            <input
              type="file"
              accept={m.SOUND_EXTENSIONS.map((e) => '.' + e).join(', ') + ', audio/*'}
              ref={uploadInput}
              onChange={() => uploadSound(uploadInput, setLoading)}
            />
          </div>

          <div class="actions">
            <button type="button" class="btn btn-sub" onClick={() => closeSoundboardSettingsDialog()}>
              Abbrechen
            </button>
            <button
              type="button"
              class="btn btn-add"
              onClick={() => {
                applySettings(m.normalizeSoundboard(slots()));
                closeSoundboardSettingsDialog();
              }}
            >
              Übernehmen
            </button>
          </div>
        </Show>
      </dialog>
      <style>{`.soundboard-settings-dialog {
  width: min(720px, 95vw);
  max-height: 95vh;
  padding: 16px;
}

.soundboard-settings-dialog .labelContainer {
  text-align: center;
  margin-bottom: 16px;
}

.soundboard-settings-dialog .hint {
  font-size: 0.8rem;
  margin-top: 4px;
}

.soundboard-settings-dialog .head,
.soundboard-settings-dialog label.section {
  font-size: 0.8rem;
  font-weight: 600;
  letter-spacing: 0.08em;
}

.soundboard-settings-dialog .slots {
  display: grid;
  grid-template-columns: auto 1fr 1fr 40px;
  align-items: center;
  gap: 6px 8px;
}

.soundboard-settings-dialog .number {
  font-weight: bold;
  text-align: center;
}

.soundboard-settings-dialog input.name,
.soundboard-settings-dialog select {
  font-size: 1rem;
  padding: 6px 8px;
  min-width: 0;
}

.soundboard-settings-dialog button.icon {
  width: 40px;
  height: 36px;
  padding: 0;
}

.soundboard-settings-dialog .loading {
  width: 40px;
  height: 36px;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}

.soundboard-settings-dialog button.upload {
  width: 100%;
  margin-top: 8px;
}

.soundboard-settings-dialog .sound-upload {
  /* room for the drop frame around list and button, without moving them */
  margin: 12px -8px 0;
  padding: 8px 8px 4px;
  border-radius: 8px;
}

/* the 20px gap above the heading, now 12px margin + 8px padding */
.soundboard-settings-dialog .sound-upload label.section {
  margin-top: 0;
}

.soundboard-settings-dialog .drop-hint {
  text-align: center;
}

.soundboard-settings-dialog input[type='file'] {
  display: none;
}

.soundboard-settings-dialog label.section {
  display: block;
  margin-top: 20px;
}

.soundboard-settings-dialog .sounds {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 200px;
  overflow-y: auto;
  margin-top: 6px;
}

.soundboard-settings-dialog .sound {
  display: grid;
  grid-template-columns: 40px 1fr 24px;
  align-items: center;
  gap: 8px;
}

.soundboard-settings-dialog .file {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.soundboard-settings-dialog button.remove {
  width: 20px;
  height: 20px;
  padding: 0;
  border: none;
  border-radius: 50%;
  font-size: 14px;
  line-height: 20px;
  color: var(--on-color);
  background: var(--negative);
  opacity: 0.7;
  cursor: pointer;
}

.soundboard-settings-dialog button.remove:hover {
  opacity: 1;
  background: var(--negative-hover);
}

.soundboard-settings-dialog .actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-top: 16px;
}`}</style>
    </>
  );
}
