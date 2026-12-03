import { describe, expect, it } from 'vitest';
import {
  advancePet,
  careForPet,
  createPet,
  levelOf,
  levelProgress,
  localDate,
  parseSave,
  careAvailability,
  accessories,
  dressPet,
  canWearAccessory,
} from '../src/state';
import { daysTogether, seasideTime } from '../src/time';

const now = new Date('2026-12-02T12:00:00+08:00').getTime();

describe('gentle, timestamp-based care', () => {
  it('matches elapsed time whether the app remained open or was closed', () => {
    const initial = createPet(now);
    const once = advancePet(initial, now + 3_600_000);
    let frequent = initial;
    for (let i = 1; i <= 60; i++) frequent = advancePet(frequent, now + i * 60_000);
    expect(frequent.hunger).toBeCloseTo(once.hunger);
    expect(frequent.energy).toBeCloseTo(once.energy);
    expect(once.hunger).toBe(73);
    expect(initial.hunger).toBe(76);
  });

  it('caps absence penalties and handles clocks moving backwards', () => {
    const initial = createPet(now);
    const afterMonth = advancePet(initial, now + 30 * 86_400_000);
    expect(afterMonth.hunger).toBe(40);
    expect(afterMonth.energy).toBe(58);
    expect(afterMonth.xp).toBe(initial.xp);
    const backwards = advancePet(initial, now - 600_000);
    expect(backwards.hunger).toBe(initial.hunger);
    expect(backwards.energy).toBe(initial.energy);
  });

  it('recovers energy during sleep and rejects care until awakened', () => {
    const initial = createPet(now);
    initial.energy = 10;
    const sleeping = careForPet(initial, 'sleep', now).state;
    const rested = advancePet(sleeping, now + 3_600_000);
    expect(rested.energy).toBe(38);
    expect(careForPet(rested, 'feed', now + 3_600_001).ok).toBe(false);
    expect(careForPet(rested, 'sleep', now + 3_600_002).state.sleeping).toBe(false);
  });
});

describe('care economy and progression', () => {
  it('responds to repeated pets without duplicating rewards or extending cooldowns', () => {
    const first = careForPet(createPet(now), 'pet', now);
    const repeated = careForPet(first.state, 'pet', now + 500);
    expect(repeated.ok).toBe(true);
    expect(repeated.effect).toBe('pet');
    expect(repeated.reward).toBeUndefined();
    expect(repeated.state.xp).toBe(first.state.xp);
    expect(repeated.state.shells).toBe(first.state.shells);
    expect(repeated.state.totals.pet).toBe(1);
    expect(careAvailability(repeated.state, 'pet', now + 1000).cooldownSeconds).toBe(4);
    expect(careForPet(repeated.state, 'pet', now + 5000).state.xp).toBe(10);
  });

  it('charges for food, applies cooldowns, and does not reward rejected actions', () => {
    const first = careForPet(createPet(now), 'feed', now);
    expect(first.ok).toBe(true);
    expect(first.state.shells).toBe(21);
    expect(first.state.hunger).toBe(98);
    const second = careForPet(first.state, 'feed', now + 100);
    expect(second.ok).toBe(false);
    expect(second.state.xp).toBe(8);
    expect(second.state.totals.feed).toBe(1);
    first.state.shells = 0;
    first.state.hunger = 50;
    expect(careForPet(first.state, 'feed', now + 15_000).ok).toBe(false);
  });

  it('rewards the daily wishes exactly once and resets them on a new local day', () => {
    let s = createPet(now);
    for (const action of ['feed', 'pet', 'play'] as const) s = careForPet(s, action, now).state;
    expect(s.daily.claimed).toBe(true);
    expect(s.shells).toBe(37);
    s = careForPet(s, 'pet', now + 6_000).state;
    expect(s.shells).toBe(38);
    const tomorrow = advancePet(s, now + 86_400_000);
    expect(tomorrow.daily).toEqual({
      date: localDate(now + 86_400_000),
      feed: 0,
      pet: 0,
      play: 0,
      claimed: false,
    });
    expect(tomorrow.totals.pet).toBe(2);
  });

  it('prevents play when exhausted without spending energy or granting shells', () => {
    const s = createPet(now);
    s.energy = 5;
    const result = careForPet(s, 'play', now);
    expect(result.ok).toBe(false);
    expect(result.state.energy).toBe(5);
    expect(result.state.shells).toBe(s.shells);
    expect(result.state.xp).toBe(0);
  });

  it('records milestones once and keeps growth progress inside its level', () => {
    let s = createPet(now);
    for (let i = 0; i < 10; i++) s = careForPet(s, 'pet', now + i * 6_000).state;
    expect(s.xp).toBe(50);
    expect(levelOf(s.xp)).toBe(2);
    expect(levelProgress(s.xp)).toEqual({ current: 10, needed: 120, percent: (10 / 120) * 100 });
    expect(s.journal.filter((e) => e.kind === 'care')).toHaveLength(1);
    expect(s.journal.filter((e) => e.kind === 'growth')).toHaveLength(1);
  });
});

