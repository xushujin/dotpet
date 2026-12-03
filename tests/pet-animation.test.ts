import { describe, it, expect } from 'vitest';
import { animationDelay, petMood } from '../src/pet-animation';

describe('animation respects attention and motion preferences', () => {
  const awake = { visible: true, reduced: false, sleeping: false, focused: false, eco: true };
  it('stops continuous drawing when invisible or reduced motion is enabled', () => {
    expect(animationDelay({ ...awake, visible: false })).toBeNull();
    expect(animationDelay({ ...awake, reduced: true })).toBeNull();
  });
  it('slows down resting pets and preserves the 15/30 fps choices for activity', () => {
    expect(animationDelay({ ...awake, sleeping: true })).toBe(250);
    expect(animationDelay({ ...awake, focused: true, eco: false })).toBe(250);
    expect(animationDelay(awake)).toBeCloseTo(1000 / 15);
    expect(animationDelay({ ...awake, eco: false })).toBeCloseTo(1000 / 30);
  });
  it('prioritizes rest and hunger before a lonely expression', () => {
    expect(petMood({ energy: 10, hunger: 10, happiness: 10 })).toBe('tired');
    expect(petMood({ energy: 50, hunger: 10, happiness: 10 })).toBe('hungry');
    expect(petMood({ energy: 50, hunger: 50, happiness: 10 })).toBe('lonely');
    expect(petMood({ energy: 50, hunger: 50, happiness: 80 })).toBe('content');
  });
});
