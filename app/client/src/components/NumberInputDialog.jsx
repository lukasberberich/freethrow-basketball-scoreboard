import { createEffect, createSignal, on } from 'solid-js';

const [open, setOpen] = createSignal(false);
const [label, setLabel] = createSignal('');
const [min, setMin] = createSignal(0);
const props = {
  setValue: () => {},
  initialValue: 0,
};

/**
 *
 * @param {string} labelString
 * @param {Function} setValue
 * @param {number} initialValue
 * @param {number} min
 */
export function openNumberInputDialog(labelString, setValue, initialValue, minNumber = 0) {
  setLabel(labelString);
  setMin(minNumber);
  props.setValue = setValue;
  props.initialValue = initialValue;
  setOpen(true);
}

function closeNumberInputDialog() {
  setOpen(false);
}

export function NumberInputDialog() {
  let dialog, input;
  createEffect(
    on(open, (v) => {
      if (v) {
        input.value = props.initialValue;
        dialog.showModal();
      } else {
        dialog.close();
      }
    })
  );

  return (
    <>
      <dialog class="input-number-dialog" ref={dialog} onClose={() => setOpen(false)}>
        <form method="dialog">
          <label class="fs-2 center r-1 cs-2">{label()}</label>
          <input class="fs-2 r-2 cs-2" type="number" min={min()} ref={input} />

          <button type="button" class="btn btn-sub r-3 cs-1 cancel" onClick={() => closeNumberInputDialog()}>
            Abbrechen
          </button>
          <button
            type="submit"
            class="btn btn-add r-3 cs-1 confirm"
            onClick={() => {
              if (Number(input.value) >= 0) {
                props.setValue(Number(input.value));
                closeNumberInputDialog();
              }
            }}
          >
            OK
          </button>
        </form>
      </dialog>
      <style>{`dialog.input-number-dialog form {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  grid-template-rows: repeat(3, 1fr);
}`}</style>
    </>
  );
}
