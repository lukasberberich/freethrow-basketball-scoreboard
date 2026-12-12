import { createEffect, createSignal, For, on, Show } from 'solid-js';
import * as m from '../main';
import { UPLOAD_IMAGE_ACCEPT } from '../images';
import { fileSrc, uploadVersions } from '../uploadVersions';
import { dropFiles } from '../dropFiles';
import { LoadingSpinner } from './LoadingSpinner';
import { DANGER_DIALOG_STYLE, openConfirmDialog } from './ConfirmDialog';

const [open, setOpen] = createSignal(false);
// '' = no background image
const [selectedBackground, setSelectedBackground] = createSignal('');
// file name of the default background (new day / RESET GAME), null = none
const [selectedDefault, setSelectedDefault] = createSignal(null);
// CONFIG.DISPLAY_MIRRORED (config.json): display the other way round than the controller (teams swapped, arrows turned)
const [selectedMirrored, setSelectedMirrored] = createSignal(false);
// CONFIG.CONTROLLER_SWAPPED (read only here, set in the team settings): the preview follows the controller like /view
const [controllerSwapped, setControllerSwapped] = createSignal(false);
const previewLeftTeam = () => m.getLeftTeam(controllerSwapped(), selectedMirrored());
const [selectedTextColor, setSelectedTextColor] = createSignal(m.DEFAULT_DISPLAY_TEXT_COLOR);
const [loading, setLoading] = createSignal(false);
let availableBackgrounds = () => [];
let uploadBackground = () => {};
let deleteBackground = () => {};
let applySettings = () => {};

/**
 * Opens the settings dialog for the fan displays (/view and /stream): background image, default background and
 * text color.
 *
 * @param {{ background: string, textColor: string, defaultBackground: string | null }} current
 * @param {Function} availableBackgroundsFn signal getter with the uploaded backgrounds
 * @param {Function} uploadBackgroundFn (input, setLoading, onUploaded) => void
 * @param {Function} deleteBackgroundFn (filename) => void, deletes the file on the server right away
 * @param {Function} applyFn ({ background, textColor, defaultBackground }) => void
 */
export function openDisplaySettingsDialog(
  current,
  availableBackgroundsFn,
  uploadBackgroundFn,
  deleteBackgroundFn,
  applyFn,
) {
  setSelectedBackground(current.background || '');
  setSelectedDefault(current.defaultBackground || null);
  setSelectedMirrored(!!current.mirrored);
  setControllerSwapped(!!current.controllerSwapped);
  setSelectedTextColor(current.textColor || m.DEFAULT_DISPLAY_TEXT_COLOR);
  availableBackgrounds = availableBackgroundsFn;
  uploadBackground = uploadBackgroundFn;
  deleteBackground = deleteBackgroundFn;
  applySettings = applyFn;
  setOpen(true);
}

function confirmDeleteBackground(filename) {
  openConfirmDialog(
    `HINTERGRUND "${filename}" WIRKLICH ENTFERNEN?`,
    () => {
      deleteBackground(filename);
      const next = m.backgroundAfterDelete(
        { background: selectedBackground(), defaultBackground: selectedDefault() },
        filename,
      );
      setSelectedDefault(next.defaultBackground);
      setSelectedBackground(next.background);
    },
    DANGER_DIALOG_STYLE,
  );
}

function closeDisplaySettingsDialog() {
  setOpen(false);
}

