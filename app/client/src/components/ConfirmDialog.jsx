import { createEffect, createSignal, on } from 'solid-js';

const [open, setOpen] = createSignal(false);
const [label, setLabel] = createSignal('');
const [dialogStyle, setDialogStyle] = createSignal('');
let onConfirm = () => {};

/** Style for confirm dialogs of destructive actions (pass as `dialogStyleString`). */
export const DANGER_DIALOG_STYLE = 'border: 3px solid var(--negative)';

/**
 *
 * @param {string} labelString
 */
export function openConfirmDialog(labelString, onConfirmFn, dialogStyleString) {
  setLabel(labelString);
  onConfirm = onConfirmFn;
  setDialogStyle(dialogStyleString);
  setOpen(true);
}

function closeConfirmDialog() {
  setOpen(false);
}

export function ConfirmDialog() {
  let dialog;
  createEffect(
    on(open, (v) => {
      if (v) {
        dialog.showModal();
      } else {
        dialog.close();
      }
    }),
  );

  return (
    <>
      <dialog class="confirm-dialog" style={dialogStyle()} ref={dialog}>
        <form method="dialog">
          <h2 class="center r-1 cs-2">{label()}</h2>

          <button type="button" class="btn btn-sub r-2 cs-1 cancel" onClick={() => closeConfirmDialog()}>
            Abbrechen
          </button>
          <button
            type="submit"
            class="btn btn-add r-2 cs-1 confirm"
            onClick={() => {
              onConfirm();
              closeConfirmDialog();
            }}
          >
            OK
          </button>
        </form>
      </dialog>
      <style>{`dialog.confirm-dialog form {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  grid-template-rows: repeat(2, 1fr);
}`}</style>
    </>
  );
}
