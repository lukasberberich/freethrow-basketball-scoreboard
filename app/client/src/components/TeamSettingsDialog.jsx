import { createEffect, createMemo, createSignal, For, on, Show } from 'solid-js';
import * as m from '../main';
import { UPLOAD_IMAGE_ACCEPT } from '../images';
import { fileSrc } from '../uploadVersions';
import { dropFiles } from '../dropFiles';
import { LoadingSpinner } from './LoadingSpinner';
import { SearchField } from './SearchField';
import { DANGER_DIALOG_STYLE, openConfirmDialog } from './ConfirmDialog';

const TEAMS = [
  { key: 'home', title: 'HEIM', hint: 'Wird als neuer Standard gespeichert.' },
  { key: 'away', title: 'GAST', hint: 'Gilt nur für das heutige Spiel.' },
];

const [open, setOpen] = createSignal(false);
const [teams, setTeams] = createSignal({ home: {}, away: {} });
const [loading, setLoading] = createSignal({ home: false, away: false });
let availableLogos = () => [];
let uploadLogo = () => {};
let deleteLogo = () => {};
let applySettings = () => {};

/**
 * Opens the team settings (name, logo, color) of both teams. The home team is saved as the new default (config.json),
 * the away team only for the current game (daily DB); the caller does that in `applyFn`.
 *
 * @param {{ home: { name, logo, color }, away: { name, logo, color } }} current
 * @param {Function} availableLogosFn signal getter with the available logos
 * @param {Function} uploadLogoFn (input, setLoading, onUploaded) => void
 * @param {Function} deleteLogoFn (filename) => void, deletes the file on the server right away
 * @param {Function} applyFn ({ home, away }) => void
 */
export function openTeamSettingsDialog(current, availableLogosFn, uploadLogoFn, deleteLogoFn, applyFn) {
  setTeams({ home: { ...current.home }, away: { ...current.away } });
  availableLogos = availableLogosFn;
  uploadLogo = uploadLogoFn;
  deleteLogo = deleteLogoFn;
  applySettings = applyFn;
  setOpen(true);
}

function closeTeamSettingsDialog() {
  setOpen(false);
}

/** Deletes right away (not only on "Übernehmen"); a team that has the logo selected in the dialog gets none. */
function confirmDeleteLogo(logo) {
  openConfirmDialog(
    `LOGO "${logo}" WIRKLICH ENTFERNEN?`,
    () => {
      deleteLogo(logo);
      for (const team of TEAMS) {
        setTeamValue(team.key, 'logo', m.logoAfterDelete(teams()[team.key].logo, logo));
      }
    },
    DANGER_DIALOG_STYLE,
  );
}

function setTeamValue(team, key, value) {
  setTeams({ ...teams(), [team]: { ...teams()[team], [key]: value } });
}

/** logo null = the "KEIN LOGO" tile. */
function isSelectedLogo(team, logo) {
  return m.normalizeLogo(teams()[team].logo) === m.normalizeLogo(logo);
}

