import { describe, expect, test } from 'bun:test';
import { decideSwipe, swipeDistanceThreshold, swipeSurfaceOffset } from './swipe';

const phone = 390;

describe('Moon-like swipe page turning (RTL)', () => {
  test('short slow drag right turns to next, left to previous', () => {
    expect(decideSwipe({ deltaX: 48, deltaY: 4, velocityX: 0.05, width: phone })).toBe('next');
    expect(decideSwipe({ deltaX: -48, deltaY: -4, velocityX: -0.05, width: phone })).toBe('previous');
  });

  test('gentle flick turns even when short', () => {
    expect(decideSwipe({ deltaX: 14, deltaY: 2, velocityX: 0.35, width: phone })).toBe('next');
    expect(decideSwipe({ deltaX: -14, deltaY: 2, velocityX: -0.35, width: phone })).toBe('previous');
  });

  test('slow drag below threshold cancels', () => {
    expect(decideSwipe({ deltaX: 18, deltaY: 2, velocityX: 0.08, width: phone })).toBeNull();
    expect(decideSwipe({ deltaX: -12, deltaY: 0, velocityX: -0.1, width: phone })).toBeNull();
  });

  test('vertical or diagonal drag never turns', () => {
    expect(decideSwipe({ deltaX: 60, deltaY: 90, velocityX: 0.6, width: phone })).toBeNull();
    expect(decideSwipe({ deltaX: 10, deltaY: 120, velocityX: 0.1, width: phone })).toBeNull();
  });

  test('flick velocity must match drag direction', () => {
    expect(decideSwipe({ deltaX: 14, deltaY: 0, velocityX: -0.5, width: phone })).toBeNull();
  });

  test('threshold clamps for narrow and wide readers', () => {
    expect(swipeDistanceThreshold(320)).toBeCloseTo(22.4);
    expect(swipeDistanceThreshold(phone)).toBeCloseTo(27.3);
    expect(swipeDistanceThreshold(1280)).toBe(36);
  });

  test('surface follows finger damped and capped', () => {
    expect(swipeSurfaceOffset(40)).toBe(22);
    expect(swipeSurfaceOffset(400)).toBe(72);
    expect(swipeSurfaceOffset(-400)).toBe(-72);
  });
});
