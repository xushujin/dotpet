import type { PetState } from './state';

export type PetMood = 'content' | 'tired' | 'hungry' | 'lonely';
export function petMood(state: Pick<PetState, 'energy' | 'hunger' | 'happiness'>): PetMood {
  if (state.energy < 25) return 'tired';
  if (state.hunger < 30) return 'hungry';
  if (state.happiness < 40) return 'lonely';
  return 'content';
}

export function animationDelay(options: {
  visible: boolean;
  reduced: boolean;
  sleeping: boolean;
  focused: boolean;
  eco: boolean;
}): number | null {
  if (!options.visible || options.reduced) return null;
  if (options.sleeping || options.focused) return 250;
  return 1000 / (options.eco ? 15 : 30);
}
