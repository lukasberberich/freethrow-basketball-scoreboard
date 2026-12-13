import { createEffect, createSignal, For, on } from 'solid-js';
import * as g from '../gametime';

const [open, setOpen] = createSignal(false);
const [options, setOptions] = createSignal([]);
const props = {
  setPeriod: () => {},
  setIsCurrentlyPause: () => {},
  initialValue: 0,
};

/**
 *
 * @param {Function} setPeriod
 * @param {Function} setIsCurrentlyPause
 * @param {string} initialValue JSON of {period: number; isCurrentlyPause: boolean}
 * @param {import('../gametime').GameSettings} settings
 */
export function openPeriodSelectDialog(setPeriod, setIsCurrentlyPause, initialValue, settings) {
  props.setPeriod = setPeriod;
  props.setIsCurrentlyPause = setIsCurrentlyPause;
  props.initialValue = initialValue;
  setOptions(g.getPeriodOptions(settings));
  setOpen(true);
}

function closePeriodDialog() {
  setOpen(false);
}

export function PeriodSelectDialog() {
  let dialog, periodSelect;
  createEffect(
    on(open, (v) => {
      if (v) {
        periodSelect.value = props.initialValue;
        dialog.showModal();
      } else {
        dialog.close();
      }
    }),
  );

  return (
    <>
      <dialog class="period-dialog" ref={dialog} onClose={() => setOpen(false)}>
        <form method="dialog">
          <label class="center fs-2 r-1 cs-2">PERIODE AUSWÄHLEN</label>
          <select name="period" class="fs-2 r-2 cs-2" ref={periodSelect}>
            <For each={options()}>
              {(o) => (
                <option value={JSON.stringify({ period: o.period, isCurrentlyPause: o.isCurrentlyPause })}>
                  {o.label}
                </option>
              )}
            </For>
          </select>

          <button type="button" class="btn btn-sub r-3 cs-1 cancel" onClick={() => closePeriodDialog()}>
            Abbrechen
          </button>
          <button
            type="submit"
            class="btn btn-add r-3 cs-1 confirm"
            onClick={() => {
              let val = JSON.parse(periodSelect.value);
              props.setPeriod(val.period);
              props.setIsCurrentlyPause(val.isCurrentlyPause);
              closePeriodDialog();
            }}
          >
            OK
          </button>
        </form>
      </dialog>
      <style>{`dialog.period-dialog form {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  grid-template-rows: repeat(3, 1fr);
}`}</style>
    </>
  );
}
