import { createEffect, createSignal, on } from 'solid-js';

const [open, setOpen] = createSignal(false);
const [label, setLabel] = createSignal('');
const [dialogStyle, setDialogStyle] = createSignal('');
const [labels, setLabels] = createSignal({ confirm: 'OK', cancel: 'Abbrechen' });
let onConfirm = () => {};
let onCancel = () => {};

/** Style for confirm dialogs of destructive actions (pass as `dialogStyleString`). */
export const DANGER_DIALOG_STYLE = 'border: 3px solid var(--negative)';

/**
 * @param {string} labelString question
 * @param {Function} onConfirmFn
 * @param {string} [dialogStyleString] e.g. DANGER_DIALOG_STYLE
 * @param {{ confirmLabel?: string, cancelLabel?: string, onCancel?: Function }} [options] onCancel runs on the cancel
 *   button only, not when the dialog is closed with Escape (then nothing happens)
 */
export function openConfirmDialog(labelString, onConfirmFn, dialogStyleString, options = {}) {
  setLabel(labelString);
  onConfirm = onConfirmFn;
  onCancel = options.onCancel ?? (() => {});
  setLabels({ confirm: options.confirmLabel ?? 'OK', cancel: options.cancelLabel ?? 'Abbrechen' });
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
      {/* onClose: also after Escape, otherwise `open` stays true and the dialog never opens again */}
      <dialog class="confirm-dialog" style={dialogStyle()} ref={dialog} onClose={() => setOpen(false)}>
        <form method="dialog">
          <h2 class="center r-1 cs-2">{label()}</h2>

          <button
            type="button"
            class="btn btn-sub r-2 cs-1 cancel"
            onClick={() => {
              onCancel();
              closeConfirmDialog();
            }}
          >
            {labels().cancel}
          </button>
          <button
            type="submit"
            class="btn btn-add r-2 cs-1 confirm"
            onClick={() => {
              onConfirm();
              closeConfirmDialog();
            }}
          >
            {labels().confirm}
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
