import { createEffect, createSignal, For, on, Show } from 'solid-js';
import * as m from '../main';
import { fileSrc } from '../uploadVersions';
import { dropFiles } from '../dropFiles';
import { UPLOAD_IMAGE_ACCEPT } from '../images';
import { LoadingSpinner } from './LoadingSpinner';
import { SearchField } from './SearchField';
import { DANGER_DIALOG_STYLE, openConfirmDialog } from './ConfirmDialog';

const [open, setOpen] = createSignal(false);
// sponsor of the day chosen in the dialog (file name or null), applied only with "Übernehmen"
const [selected, setSelected] = createSignal(null);
const [search, setSearch] = createSignal('');
// an upload is running
const [loading, setLoading] = createSignal(false);
let sponsors = () => [];
let uploadSponsors = () => {};
let deleteSponsor = () => {};
let applySettings = () => {};

/**
 * Opens the sponsor settings: the uploaded sponsors (uploads/sponsors/) with search, upload (button or drag & drop) and
 * delete, and the sponsor of the day (DISPLAY.SPONSOR_OF_THE_DAY). Uploads and deletes happen right away; the sponsor
 * of the day is set only with "Übernehmen" (`applyFn`).
 *
 * @param {string | null} sponsorOfTheDay
 * @param {Function} sponsorsFn signal getter with the uploaded sponsors
 * @param {Function} uploadFn (input, setLoading) => void
 * @param {Function} deleteFn (filename) => void, deletes the file on the server right away
 * @param {Function} applyFn (sponsorOfTheDay: string | null) => void
 */
export function openSponsorSettingsDialog(sponsorOfTheDay, sponsorsFn, uploadFn, deleteFn, applyFn) {
  setSelected(sponsorOfTheDay ?? null);
  setSearch('');
  sponsors = sponsorsFn;
  uploadSponsors = uploadFn;
  deleteSponsor = deleteFn;
  applySettings = applyFn;
  setOpen(true);
}

function closeSponsorSettingsDialog() {
  setOpen(false);
}

/** Deletes right away (not only on "Übernehmen"); if it was chosen as sponsor of the day, there is none anymore. */
function confirmDeleteSponsor(file) {
  openConfirmDialog(
    `SPONSOR "${file}" WIRKLICH ENTFERNEN?`,
    () => {
      deleteSponsor(file);
      if (selected() === file) {
        setSelected(null);
      }
    },
    DANGER_DIALOG_STYLE,
  );
}

export function SponsorSettingsDialog() {
  let dialog;
  let uploadInput;
  createEffect(on(open, (v) => (v ? dialog.showModal() : dialog.close())));

  // not a memo: `sponsors` is only set when the dialog opens, after this component was created
  const filtered = () => m.filterFileNames(sponsors(), search());

  function setUploading(value) {
    // an active search could hide the new sponsors
    if (value) {
      setSearch('');
    }
    setLoading(value);
  }

  return (
    <>
      <dialog class="sponsor-settings-dialog" ref={dialog} onClose={() => setOpen(false)}>
        <Show when={open()}>
          <div class="labelContainer">
            <label>SPONSOREN-EINSTELLUNGEN</label>
            <div class="hint">
              Hochladen und Entfernen gilt sofort, der Sponsor of the Day (&#x2605;) erst mit „Übernehmen“.
            </div>
          </div>

          <SearchField placeholder="SPONSOREN SUCHEN" value={search()} onChange={setSearch} />

          {/* not the list itself as drop zone: it scrolls (see .drop-target in main.css) */}
          <div class="sponsor-upload" data-drop-label="SPONSOREN HOCHLADEN" {...dropFiles(() => uploadInput, loading)}>
            <div class="sponsors">
              <Show when={sponsors().length === 0 && !loading()}>
                <div class="hint">Noch keine Sponsoren hochgeladen.</div>
              </Show>
              <Show when={sponsors().length > 0 && filtered().length === 0}>
                <div class="hint">KEINE TREFFER</div>
              </Show>
              <For each={filtered()}>
                {(file) => (
                  <div class="sponsor" classList={{ selected: selected() === file }}>
                    <img src={fileSrc('sponsors', file)} loading="lazy" decoding="async" alt="" />
                    <span class="file">{file}</span>
                    <button
                      type="button"
                      class="btn icon star"
                      title={selected() === file ? 'Kein Sponsor of the Day' : 'Als Sponsor of the Day wählen'}
                      onClick={() => setSelected(selected() === file ? null : file)}
                    >
                      {selected() === file ? '★' : '☆'}
                    </button>
                    <button
                      type="button"
                      class="remove"
                      title="Sponsor entfernen"
                      onClick={() => confirmDeleteSponsor(file)}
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
              SPONSOREN HOCHLADEN
            </button>
            <div class="hint drop-hint">oder Bilder hierher ziehen</div>
            <input
              type="file"
              accept={UPLOAD_IMAGE_ACCEPT}
              multiple
              ref={uploadInput}
              onChange={() => uploadSponsors(uploadInput, setUploading)}
            />
          </div>

          <div class="actions">
            <button type="button" class="btn btn-sub" onClick={() => closeSponsorSettingsDialog()}>
              Abbrechen
            </button>
            <button
              type="button"
              class="btn btn-add"
              onClick={() => {
                // a sponsor deleted meanwhile (e.g. by another controller) cannot be the sponsor of the day
                applySettings(sponsors().includes(selected()) ? selected() : null);
                closeSponsorSettingsDialog();
              }}
            >
              Übernehmen
            </button>
          </div>
        </Show>
      </dialog>
      <style>{`.sponsor-settings-dialog {
  width: min(720px, 95vw);
  max-height: 95vh;
  padding: 16px;
}

.sponsor-settings-dialog .labelContainer {
  text-align: center;
  margin-bottom: 16px;
}

.sponsor-settings-dialog .hint {
  font-size: 0.8rem;
  margin-top: 4px;
}

.sponsor-settings-dialog .sponsor-upload {
  /* room for the drop frame around list and button, without moving them */
  margin: 8px -8px 0;
  padding: 8px 8px 4px;
  border-radius: 8px;
}

.sponsor-settings-dialog .sponsors {
  display: flex;
  flex-direction: column;
  gap: 4px;
  height: min(400px, 50vh);
  overflow-y: auto;
}

.sponsor-settings-dialog .sponsor {
  display: grid;
  grid-template-columns: 64px 1fr 40px 24px;
  align-items: center;
  gap: 8px;
  padding: 4px;
  border-radius: 6px;
}

.sponsor-settings-dialog .sponsor.selected {
  background: var(--surface);
}

.sponsor-settings-dialog .sponsor img {
  width: 64px;
  height: 40px;
  object-fit: contain;
}

.sponsor-settings-dialog .file {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sponsor-settings-dialog button.icon {
  width: 40px;
  height: 36px;
  padding: 0;
}

.sponsor-settings-dialog button.star {
  font-size: 1.2rem;
}

.sponsor-settings-dialog .loading {
  width: 64px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.sponsor-settings-dialog button.upload {
  width: 100%;
  margin-top: 8px;
}

.sponsor-settings-dialog .drop-hint {
  text-align: center;
}

.sponsor-settings-dialog input[type='file'] {
  display: none;
}

.sponsor-settings-dialog button.remove {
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

.sponsor-settings-dialog button.remove:hover {
  opacity: 1;
  background: var(--negative-hover);
}

.sponsor-settings-dialog .actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-top: 16px;
}`}</style>
    </>
  );
}