export function DisplaySettingsDialog() {
  let dialog, uploadInput;
  createEffect(on(open, (v) => (v ? dialog.showModal() : dialog.close())));

  return (
    <>
      {/* files dropped anywhere on the dialog are uploaded as backgrounds */}
      <dialog
        class="display-settings-dialog"
        ref={dialog}
        onClose={() => setOpen(false)}
        data-drop-label="HINTERGRUND HOCHLADEN"
        {...dropFiles(() => uploadInput, loading)}
      >
        <Show when={open()}>
          <div class="dialog-body">
            <div class="labelContainer">
              <label>ANZEIGE-EINSTELLUNGEN</label>
              <div class="hint">Gilt für Anzeige und Stream, nicht für den Controller.</div>
            </div>

            <button type="button" class="btn open-view" onClick={() => window.open('/view/', 'view', 'popup')}>
              ANZEIGE ÖFFNEN
            </button>

            <label class="mirror">
              <input
                type="checkbox"
                checked={selectedMirrored()}
                onChange={(e) => setSelectedMirrored(e.currentTarget.checked)}
              />
              <span>
                ANZEIGE SPIEGELN
                <span class="hint">
                  Ohne Häkchen zeigt die Anzeige die Teams auf denselben Seiten wie der Controller. Mit Häkchen ist sie
                  seitenverkehrt: Teams getauscht, Ballbesitz-Pfeile gedreht, z. B. wenn der Fernseher hinter dem
                  Controller-Laptop steht.
                </span>
              </span>
            </label>

            {/* team sides like on the display (m.getLeftTeam: follows the controller, swapped when mirrored) */}
            <div class="preview" style={m.getMainStyle(selectedBackground, selectedTextColor, {}, uploadVersions())}>
              <span>{previewLeftTeam() === 'home' ? 'HEIM' : 'GAST'}</span>
              <span class="preview-score">{previewLeftTeam() === 'home' ? '42 : 38' : '38 : 42'}</span>
              <span>{previewLeftTeam() === 'home' ? 'GAST' : 'HEIM'}</span>
            </div>

            <div class="row">
              <label for="display-text-color">TEXT-FARBE</label>
              <input
                id="display-text-color"
                type="color"
                value={selectedTextColor()}
                onInput={(e) => setSelectedTextColor(e.currentTarget.value)}
              />
            </div>

            <div class="section-label">HINTERGRUND</div>
            <div class="hint list-hint">
              Ein Klick wählt den Hintergrund für die Anzeige. Mit dem Häkchen STANDARD beginnt jeder neue Tag (und
              RESET GAME) mit diesem Hintergrund.
            </div>
            <div class="options">
              <div
                class="option"
                classList={{ selected: !selectedBackground() }}
                onClick={() => setSelectedBackground('')}
              >
                <div class="no-image" style={{ background: m.NO_BACKGROUND_COLOR }} />
                <span class="option-name">Kein Hintergrundbild</span>
              </div>
              <For each={availableBackgrounds()}>
                {(item) => (
                  <div
                    class="option"
                    classList={{ selected: item === selectedBackground() }}
                    onClick={() => setSelectedBackground(item)}
                  >
                    <img src={fileSrc('backgrounds', item)} />
                    <span class="option-name">{item}</span>
                    <label class="default-toggle" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selectedDefault() === item}
                        onChange={(e) => setSelectedDefault(e.currentTarget.checked ? item : null)}
                      />
                      STANDARD
                    </label>
                    <button
                      type="button"
                      class="btn btn-sub remove"
                      title="Hintergrund entfernen"
                      onClick={(e) => {
                        e.stopPropagation();
                        confirmDeleteBackground(item);
                      }}
                    >
                      ENTFERNEN
                    </button>
                  </div>
                )}
              </For>
              <Show when={loading()}>
                <div class="loading-container">
                  <LoadingSpinner color="currentColor" size="50" />
                  <span class="align-center">Loading...</span>
                </div>
              </Show>
            </div>
            <button class="btn btn-add upload" disabled={loading()} onClick={() => uploadInput.click()}>
              HINTERGRUND HOCHLADEN
            </button>
            <div class="hint drop-hint">oder Bilder auf diesen Dialog ziehen</div>
            <input
              type="file"
              accept={UPLOAD_IMAGE_ACCEPT}
              multiple
              ref={uploadInput}
              onChange={() => uploadBackground(uploadInput, setLoading, setSelectedBackground)}
            />

            <div class="actions">
              <button type="button" class="btn btn-sub" onClick={() => closeDisplaySettingsDialog()}>
                Abbrechen
              </button>
              <button
                type="button"
                class="btn btn-add"
                onClick={() => {
                  applySettings({
                    background: selectedBackground(),
                    textColor: selectedTextColor(),
                    defaultBackground: selectedDefault(),
                    mirrored: selectedMirrored(),
                  });
                  closeDisplaySettingsDialog();
                }}
              >
                Übernehmen
              </button>
            </div>
          </div>
        </Show>
      </dialog>
      <style>{`.display-settings-dialog {
  width: min(600px, 90vw);
  max-height: 90vh;
  padding: 0;
  /* the dialog is the drop zone: it must not scroll itself (its drop overlay would scroll away), .dialog-body does */
  overflow: hidden;
}

.display-settings-dialog .dialog-body {
  max-height: 90vh;
  overflow-y: auto;
  padding: 16px;
  box-sizing: border-box;
}

.display-settings-dialog .labelContainer {
  text-align: center;
  margin-bottom: 16px;
}

.display-settings-dialog .hint {
  font-size: 0.8rem;
  margin-top: 4px;
}

.display-settings-dialog div.option .no-image {
  width: 50px;
  height: 36px;
  margin-right: 16px;
  border-radius: 4px;
}

.display-settings-dialog .default-toggle {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-left: 8px;
  font-size: 0.8rem;
  cursor: pointer;
  white-space: nowrap;
}

.display-settings-dialog .default-toggle input {
  width: 20px;
  height: 20px;
  cursor: pointer;
}

.display-settings-dialog button.open-view {
  width: 100%;
  margin-bottom: 12px;
}

.display-settings-dialog label.mirror {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-bottom: 16px;
  cursor: pointer;
}

.display-settings-dialog label.mirror input {
  width: 20px;
  height: 20px;
  flex: 0 0 20px;
  margin-top: 1px;
}

.display-settings-dialog label.mirror .hint {
  display: block;
}

.display-settings-dialog .preview {
  display: flex;
  align-items: center;
  justify-content: space-around;
  aspect-ratio: 16 / 5;
  border: 1px solid var(--dialog-border);
  border-radius: 4px;
  font-size: 1.5rem;
  font-weight: bold;
}

.display-settings-dialog .preview-score {
  font-size: 2.5rem;
}

.display-settings-dialog .row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 16px 0;
}

.display-settings-dialog .row input {
  width: 80px;
  height: 40px;
}

.display-settings-dialog .hint.list-hint {
  margin: 0 0 8px 0;
}

.display-settings-dialog .section-label {
  margin-bottom: 4px;
}

.display-settings-dialog .options {
  max-height: 30vh;
  overflow-y: auto;
  border: 1px solid var(--dialog-border);
  border-radius: 6px;
}

.display-settings-dialog div.option {
  cursor: pointer;
  display: flex;
  align-items: center;
  padding: 8px;
  height: 50px;
}

.display-settings-dialog div.option:hover {
  background-color: var(--neutral-hover);
}

.display-settings-dialog div.option.selected {
  background-color: color-mix(in srgb, var(--highlight) 30%, transparent);
  font-weight: bold;
}

.display-settings-dialog div.option .option-name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.display-settings-dialog div.option button.remove {
  margin-left: 8px;
  padding: 4px 12px;
}

.display-settings-dialog div.option img {
  max-width: 50px;
  max-height: 50px;
  margin-right: 16px;
}

.display-settings-dialog .loading-container {
  display: grid;
  grid-template-columns: 50px 1fr;
  grid-template-rows: 50px;
  gap: 16px;
  height: 50px;
  padding: 8px;
}

.display-settings-dialog button.upload {
  width: 100%;
  margin-top: 8px;
}

.display-settings-dialog .drop-hint {
  text-align: center;
}

.display-settings-dialog input[type='file'] {
  display: none;
}

.display-settings-dialog .actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-top: 16px;
}`}</style>
    </>
  );
}