export function TeamSettingsDialog() {
  let dialog;
  const uploadInputs = {};
  /** setSearch of both columns: an upload clears both searches, so the new logo is visible in both */
  const searchSetters = {};
  createEffect(on(open, (v) => (v ? dialog.showModal() : dialog.close())));

  return (
    <>
      <dialog class="team-settings-dialog" ref={dialog} onClose={() => setOpen(false)}>
        <Show when={open()}>
          <div class="labelContainer">
            <label>TEAM-EINSTELLUNGEN</label>
          </div>

          <div class="teams">
            <For each={TEAMS}>
              {(team) => {
                // logo search per column, empty on every open (the body is re-created under <Show when={open()}>);
                // the "KEIN LOGO" tile and the team's selected logo are always shown
                const [search, setSearch] = createSignal('');
                searchSetters[team.key] = setSearch;
                const matches = createMemo(() => m.filterFileNames(availableLogos(), search()));
                const logos = createMemo(() =>
                  m.filterFileNames(availableLogos(), search(), m.normalizeLogo(teams()[team.key].logo)),
                );
                return (
                  <section
                    class="team"
                    data-drop-label={`LOGO FÜR ${team.title}`}
                    {...dropFiles(
                      () => uploadInputs[team.key],
                      () => loading().home || loading().away,
                    )}
                  >
                    <div class="team-title">{team.title}</div>
                    <div class="hint">{team.hint}</div>

                    <label for={`team-name-${team.key}`}>NAME</label>
                    <input
                      id={`team-name-${team.key}`}
                      type="text"
                      class="name"
                      maxLength={40}
                      value={teams()[team.key].name}
                      onInput={(e) => setTeamValue(team.key, 'name', e.currentTarget.value)}
                    />

                    <div class="color-row">
                      <label for={`team-color-${team.key}`}>FARBE</label>
                      <input
                        id={`team-color-${team.key}`}
                        type="color"
                        value={teams()[team.key].color}
                        onInput={(e) => setTeamValue(team.key, 'color', e.currentTarget.value)}
                      />
                    </div>

                    <label>LOGO</label>
                    <SearchField placeholder="LOGOS SUCHEN" value={search()} onChange={setSearch} />
                    <div class="logos">
                      <button
                        type="button"
                        class="logo"
                        classList={{ selected: isSelectedLogo(team.key, null) }}
                        title="KEIN LOGO (Basketball wird angezeigt)"
                        onClick={() => setTeamValue(team.key, 'logo', null)}
                      >
                        <img src={m.BASKETBALL_LOGO_URL} alt="KEIN LOGO" />
                      </button>
                      <For each={logos()}>
                        {(logo) => (
                          <div class="logo-tile">
                            <button
                              type="button"
                              class="logo"
                              classList={{ selected: isSelectedLogo(team.key, logo) }}
                              title={logo}
                              onClick={() => setTeamValue(team.key, 'logo', logo)}
                            >
                              <img src={fileSrc('logos', logo)} alt={logo} />
                            </button>
                            <button
                              type="button"
                              class="remove"
                              title="Logo entfernen"
                              onClick={() => confirmDeleteLogo(logo)}
                            >
                              ×
                            </button>
                          </div>
                        )}
                      </For>
                      <Show when={loading()[team.key]}>
                        <div class="logo loading">
                          <LoadingSpinner color="currentColor" size="32" />
                        </div>
                      </Show>
                    </div>
                    <Show when={availableLogos().length > 0 && matches().length === 0}>
                      <div class="hint">KEINE TREFFER</div>
                    </Show>
                    <button
                      type="button"
                      class="btn upload"
                      // both teams share the logo list: one upload at a time
                      disabled={loading().home || loading().away}
                      onClick={() => uploadInputs[team.key].click()}
                    >
                      LOGO HOCHLADEN
                    </button>
                    <div class="hint drop-hint">oder Bilder in diese Spalte ziehen</div>
                    <input
                      type="file"
                      accept={UPLOAD_IMAGE_ACCEPT}
                      multiple
                      ref={(el) => (uploadInputs[team.key] = el)}
                      onChange={() =>
                        uploadLogo(
                          uploadInputs[team.key],
                          (v) => {
                            if (v) {
                              Object.values(searchSetters).forEach((set) => set(''));
                            }
                            setLoading({ ...loading(), [team.key]: v });
                          },
                          (logo) => setTeamValue(team.key, 'logo', logo),
                        )
                      }
                    />
                  </section>
                );
              }}
            </For>
          </div>

          <div class="actions">
            <button type="button" class="btn btn-sub" onClick={() => closeTeamSettingsDialog()}>
              Abbrechen
            </button>
            <button
              type="button"
              class="btn btn-add"
              onClick={() => {
                applySettings(teams());
                closeTeamSettingsDialog();
              }}
            >
              Übernehmen
            </button>
          </div>
        </Show>
      </dialog>
      <style>{`.team-settings-dialog {
  width: min(900px, 95vw);
  max-height: 95vh;
  padding: 16px;
}

.team-settings-dialog .labelContainer {
  text-align: center;
  margin-bottom: 16px;
}

.team-settings-dialog .teams {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
  gap: 16px;
}

.team-settings-dialog .team {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px;
  background: var(--surface);
  border-radius: 8px;
}

.team-settings-dialog .team-title {
  font-size: 1.3rem;
  font-weight: bold;
}

.team-settings-dialog .hint {
  font-size: 0.8rem;
  margin-bottom: 6px;
}

.team-settings-dialog label {
  font-size: 0.8rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  margin-top: 6px;
}

.team-settings-dialog input.name {
  font-size: 1.2rem;
  padding: 6px 8px;
}

.team-settings-dialog .color-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.team-settings-dialog input[type='color'] {
  width: 80px;
  height: 36px;
}

.team-settings-dialog .logos {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(64px, 1fr));
  gap: 6px;
  max-height: 220px;
  overflow-y: auto;
  padding: 2px;
}

.team-settings-dialog .logo-tile {
  position: relative;
  display: grid;
}

.team-settings-dialog button.remove {
  position: absolute;
  top: 2px;
  right: 2px;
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

.team-settings-dialog button.remove:hover {
  opacity: 1;
  background: var(--negative-hover);
}

.team-settings-dialog button.logo {
  aspect-ratio: 1 / 1;
  /* keep the tile square: otherwise the image makes it taller (min-height: auto), and the list scrolls by 1px */
  min-height: 0;
  overflow: hidden;
  padding: 4px;
  border: 2px solid transparent;
  border-radius: 6px;
  background: var(--neutral);
}

.team-settings-dialog button.logo:hover {
  background: var(--neutral-hover);
}

.team-settings-dialog button.logo.selected {
  border-color: var(--highlight);
  background: color-mix(in srgb, var(--highlight) 25%, transparent);
}

.team-settings-dialog button.logo img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.team-settings-dialog .logo.loading {
  /* square like the logo tiles (no jump when the logo replaces it); clip the spinner, whose box grows while rotating */
  aspect-ratio: 1 / 1;
  min-height: 0;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* at the bottom of the column, so both upload buttons line up even when one logo list is shorter (search) */
.team-settings-dialog button.upload {
  margin-top: auto;
}

.team-settings-dialog .drop-hint {
  margin: 0;
  text-align: center;
}

.team-settings-dialog input[type='file'] {
  display: none;
}

.team-settings-dialog .actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-top: 16px;
}`}</style>
    </>
  );
}
