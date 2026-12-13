import { createEffect, createSignal, on } from 'solid-js';

const [open, setOpen] = createSignal(false);
const [title, setTitle] = createSignal('ACHTUNG');
const [text, setText] = createSignal('Es liegt ein Fehler vor');

/**
 *
 * @param {string} titleString
 * @param {string} textString
 */
export function openAlertDialog(titleString, textString) {
  setTitle(titleString);
  setText(textString);
  setOpen(true);
}

function closeAlertDialog() {
  setOpen(false);
}

export function AlertDialog() {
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
      <dialog class="alert-dialog" ref={dialog} onClose={() => setOpen(false)}>
        <h4>{title()}</h4>
        <p>{text()}</p>
        <button type="submit" class="btn btn-add confirm" onClick={() => closeAlertDialog()}>
          OK
        </button>
      </dialog>
      <style>{`dialog.alert-dialog {
  max-width: min(480px, 90vw);
}

dialog.alert-dialog p {
  margin: 8px 0 16px 0;
}

dialog.alert-dialog p:empty {
  margin: 0 0 16px 0;
}

dialog.alert-dialog button {
  width: 100%;
}`}</style>
    </>
  );
}
