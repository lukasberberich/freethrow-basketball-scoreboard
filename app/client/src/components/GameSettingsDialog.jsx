import { createEffect, createSignal, For, on } from 'solid-js';
import { createStore } from 'solid-js/store';
import * as m from '../main';
import * as g from '../gametime';
import { openAlertDialog } from './AlertDialog';

const [open, setOpen] = createSignal(false);
const props = {
  setSettings: () => {},
  initialValue: g.DEFAULT_SETTINGS,
};

/**
 *
 * @param {(settings: import('../gametime').GameSettings) => void} setSettings
 * @param {import('../gametime').GameSettings} initialValue
 */
export function openGameSettingsDialog(setSettings, initialValue) {
  props.setSettings = setSettings;
  props.initialValue = initialValue;
  setOpen(true);
}

function closeGameSettingsDialog() {
  setOpen(false);
}

// --- conversion between settings (tenths of a second) and form values (strings, minutes) ---

function toMinutesString(tenths) {
  return String(Math.round((tenths / m.minutes(1)) * 100) / 100);
}

function periodToForm(p) {
  return {
    duration: toMinutesString(p.duration),
    pauseAfter: toMinutesString(p.pauseAfter),
    setTol: p.setTol === null || p.setTol === undefined ? '' : String(p.setTol),
    resetFouls: !!p.resetFouls,
    warnBuzzerAt: p.warnBuzzerAt ? String(Math.round((p.warnBuzzerAt / m.seconds(1)) * 10) / 10) : '',
    capMax: p.tolCap ? String(p.tolCap.max) : '',
    capRemaining: p.tolCap ? toMinutesString(p.tolCap.remaining) : '',
  };
}

function settingsToForm(s) {
  return {
    preset: s.preset ?? g.CUSTOM_PRESET_NAME,
    periodLabel: s.periodLabel ?? '',
    pregameClock: toMinutesString(s.pregameClock),
    periods: s.periods.map(periodToForm),
    overtime: periodToForm(s.overtime),
  };
}

function isBlank(v) {
  return String(v).trim() === '';
}

function parseMinutes(v) {
  const n = Number(String(v).replace(',', '.'));
  return isBlank(v) || Number.isNaN(n) ? NaN : Math.round(m.minutes(n));
}

function parseCount(v) {
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 ? n : NaN;
}

/**
 * @returns {{ settings?: import('../gametime').GameSettings; error?: string }}
 */
function formToSettings(f) {
  const errors = [];

  const toPeriod = (p, name) => {
    const duration = parseMinutes(p.duration);
    const pauseAfter = parseMinutes(p.pauseAfter);
    const setTol = isBlank(p.setTol) ? null : parseCount(p.setTol);
    const warnSeconds = Number(String(p.warnBuzzerAt).replace(',', '.'));
    const warnBuzzerAt = isBlank(p.warnBuzzerAt) ? null : Math.round(m.seconds(warnSeconds));
    if (!(duration > 0)) {
      errors.push(`${name}: Dauer muss größer als 0 sein.`);
    }
    if (!(pauseAfter >= 0)) {
      errors.push(`${name}: Pause muss 0 oder größer sein.`);
    }
    if (Number.isNaN(setTol)) {
      errors.push(`${name}: TOL muss eine ganze Zahl ab 0 sein (oder leer).`);
    }
    if (warnBuzzerAt !== null && !(warnBuzzerAt > 0 && warnBuzzerAt < pauseAfter)) {
      errors.push(`${name}: Warn-Buzzer muss größer als 0 und kürzer als die Pause sein (oder leer).`);
    }

    let tolCap = null;
    if (!isBlank(p.capMax) || !isBlank(p.capRemaining)) {
      const max = parseCount(p.capMax);
      const remaining = parseMinutes(p.capRemaining);
      if (Number.isNaN(max) || !(remaining > 0)) {
        errors.push(`${name}: TOL-Begrenzung braucht "max" (ganze Zahl) und "ab Restzeit" (> 0) – oder beides leer.`);
      }
      tolCap = { max, remaining };
    }

    return { duration, pauseAfter, setTol, resetFouls: p.resetFouls, warnBuzzerAt, tolCap };
  };

  const pregameClock = parseMinutes(f.pregameClock);
  if (!(pregameClock >= 0)) {
    errors.push('Pregame-Uhr muss 0 oder größer sein.');
  }

  const settings = {
    preset: f.preset,
    periodLabel: f.periodLabel.trim(),
    pregameClock,
    periods: f.periods.map((p, i) => toPeriod(p, `PERIODE ${i + 1}`)),
    overtime: toPeriod(f.overtime, 'VERLÄNGERUNG'),
  };

  return errors.length > 0 ? { error: errors.join(' ') } : { settings };
}

