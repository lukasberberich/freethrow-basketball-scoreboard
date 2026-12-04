/**
 * Button that never keeps the focus (so the spacebar keeps toggling the game clock).
 * Every click plays a short "pressed" flash (class `pressed`, see main.css), so even very fast clicks or taps visibly
 * register; `:active` alone is often too short to see.
 */
export function NonFocusableButton(props) {
  function onClick(event) {
    flash(event.currentTarget);
    if (props.onClick) {
      props.onClick(event);
    }
  }

  return (
    <button
      ref={props.ref}
      class={props.class}
      title={props.title}
      disabled={props.disabled}
      onClick={onClick}
      onFocus={(e) => e.target.blur()}
    >
      {props.label}
    </button>
  );
}

function flash(element) {
  element.classList.remove('pressed');
  // force a reflow so the animation restarts on quick repeated clicks
  void element.offsetWidth;
  element.classList.add('pressed');
}
