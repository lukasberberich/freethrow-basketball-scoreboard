import { createEffect, createSignal, For, on, Show } from 'solid-js';
import * as c from '../clockinput';
import * as m from '../main';
import { openAlertDialog } from './AlertDialog';

const FIELDS = [
  { name: 'minutes', title: 'Minuten', separator: ':' },
  { name: 'seconds', title: 'Sekunden', separator: '.' },
  { name: 'tenthSeconds', title: 'Zehntel', separator: '' },
];

const [open, setOpen] = createSignal(false);
const [isPregame, setIsPregame] = createSignal(true);
const [timerMode, setTimerMode] = createSignal('ablaufzeit');
/** Text of the fields, as typed: minutes, seconds, tenthSeconds */
const [fields, setFields] = createSignal(toFields(0));
const [uhrzeit, setUhrzeit] = createSignal('');

const props = {
  setValue: () => {},
  startGameclock: () => {},
};

/**
 * @param {Function} setValue
 * @param {number} initialValue current game clock (tenths of a second)
 * @param {boolean} isPregameBool PREGAME: the clock can also run until a time of day
 * @param {Function} startGameclock
 */
export function openGameClockTimeDialog(setValue, initialValue, isPregameBool, startGameclock) {
  props.setValue = setValue;
  props.startGameclock = startGameclock;
  setIsPregame(isPregameBool);
  setTimerMode('ablaufzeit');
  setTime(initialValue);
  setOpen(true);
}

function closeGameClockTimeDialog() {
  setOpen(false);
}

function toFields(timer) {
  const parts = c.splitClockTime(timer);
  return Object.fromEntries(FIELDS.map(({ name }) => [name, c.formatClockField(name, parts[name])]));
}

/** The time the dialog would set in the "Ablaufzeit" mode. */
function currentTime() {
  const f = fields();
  return c.joinClockTime({
    minutes: c.parseClockField(f.minutes),
    seconds: c.parseClockField(f.seconds),
    tenthSeconds: c.parseClockField(f.tenthSeconds),
  });
}

function setTime(timer) {
  setFields(toFields(timer));
}

function step(name, direction) {
  setTime(c.stepClockTime(currentTime(), name, direction));
}

