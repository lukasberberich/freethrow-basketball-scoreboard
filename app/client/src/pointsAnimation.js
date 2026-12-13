/** ms after the start of the "+n" animation at which the new points are shown (its peak, see displayStyle.js) */
export const POINTS_SWAP_DELAY = 1000;
/** ms the "+n" animation runs (setWithAnimate_* in displayStyle.js) */
export const POINTS_ANIMATION_DURATION = 2000;

/**
 * Applies a team's points on the displays. An increase (if `animate`) shows "+n" first and swaps the number at the
 * animation's peak; anything else is applied at once. Every new value cancels what is still pending, so a stale
 * timeout can never overwrite a newer value (e.g. +2 by mistake, then corrected within the second).
 *
 * @param {object} target
 * @param {() => number} target.getPoints points shown right now
 * @param {(points: number) => void} target.setPoints
 * @param {(diff: number) => void} target.showAnimation starts (or restarts) the "+n" animation
 * @param {() => void} target.hideAnimation stops it
 * @returns {(newValue: number, animate: boolean) => void}
 */
export function createPointsAnimator({ getPoints, setPoints, showAnimation, hideAnimation }) {
  let swapTimer = null;
  let endTimer = null;

  function cancelPending() {
    clearTimeout(swapTimer);
    clearTimeout(endTimer);
    swapTimer = null;
    endTimer = null;
  }

  return function update(newValue, animate) {
    const wasAnimating = endTimer !== null;
    cancelPending();
    const diff = newValue - getPoints();
    if (!animate || diff < 1) {
      if (wasAnimating) {
        hideAnimation();
      }
      setPoints(newValue);
      return;
    }
    showAnimation(diff);
    swapTimer = setTimeout(() => {
      swapTimer = null;
      setPoints(newValue);
    }, POINTS_SWAP_DELAY);
    endTimer = setTimeout(() => {
      endTimer = null;
      hideAnimation();
    }, POINTS_ANIMATION_DURATION);
  };
}
