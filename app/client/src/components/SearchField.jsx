import { onCleanup, Show } from 'solid-js';
import { NonFocusableButton } from './NonFocusableButton';

/** With `releaseFocus`: the field gives the focus back after this long without typing (ms). */
const IDLE_BLUR_DELAY = 3000;

/**
 * Search input with its own clear button (✕) at the end, shown while there is text. The browser's own clear button is
 * hidden (only Chromium has one). Escape clears it too. Styles: `.search-field` in main.css. Filtering is up to the
 * caller (e.g. m.filterFileNames).
 *
 * `releaseFocus` (controller): the field does not keep the focus, so the spacebar keeps toggling the gameclock. Enter
 * and Escape leave it, and so does a pause of IDLE_BLUR_DELAY without typing. Without it (dialogs) the focus stays,
 * also after a click on ✕.
 *
 * @param {{ value: string, onChange: (value: string) => void, placeholder?: string, id?: string, class?: string,
 *   releaseFocus?: boolean }} props
 */
export function SearchField(props) {
  let input;
  let idleTimer;
  onCleanup(() => clearTimeout(idleTimer));

  function restartIdleTimer() {
    clearTimeout(idleTimer);
    if (props.releaseFocus) {
      idleTimer = setTimeout(() => input.blur(), IDLE_BLUR_DELAY);
    }
  }

  function onKeyDown(e) {
    if (e.key !== 'Escape' && e.key !== 'Enter') {
      return;
    }
    // Escape clears the search; with text, it must not also close a surrounding dialog
    if (e.key === 'Escape' && props.value !== '') {
      e.preventDefault();
      e.stopPropagation();
      props.onChange('');
    }
    if (props.releaseFocus) {
      input.blur();
    }
  }

  function clear() {
    props.onChange('');
    if (!props.releaseFocus) {
      input.focus();
    }
  }

  return (
    <div id={props.id} class={'search-field' + (props.class ? ' ' + props.class : '')}>
      <input
        ref={input}
        type="search"
        placeholder={props.placeholder}
        value={props.value}
        onInput={(e) => props.onChange(e.currentTarget.value)}
        onFocus={restartIdleTimer}
        onKeyUp={restartIdleTimer}
        onBlur={() => clearTimeout(idleTimer)}
        onKeyDown={onKeyDown}
      />
      <Show when={props.value !== ''}>
        <NonFocusableButton class="clear-search" onClick={clear} title="SUCHE LEEREN" label="&#x2715;" />
      </Show>
    </div>
  );
}