export function GameClockDialog() {
  let dialog, firstField;
  const now = () => new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

  createEffect(
    on(open, (v) => {
      if (v) {
        dialog.showModal();
        firstField?.focus();
      } else {
        dialog.close();
      }
    }),
  );

  function confirm() {
    if (!document.forms['gameclock-dialog-form'].checkValidity()) {
      document.forms['gameclock-dialog-form'].reportValidity();
      return;
    }
    const time = timerMode() === 'uhrzeit' ? m.getTimerUntil(uhrzeit()) : currentTime();
    // `min` of the time input only works to the minute: the current minute is already past
    if (timerMode() === 'uhrzeit' && time <= 0) {
      openAlertDialog('UHRZEIT LIEGT IN DER VERGANGENHEIT', 'Bitte eine spätere Uhrzeit wählen.');
      return;
    }
    props.setValue({ timer: time, action: m.ACTIONS.TIME.GAMECLOCK.SET });
    if (timerMode() === 'uhrzeit') {
      props.startGameclock();
    }
    closeGameClockTimeDialog();
  }

  function onFieldInput(event, name) {
    const text = c.sanitizeClockField(name, event.currentTarget.value);
    // the field shows what it keeps (no letters, not above its largest value)
    event.currentTarget.value = text;
    setFields({ ...fields(), [name]: text });
  }

  function onFieldKeyDown(event, name) {
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      step(name, event.key === 'ArrowUp' ? 1 : -1);
      event.currentTarget.select();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      confirm();
    }
  }

  /** Mouse wheel over a field: up = more time. */
  function onWheel(event, name) {
    event.preventDefault();
    step(name, event.deltaY < 0 ? 1 : -1);
  }

  return (
    <>
      <dialog class="gameclock-dialog" ref={dialog} onClose={() => setOpen(false)}>
        <form method="dialog" name="gameclock-dialog-form">
          <label class="center">GAMECLOCK</label>
          <Show when={isPregame()}>
            <div class="modes">
              <button
                type="button"
                class="btn"
                classList={{ selected: timerMode() === 'ablaufzeit' }}
                aria-pressed={timerMode() === 'ablaufzeit'}
                onClick={() => setTimerMode('ablaufzeit')}
              >
                ABLAUFZEIT
              </button>
              <button
                type="button"
                class="btn"
                classList={{ selected: timerMode() === 'uhrzeit' }}
                aria-pressed={timerMode() === 'uhrzeit'}
                onClick={() => setTimerMode('uhrzeit')}
              >
                BIS UHRZEIT
              </button>
            </div>
          </Show>
          <Show when={timerMode() === 'uhrzeit'}>
            <input
              class="fs-2 uhrzeit"
              name="uhrzeit"
              type="time"
              min={now()}
              required
              value={uhrzeit()}
              onInput={(e) => setUhrzeit(e.currentTarget.value)}
            ></input>
          </Show>
          <Show when={timerMode() === 'ablaufzeit'}>
            <div class="clock-input digital-clock-font" data-testid="gameclock-input">
              <For each={FIELDS}>
                {(field, i) => (
                  <>
                    <div class="digit-group" onWheel={(e) => onWheel(e, field.name)}>
                      <button
                        type="button"
                        class="btn step"
                        tabindex="-1"
                        aria-label={`${field.title} plus`}
                        onClick={() => step(field.name, 1)}
                      >
                        ▲
                      </button>
                      <input
                        ref={(el) => {
                          if (i() === 0) {
                            firstField = el;
                          }
                        }}
                        class="digits"
                        classList={{ [`digits-${c.CLOCK_FIELDS[field.name].digits}`]: true }}
                        name={field.name}
                        aria-label={field.title}
                        inputmode="numeric"
                        autocomplete="off"
                        maxlength={c.CLOCK_FIELDS[field.name].digits}
                        value={fields()[field.name]}
                        onFocus={(e) => e.currentTarget.select()}
                        onMouseUp={(e) => e.preventDefault()}
                        onInput={(e) => onFieldInput(e, field.name)}
                        onKeyDown={(e) => onFieldKeyDown(e, field.name)}
                        onBlur={() => setTime(currentTime())}
                      />
                      <button
                        type="button"
                        class="btn step"
                        tabindex="-1"
                        aria-label={`${field.title} minus`}
                        onClick={() => step(field.name, -1)}
                      >
                        ▼
                      </button>
                    </div>
                    <Show when={field.separator}>
                      <span class="separator">{field.separator}</span>
                    </Show>
                  </>
                )}
              </For>
            </div>
          </Show>
          <div class="actions">
            <button type="button" class="cancel btn btn-sub" onClick={() => closeGameClockTimeDialog()}>
              Abbrechen
            </button>
            <button class="confirm btn btn-add" type="button" onClick={confirm}>
              OK
            </button>
          </div>
        </form>
      </dialog>
      <style>{`dialog.gameclock-dialog form {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: min(420px, 85vw);
}

dialog.gameclock-dialog .modes,
dialog.gameclock-dialog .actions {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 1fr;
  gap: 8px;
}

dialog.gameclock-dialog .btn.selected {
  outline: 2px solid var(--highlight);
  outline-offset: -2px;
  background: color-mix(in srgb, var(--highlight) 25%, transparent);
  font-weight: bold;
}

dialog.gameclock-dialog .clock-input {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 4px;
  padding: 8px;
  border-radius: 8px;
  background: var(--surface);
}

dialog.gameclock-dialog .digit-group {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 4px;
}

dialog.gameclock-dialog .separator {
  font-size: 4.5rem;
  line-height: 1;
}

dialog.gameclock-dialog .clock-input input.digits {
  font-family: inherit;
  font-size: 4.5rem;
  line-height: 1;
  text-align: center;
  padding: 0 4px;
  background: transparent;
  border: 2px solid transparent;
  border-radius: 6px;
  outline: none;
  caret-color: var(--highlight);
}

dialog.gameclock-dialog .clock-input input.digits-2 {
  width: calc(2ch + 0.6em);
}

dialog.gameclock-dialog .clock-input input.digits-1 {
  width: calc(1ch + 0.6em);
}

dialog.gameclock-dialog .clock-input input.digits:hover {
  background: var(--neutral);
}

dialog.gameclock-dialog .clock-input input.digits:focus {
  border-color: var(--highlight);
  background: var(--neutral);
}

dialog.gameclock-dialog .btn.step {
  min-height: 36px;
  padding: 0 12px;
  font-size: 1rem;
}

dialog.gameclock-dialog input.uhrzeit {
  width: 100%;
}

dialog.gameclock-dialog form input:invalid {
  border: 1px solid var(--negative);
}`}</style>
    </>
  );
}