// --- component ---

export function GameSettingsDialog() {
  let dialog;
  const [form, setForm] = createStore(settingsToForm(g.DEFAULT_SETTINGS));

  createEffect(
    on(open, (v) => {
      if (v) {
        setForm(settingsToForm(props.initialValue));
        dialog.showModal();
      } else {
        dialog.close();
      }
    }),
  );

  function markCustom() {
    setForm('preset', g.CUSTOM_PRESET_NAME);
  }

  function loadPreset(name) {
    if (g.PRESETS[name]) {
      setForm(settingsToForm(g.getPreset(name)));
    }
  }

  function addPeriod() {
    const last = form.periods[form.periods.length - 1];
    setForm('periods', [...form.periods, { ...last, setTol: '', capMax: '', capRemaining: '' }]);
    markCustom();
  }

  function removePeriod() {
    if (form.periods.length <= 1) {
      return;
    }
    setForm('periods', form.periods.slice(0, -1));
    markCustom();
  }

  function preview() {
    const fake = { periodLabel: form.periodLabel.trim(), periods: form.periods };
    const labels = form.periods.map((_, i) => g.getPeriodDisplay(fake, i + 1));
    const shown = labels.length > 3 ? [labels[0], labels[1], '…', labels[labels.length - 1]] : labels;
    return [...shown, g.getPeriodDisplay(fake, form.periods.length + 1)].join(', ');
  }

  function save() {
    const { settings, error } = formToSettings(form);
    if (error) {
      openAlertDialog('UNGÜLTIGE EINGABE', error);
      return;
    }
    props.setSettings(settings);
    closeGameSettingsDialog();
  }

  /**
   * One table row for a period.
   * @param {{ name: string; row: object; set: (field: string, value: any) => void }} rowProps
   */
  function PeriodRow(rowProps) {
    const input = (field) => (e) => {
      rowProps.set(field, e.currentTarget.value);
      markCustom();
    };
    const check = (field) => (e) => {
      rowProps.set(field, e.currentTarget.checked);
      markCustom();
    };
    return (
      <tr>
        <th>{rowProps.name}</th>
        <td>
          <input type="number" min="0" step="0.5" value={rowProps.row.duration} onInput={input('duration')} />
        </td>
        <td>
          <input type="number" min="0" step="0.5" value={rowProps.row.pauseAfter} onInput={input('pauseAfter')} />
        </td>
        <td>
          <input type="number" min="0" step="1" placeholder="–" value={rowProps.row.setTol} onInput={input('setTol')} />
        </td>
        <td class="check">
          <input type="checkbox" checked={rowProps.row.resetFouls} onChange={check('resetFouls')} />
        </td>
        <td>
          <input
            type="number"
            min="1"
            step="1"
            placeholder="–"
            value={rowProps.row.warnBuzzerAt}
            onInput={input('warnBuzzerAt')}
          />
        </td>
        <td class="cap">
          <input
            type="number"
            min="0"
            step="1"
            placeholder="max"
            value={rowProps.row.capMax}
            onInput={input('capMax')}
          />
          <input
            type="number"
            min="0"
            step="0.5"
            placeholder="min"
            value={rowProps.row.capRemaining}
            onInput={input('capRemaining')}
          />
        </td>
      </tr>
    );
  }

  return (
    <>
      <dialog class="game-settings-dialog" ref={dialog} onClose={() => setOpen(false)}>
        <form method="dialog" onSubmit={(e) => e.preventDefault()}>
          <h3>SPIELZEIT-EINSTELLUNGEN</h3>

          <div class="game-settings-top">
            <label>
              VORLAGE
              <select onChange={(e) => loadPreset(e.currentTarget.value)}>
                <For each={Object.keys(g.PRESETS)}>
                  {(name) => (
                    <option value={name} selected={form.preset === name}>
                      {name}
                    </option>
                  )}
                </For>
                <option value={g.CUSTOM_PRESET_NAME} selected={form.preset === g.CUSTOM_PRESET_NAME} disabled>
                  {g.CUSTOM_PRESET_NAME}
                </option>
              </select>
            </label>
            <label>
              PERIODEN-BEZEICHNUNG
              <input
                type="text"
                maxLength="3"
                value={form.periodLabel}
                onInput={(e) => {
                  setForm('periodLabel', e.currentTarget.value);
                  markCustom();
                }}
              />
              <small>→ {preview()}</small>
            </label>
            <label>
              PREGAME-UHR (min)
              <input
                type="number"
                min="0"
                step="0.5"
                value={form.pregameClock}
                onInput={(e) => {
                  setForm('pregameClock', e.currentTarget.value);
                  markCustom();
                }}
              />
            </label>
          </div>

          <div class="game-settings-table">
            <table>
              <thead>
                <tr>
                  <th></th>
                  <th>DAUER (min)</th>
                  <th>PAUSE DANACH (min)</th>
                  <th>TOL ZU BEGINN</th>
                  <th>FOULS ZURÜCKSETZEN</th>
                  <th>WARN-BUZZER (s vor Pausenende)</th>
                  <th>TOL-BEGRENZUNG (max / ab Restzeit)</th>
                </tr>
              </thead>
              <tbody>
                <For each={form.periods}>
                  {(row, i) => (
                    <PeriodRow
                      name={`PERIODE ${i() + 1}`}
                      row={row}
                      set={(field, value) => setForm('periods', i(), field, value)}
                    />
                  )}
                </For>
                <PeriodRow
                  name="VERLÄNGERUNG"
                  row={form.overtime}
                  set={(field, value) => setForm('overtime', field, value)}
                />
              </tbody>
            </table>
            <p class="hint">
              TOL leer = keine Änderung. Warn-Buzzer leer = kein Buzzer. Die Pause nach der letzten Periode bzw. nach
              einer Verlängerung wird nur genutzt, wenn eine Verlängerung gestartet wird.
            </p>
          </div>

          <div class="game-settings-buttons">
            <button type="button" class="btn" onClick={() => addPeriod()}>
              + PERIODE
            </button>
            <button type="button" class="btn" onClick={() => removePeriod()} disabled={form.periods.length <= 1}>
              − PERIODE
            </button>
            <span></span>
            <button type="button" class="btn btn-sub cancel" onClick={() => closeGameSettingsDialog()}>
              Abbrechen
            </button>
            <button type="button" class="btn btn-add confirm" onClick={() => save()}>
              Speichern
            </button>
          </div>
        </form>
      </dialog>
      <style>{`
dialog.game-settings-dialog {
  max-width: 95vw;
  max-height: 90vh;
}
dialog.game-settings-dialog form {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  max-height: calc(90vh - 3rem);
}
dialog.game-settings-dialog h3 {
  margin: 0;
}
.game-settings-top {
  display: flex;
  flex-wrap: wrap;
  gap: 1.5rem;
}
.game-settings-top label {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  font-weight: bold;
}
.game-settings-top small {
  font-weight: normal;
}
.game-settings-table {
  overflow: auto;
  min-height: 0;
}
.game-settings-table table {
  border-collapse: collapse;
}
.game-settings-table th,
.game-settings-table td {
  padding: 0.25rem 0.5rem;
  text-align: center;
}
.game-settings-table thead th {
  position: sticky;
  top: 0;
  background: var(--dialog-background, white);
  font-size: 0.8rem;
}
.game-settings-table tbody th {
  text-align: left;
  white-space: nowrap;
}
.game-settings-table input[type='number'] {
  width: 4.5rem;
}
.game-settings-table td.cap {
  white-space: nowrap;
}
.game-settings-table .hint {
  font-size: 0.8rem;
  margin: 0.5rem 0 0;
}
.game-settings-buttons {
  display: grid;
  grid-template-columns: auto auto 1fr auto auto;
  gap: 0.5rem;
}
`}</style>
    </>
  );
}
