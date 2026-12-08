/** CSS class of a drop zone while files are dragged over it (main.css). */
export const DROP_TARGET_CLASS = 'drop-target';

/** Whether a drag carries files from the computer (not text, a link or an image from the page). */
export function hasFiles(dataTransfer) {
  return [...(dataTransfer?.types ?? [])].includes('Files');
}

/**
 * Whether the pointer is inside the element's box. A modal dialog also gets the events of its backdrop (the darkened
 * page around it); those are outside its box.
 */
export function isOverElement(e) {
  const rect = e.currentTarget.getBoundingClientRect();
  return e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;
}

/**
 * Event handlers for an element that takes dropped files like the upload button: the files are put into its hidden file
 * input, whose change handler uploads them (same checks, overwrite question and loading animation as a click). Spread
 * them onto the element: `<div {...dropFiles(() => input, loading)}>`.
 *
 * @param {() => HTMLInputElement} getInput the upload's file input
 * @param {() => boolean} [isDisabled] e.g. while an upload is running (the button is disabled then too)
 */
export function dropFiles(getInput, isDisabled = () => false) {
  const accepts = (e) => hasFiles(e.dataTransfer) && !isDisabled() && isOverElement(e);
  return {
    onDragOver(e) {
      if (!accepts(e)) {
        // e.g. moved from a dialog onto its backdrop: no dragleave, it is the same element
        e.currentTarget.classList.remove(DROP_TARGET_CLASS);
        return;
      }
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      e.currentTarget.classList.add(DROP_TARGET_CLASS);
    },
    onDragLeave(e) {
      // dragleave also fires when moving onto a child element
      if (!e.currentTarget.contains(e.relatedTarget)) {
        e.currentTarget.classList.remove(DROP_TARGET_CLASS);
      }
    },
    onDrop(e) {
      e.currentTarget.classList.remove(DROP_TARGET_CLASS);
      if (!accepts(e)) {
        return;
      }
      e.preventDefault();
      const input = getInput();
      input.files = e.dataTransfer.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    },
  };
}

/**
 * A file dropped next to a drop zone would make the browser open it and leave the page (the controller runs the clocks).
 * Call once per page; drop zones (dropFiles) handle their drops before this.
 */
export function preventFileDropNavigation(target = window) {
  const prevent = (e) => {
    if (hasFiles(e.dataTransfer) && !e.defaultPrevented) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'none';
    }
  };
  target.addEventListener('dragover', prevent);
  target.addEventListener('drop', prevent);
}
