import { createEffect, createSignal, For, on, Show } from 'solid-js';
import * as m from '../main';
import { openAlertDialog } from './AlertDialog';

const [open, setOpen] = createSignal(false);
const [isPregame, setIsPregame] = createSignal(true);
const [timerMode, setTimerMode] = createSignal('ablaufzeit');

const props = {
  setValue: () => {},
  startGameclock: () => {},
  initialValue: { minutes: 10, seconds: 0, tenthSeconds: 0 },
};

/**
 *
 * @param {Function} setValue
 * @param {number} initialValue
 */
export function openGameClockTimeDialog(setValue, initialValue, isPregameBool, startGameclock) {
  props.setValue = setValue;
  props.initialValue = initialValue;
  props.startGameclock = startGameclock;
  setIsPregame(isPregameBool);
  if (!isPregameBool) {
    setTimerMode('ablaufzeit');
  }
  setOpen(true);
}

function closeGameClockTimeDialog() {
  setOpen(false);
}

export function GameClockDialog() {
  let dialog, minutesInput, secondsInput, tenthSecondsInput, uhrzeitInput, setTimerModeSelect;
  var now;
  var minutesOptions = [...Array(91).keys()];
  var secondsOptions = [...Array(60).keys()];
  var tenthSecondsOptions = [...Array(10).keys()];
  var ablauftime = { minutes: 0, seconds: 0, tenthSeconds: 0 };
  var uhrzeit = '';
  createEffect(
    on(open, (v) => {
      if (v) {
        minutesInput.value = parseInt(props.initialValue / 600);
        secondsInput.value = parseInt((props.initialValue % 600) / 10);
        tenthSecondsInput.value = parseInt((props.initialValue % 600) % 10);
        now = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
        dialog.showModal();
      } else {
        dialog.close();
      }
    })
  );

  function onSelectChange() {
    const val = setTimerModeSelect.value;
    setTimerMode(setTimerModeSelect.value);
    if (val === 'uhrzeit') {
      ablauftime.minutes = Number(minutesInput.value);
      ablauftime.seconds = Number(secondsInput.value);
      ablauftime.tenthSeconds = Number(tenthSecondsInput.value);
      uhrzeitInput.value = uhrzeit;
    }
    if (val === 'ablaufzeit') {
      minutesInput.value = ablauftime.minutes;
      secondsInput.value = ablauftime.seconds;
      tenthSecondsInput.value = ablauftime.tenthSeconds;
      uhrzeit = uhrzeitInput.value;
    }
  }

  function getTime() {
    let timer;
    if (timerMode() === 'uhrzeit') {
      timer = m.getTimerUntil(uhrzeitInput.value);
    }
    if (timerMode() === 'ablaufzeit') {
      timer =
        m.minutes(Number(minutesInput.value)) + m.seconds(Number(secondsInput.value)) + Number(tenthSecondsInput.value);
    }

    return { timer, action: m.ACTIONS.TIME.GAMECLOCK.SET };
  }

  return (
    <>
      <dialog class="gameclock-dialog" ref={dialog} onClose={() => setOpen(false)}>
        <form method="dialog" name="gameclock-dialog-form" class={isPregame() ? 'four-rows' : 'three-rows'}>
          <label class="center fs-2 rs-1 cs-8">GAMECLOCK</label>
          <Show when={isPregame()}>
            <select class="fs-2 rs-1 cs-8" onChange={onSelectChange} ref={setTimerModeSelect}>
              <option value="ablaufzeit">Timer mit bestimmter Ablaufzeit</option>
              <option value="uhrzeit">Timer bis zu bestimmter Uhrzeit starten</option>
            </select>
          </Show>
          <Show when={timerMode() === 'uhrzeit'}>
            <div class="rs-1 cs-8">
              <input
                class="fs-2"
                style="width: 100%"
                name="uhrzeit"
                ref={uhrzeitInput}
                type="time"
                min={now}
                required
              ></input>
            </div>
          </Show>
          <Show when={!isPregame() || timerMode() === 'ablaufzeit'}>
            <select name="minutes" class="fs-2 rs-1 cs-2" ref={minutesInput}>
              <For each={minutesOptions}>
                {(item) => <option value={item}>{item >= 10 ? item : '0' + item}</option>}
              </For>
            </select>
            <span class="center fs-2 rs-1 cs-1">:</span>
            <select name="seconds" class="fs-2 rs-1 cs-2" ref={secondsInput}>
              <For each={secondsOptions}>
                {(item) => <option value={item}>{item >= 10 ? item : '0' + item}</option>}
              </For>
            </select>
            <span class="center fs-2 rs-1 cs-1">.</span>
            <select name="tenthSeconds" class="fs-2 rs-1 cs-2" ref={tenthSecondsInput}>
              <For each={tenthSecondsOptions}>{(item) => <option value={item}>{item}</option>}</For>
            </select>
          </Show>
          <button type="button" class="cancel btn btn-sub rs-1 cs-4" onClick={() => closeGameClockTimeDialog()}>
            Abbrechen
          </button>
          <button
            class="confirm btn btn-add rs-1 cs-4"
            type="button"
            onClick={() => {
              if (document.forms['gameclock-dialog-form'].checkValidity()) {
                const time = getTime();
                // `min` of the time input only works to the minute: the current minute is already past
                if (timerMode() === 'uhrzeit' && time.timer <= 0) {
                  openAlertDialog('UHRZEIT LIEGT IN DER VERGANGENHEIT', 'Bitte eine spätere Uhrzeit wählen.');
                  return;
                }
                props.setValue(time);
                if (timerMode() === 'uhrzeit') {
                  props.startGameclock();
                }
                closeGameClockTimeDialog();
              }
            }}
          >
            OK
          </button>
        </form>
      </dialog>
      <style>{`dialog.gameclock-dialog form {
            display: grid;
            grid-template-columns: repeat(2, 1fr);
          }
          
          dialog.gameclock-dialog form.three-rows {
            grid-template-rows: repeat(3, 1fr);
          }
          
          dialog.gameclock-dialog form.four-rows {
            grid-template-rows: repeat(4, 1fr);
          }
          
          dialog.gameclock-dialog form input:invalid {
            border: 1px solid var(--negative);
          }`}</style>
    </>
  );
}
