/**
 * Moon+ Reader-like swipe decision for the Dibacheh EPUB prototype.
 *
 * Prose's built-in swipe recognizer needs ~0.9 px/ms lift velocity, which
 * Behzad found far too hard on Android («خیلی سخت میشه ورق زد با تاچ»).
 * A short natural drag or a gentle flick must be enough. Note the pan
 * recognizer only starts after ~20 px of travel and its deltaX counts
 * from there, so these thresholds are on top of that first 20 px:
 * - drag: pan delta ~7% of the reader width, clamped to 22–36 px
 *   (about 42–56 px of actual finger travel), or
 * - flick: at least 8 px of pan delta with >= 0.18 px/ms lift velocity
 *   in the same direction.
 * The movement must be horizontally dominant so vertical scrolling and
 * diagonal text-selection drags never turn the page.
 *
 * RTL book: swipe right = next page, swipe left = previous page.
 */
export type SwipeDecision = 'next' | 'previous' | null;

export interface SwipeSample {
  deltaX: number;
  deltaY: number;
  velocityX: number;
  width: number;
}

export const swipeDistanceThreshold = (width: number): number =>
  Math.min(36, Math.max(22, width * 0.07));

export const SWIPE_FLICK_MIN_DISTANCE = 6;
export const SWIPE_FLICK_MIN_VELOCITY = 0.18;
/** Crossing this share of the width commits immediately, finger still down. */
export const SWIPE_EARLY_COMMIT_RATIO = 0.28;

export function decideSwipe({ deltaX, deltaY, velocityX, width }: SwipeSample): SwipeDecision {
  if (width <= 0) return null;
  const absX = Math.abs(deltaX);
  if (absX < Math.abs(deltaY) * 1.25) return null;
  const byDistance = absX >= swipeDistanceThreshold(width);
  const byFlick =
    absX >= SWIPE_FLICK_MIN_DISTANCE &&
    Math.abs(velocityX) >= SWIPE_FLICK_MIN_VELOCITY &&
    Math.sign(velocityX) === Math.sign(deltaX);
  if (!byDistance && !byFlick) return null;
  return deltaX > 0 ? 'next' : 'previous';
}

/** How far the page surface follows the finger (damped, capped). */
export const swipeSurfaceOffset = (deltaX: number): number =>
  Math.max(-72, Math.min(72, deltaX * 0.55));