describe('local day details', () => {
  it('counts a new calendar day at midnight, including months and years', () => {
    expect(
      daysTogether(new Date(2026, 11, 31, 23, 59).getTime(), new Date(2027, 0, 1, 0, 1).getTime()),
    ).toBe(2);
    expect(daysTogether(now, now - 1000)).toBe(1);
  });
  it('changes the seaside at dawn, sunset, and night', () => {
    const at = (hour: number) => new Date(2026, 11, 2, hour).getTime();
    expect(seasideTime(at(5)).phase).toBe('night');
    expect(seasideTime(at(6)).phase).toBe('day');
    expect(seasideTime(at(17)).phase).toBe('dusk');
    expect(seasideTime(at(20)).phase).toBe('night');
  });
});

describe('untrusted saves', () => {
  it('loads old saves without losing progress and adds an empty outfit', () => {
    const original = { ...careForPet(createPet(now), 'play', now).state };
    const legacy: Partial<typeof original> = { ...original };
    delete legacy.accessory;
    expect(parseSave(JSON.stringify(legacy))).toEqual(original);
  });

  it('rejects unknown outfits and removes outfits that the imported level has not unlocked', () => {
    expect(() => parseSave(JSON.stringify({ ...createPet(now), accessory: '<script>' }))).toThrow();
    const imported = parseSave(JSON.stringify({ ...createPet(now), accessory: 'sailor' }));
    expect(imported.accessory).toBe('none');
    expect(imported.shells).toBe(24);
  });
  it('round-trips a complete pet', () => {
    const pet = careForPet(createPet(now), 'play', now).state;
    expect(parseSave(JSON.stringify(pet))).toEqual(pet);
  });

  it.each([
    '{}',
    'null',
    '[]',
    '{broken',
    JSON.stringify({ ...createPet(now), hunger: -5 }),
    JSON.stringify({ ...createPet(now), energy: 150 }),
    JSON.stringify({ ...createPet(now), palette: 'unknown' }),
    JSON.stringify({ ...createPet(now), journal: [{ text: '<script>' }] }),
    JSON.stringify({ ...createPet(now), settings: { eco: 'true' } }),
    JSON.stringify({ ...createPet(now), focus: { minutes: 1, startedAt: null, endAt: null } }),
    JSON.stringify({ ...createPet(now), focus: { minutes: 25, startedAt: null, endAt: now } }),
    JSON.stringify({ ...createPet(now), focus: { minutes: 25, startedAt: now, endAt: now - 1 } }),
  ])('rejects incomplete or malformed saves (%#)', (raw) => {
    expect(() => parseSave(raw)).toThrow();
  });
});

describe('growing into little outfits', () => {
  it('equips and removes the starter ribbon without spending currency or changing care', () => {
    const state = createPet(now);
    const original = structuredClone(state);
    expect(dressPet(state, 'ribbon')).toBe(true);
    expect(state).toEqual({ ...original, accessory: 'ribbon' });
    expect(dressPet(state, 'none')).toBe(true);
    expect(state).toEqual(original);
  });
  it('unlocks gifts at level boundaries, and rejects a locked selection without mutation', () => {
    const state = createPet(now);
    expect(accessories.filter((item) => canWearAccessory(state, item.id))).toHaveLength(2);
    expect(dressPet(state, 'sprout')).toBe(false);
    expect(state.accessory).toBe('none');
    state.xp = 39;
    expect(canWearAccessory(state, 'sprout')).toBe(false);
    state.xp = 40;
    expect(dressPet(state, 'sprout')).toBe(true);
    expect(dressPet(state, 'sailor')).toBe(false);
    expect(state.accessory).toBe('sprout');
    state.xp = 160;
    expect(dressPet(state, 'sailor')).toBe(true);
    expect(parseSave(JSON.stringify(state)).accessory).toBe('sailor');
  });
});
