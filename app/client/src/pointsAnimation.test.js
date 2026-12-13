import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPointsAnimator, POINTS_ANIMATION_DURATION, POINTS_SWAP_DELAY } from './pointsAnimation';

function setup(initial = 10) {
  const t = { points: initial, shown: [], hidden: 0 };
  t.update = createPointsAnimator({
    getPoints: () => t.points,
    setPoints: (v) => {
      t.points = v;
    },
    showAnimation: (diff) => t.shown.push(diff),
    hideAnimation: () => {
      t.hidden++;
    },
  });
  return t;
}

describe('createPointsAnimator', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows an increase as "+n" and swaps the points at the peak', () => {
    const t = setup(10);
    t.update(12, true);
    expect(t.shown).toEqual([2]);
    expect(t.points).toBe(10);
    vi.advanceTimersByTime(POINTS_SWAP_DELAY);
    expect(t.points).toBe(12);
    expect(t.hidden).toBe(0);
    vi.advanceTimersByTime(POINTS_ANIMATION_DURATION - POINTS_SWAP_DELAY);
    expect(t.hidden).toBe(1);
  });

  it('applies decreases, equal values and non-animated updates at once', () => {
    const t = setup(10);
    t.update(8, true);
    expect(t.points).toBe(8);
    t.update(8, true);
    expect(t.points).toBe(8);
    t.update(20, false);
    expect(t.points).toBe(20);
    expect(t.shown).toEqual([]);
    expect(t.hidden).toBe(0);
  });

  it('a correction within the second is not overwritten by the pending increase', () => {
    const t = setup(10);
    t.update(12, true);
    t.update(11, true); // +1 against the 10 still shown
    t.update(10, true);
    expect(t.points).toBe(10);
    expect(t.hidden).toBe(1);
    vi.advanceTimersByTime(POINTS_ANIMATION_DURATION * 2);
    expect(t.points).toBe(10);
    expect(t.hidden).toBe(1);
  });

  it('a reset during the animation is applied at once and stays', () => {
    const t = setup(40);
    t.update(43, true);
    vi.advanceTimersByTime(500);
    t.update(0, false);
    expect(t.points).toBe(0);
    vi.advanceTimersByTime(POINTS_ANIMATION_DURATION * 2);
    expect(t.points).toBe(0);
  });

  it('a second increase restarts the animation with the difference to the points shown', () => {
    const t = setup(10);
    t.update(12, true);
    vi.advanceTimersByTime(500);
    t.update(13, true);
    expect(t.shown).toEqual([2, 3]);
    vi.advanceTimersByTime(POINTS_SWAP_DELAY - 1);
    expect(t.points).toBe(10);
    vi.advanceTimersByTime(1);
    expect(t.points).toBe(13);
    // the first animation's end must not cut the second one short
    expect(t.hidden).toBe(0);
    vi.advanceTimersByTime(POINTS_ANIMATION_DURATION - POINTS_SWAP_DELAY);
    expect(t.hidden).toBe(1);
  });

  it('an increase after the swap animates from the new points', () => {
    const t = setup(10);
    t.update(12, true);
    vi.advanceTimersByTime(1500);
    t.update(14, true);
    expect(t.shown).toEqual([2, 2]);
    vi.advanceTimersByTime(POINTS_ANIMATION_DURATION);
    expect(t.points).toBe(14);
  });
});
