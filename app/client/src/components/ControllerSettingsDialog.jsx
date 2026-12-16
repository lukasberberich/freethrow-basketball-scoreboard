import { createEffect, createSignal, on, Show } from 'solid-js';
import * as m from '../main';

const [open, setOpen] = createSignal(false);
const [background, setBackground] = createSignal(m.DEFAULT_CONTROLLER_COLORS.background);
const [text, setText] = createSignal(m.DEFAULT_CONTROLLER_COLORS.text);
// CONFIG.CONTROLLER_SWAPPED: away team on the left of the controller (the display follows)
const [swapped, setSwapped] = createSignal(false);
// CONFIG.CONTROLLER_PREVIEW: live picture of /view in the controller's lower area
const [preview, setPreview] = createSignal(true);
let applySettings = () => {};

/**
 * Opens the settings of the controller itself: background and text color, teams swapped, live preview (all in
 * config.json).
 *
 * @param {{ background: string, text: string, swapped: boolean, preview: boolean }} current
 * @param {Function} applyFn ({ background, text, swapped, preview }) => void
 */
export function openControllerSettingsDialog(current, applyFn) {
  setBackground(current.background);
  setText(current.text);
  setSwapped(!!current.swapped);
  setPreview(!!current.preview);
  applySettings = applyFn;
  setOpen(true);
}

function closeControllerSettingsDialog() {
  setOpen(false);
}

export function ControllerSettingsDialog() {
  let dialog;
  createEffect(on(open, (v) => (v ? dialog.showModal() : dialog.close())));

  return (
    <>
      <dialog class="controller-settings-dialog" ref={dialog} onClose={() => setOpen(false)}>
        <Show when={open()}>
          <div class="labelContainer">
            <label>CONTROLLER-EINSTELLUNGEN</label>
            <div class="hint">Darstellung des Controllers; wird dauerhaft gespeichert.</div>
          </div>

          <label class="swap">
            <input type="checkbox" checked={swapped()} onChange={(e) => setSwapped(e.currentTarget.checked)} />
            <span>
              TEAMS IM CONTROLLER TAUSCHEN
              <span class="hint">
                Gastteam links, Heimteam rechts. Die Anzeige folgt (mit „Anzeige spiegeln“ ist sie weiterhin
                seitenverkehrt zum Controller). Der Ballbesitz-Pfeil bleibt unverändert.
              </span>
            </span>
          </label>

          <label class="swap">
            <input type="checkbox" checked={preview()} onChange={(e) => setPreview(e.currentTarget.checked)} />
            <span>
              LIVE-VORSCHAU DER ANZEIGE
              <span class="hint">
                Zeigt im unteren Bereich ein kleines Abbild der Anzeige (/view). Auf langsamen Rechnern abschalten.
              </span>
            </span>
          </label>

          <div class="preview" style={{ background: background(), color: text(), 'border-color': text() }}>
            <span>{swapped() ? 'GAST' : 'HEIM'}</span>
            <span class="preview-score">{swapped() ? '38 : 42' : '42 : 38'}</span>
            <span>{swapped() ? 'HEIM' : 'GAST'}</span>
          </div>

          <div class="row">
            <label for="controller-background-color">HINTERGRUND-FARBE</label>
            <input
              id="controller-background-color"
              type="color"
              value={background()}
              onInput={(e) => setBackground(e.currentTarget.value)}
            />
          </div>
          <div class="row">
            <label for="controller-text-color">TEXT-FARBE</label>
            <div class="text-color">
              <button type="button" class="btn" onClick={() => setText(m.getContrastTextColor(background()))}>
                AUTOMATISCH
              </button>
              <input
                id="controller-text-color"
                type="color"
                value={text()}
                onInput={(e) => setText(e.currentTarget.value)}
              />
            </div>
          </div>
          <button
            type="button"
            class="btn reset"
            onClick={() => {
              setBackground(m.DEFAULT_CONTROLLER_COLORS.background);
              setText(m.DEFAULT_CONTROLLER_COLORS.text);
            }}
          >
            STANDARD WIEDERHERSTELLEN
          </button>

          <div class="actions">
            <button type="button" class="btn btn-sub" onClick={() => closeControllerSettingsDialog()}>
              Abbrechen
            </button>
            <button
              type="button"
              class="btn btn-add"
              onClick={() => {
                applySettings({ background: background(), text: text(), swapped: swapped(), preview: preview() });
                closeControllerSettingsDialog();
              }}
            >
              Übernehmen
            </button>
          </div>
        </Show>
      </dialog>
      <style>{`.controller-settings-dialog {
  width: min(480px, 90vw);
  padding: 16px;
}

.controller-settings-dialog .labelContainer {
  text-align: center;
  margin-bottom: 16px;
}

.controller-settings-dialog .hint {
  font-size: 0.8rem;
  margin-top: 4px;
}

.controller-settings-dialog label.swap {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 0 0 16px 0;
  cursor: pointer;
}

.controller-settings-dialog label.swap input {
  width: 20px;
  height: 20px;
  flex: 0 0 20px;
  margin-top: 1px;
}

.controller-settings-dialog label.swap .hint {
  display: block;
}

.controller-settings-dialog .preview {
  display: flex;
  align-items: center;
  justify-content: space-around;
  aspect-ratio: 16 / 5;
  border: 1px solid;
  border-radius: 4px;
  font-size: 1.5rem;
  font-weight: bold;
}

.controller-settings-dialog .preview-score {
  font-size: 2.5rem;
}

.controller-settings-dialog .row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 16px 0;
}

.controller-settings-dialog .text-color {
  display: flex;
  align-items: center;
  gap: 8px;
}

.controller-settings-dialog input[type='color'] {
  width: 80px;
  height: 40px;
}

.controller-settings-dialog button.reset {
  width: 100%;
}

.controller-settings-dialog .actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-top: 16px;
}`}</style>
    </>
  );
}
