export const SAVE_KEY = 'dotpet.save.v1';
export const BACKUP_KEY = 'dotpet.backup.v1';
export const DAMAGED_KEY = 'dotpet.damaged.v1';
export type Palette = 'coral' | 'sand' | 'blue';
export type Accessory = 'none' | 'ribbon' | 'sprout' | 'sailor';
export type Action = 'feed' | 'pet' | 'play' | 'sleep';
export type JournalEntry = {
  id: string;
  at: number;
  text: string;
  kind: 'arrival' | 'care' | 'growth' | 'focus';
};
export interface PetState {
  version: 1;
  name: string;
  createdAt: number;
  updatedAt: number;
  hunger: number;
  happiness: number;
  energy: number;
  affection: number;
  xp: number;
  shells: number;
  sleeping: boolean;
  palette: Palette;
  accessory: Accessory;
  totals: { feed: number; pet: number; play: number; focus: number };
  daily: { date: string; feed: number; pet: number; play: number; claimed: boolean };
  cooldowns: { feed: number; pet: number; play: number };
  settings: { sound: boolean; reducedMotion: boolean; eco: boolean; alwaysOnTop: boolean };
  focus: { endAt: number | null; startedAt: number | null; minutes: number };
  journal: JournalEntry[];
}

export const palettes: { id: Palette; name: string; color: string; description: string }[] = [
  { id: 'coral', name: '珊瑚小蟹', color: '#df795e', description: '把落日的颜色，悄悄穿在身上。' },
  {
    id: 'sand',
    name: '奶油小蟹',
    color: '#d5ac5e',
    description: '软乎乎的沙滩色，暖洋洋的好脾气。',
  },
  {
    id: 'blue',
    name: '蓝莓小蟹',
    color: '#789bb5',
    description: '从浅蓝色的海浪里，带来一点清凉。',
  },
];

export const accessories: { id: Accessory; name: string; level: number; description: string }[] = [
  { id: 'none', name: '原来的可爱', level: 1, description: '两只小钳子，就是最好的装扮。' },
  { id: 'ribbon', name: '小红领结', level: 1, description: '认真打扮一下，今天要见你。' },
  { id: 'sprout', name: '头顶小芽', level: 2, description: '和你在一起，快乐会发芽。' },
  { id: 'sailor', name: '小水手帽', level: 3, description: '下一段小冒险，也想和你一起。' },
];

export function canWearAccessory(state: PetState, accessory: Accessory): boolean {
  const item = accessories.find((item) => item.id === accessory);
  return Boolean(item && levelOf(state.xp) >= item.level);
}

export function dressPet(state: PetState, accessory: Accessory): boolean {
  if (!canWearAccessory(state, accessory)) return false;
  state.accessory = accessory;
  return true;
}

export function localDate(now = Date.now()): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const clamp = (value: number) => Math.max(0, Math.min(100, value));
export function levelOf(xp: number): number {
  return Math.floor(Math.sqrt(xp / 40)) + 1;
}
export function levelProgress(xp: number): { current: number; needed: number; percent: number } {
  const level = levelOf(xp);
  const base = 40 * (level - 1) ** 2;
  const needed = 40 * level ** 2 - base;
  return { current: xp - base, needed, percent: ((xp - base) / needed) * 100 };
}
export function createPet(now = Date.now()): PetState {
  return {
    version: 1,
    name: '小满',
    createdAt: now,
    updatedAt: now,
    hunger: 76,
    happiness: 88,
    energy: 82,
    affection: 0,
    xp: 0,
    shells: 24,
    sleeping: false,
    palette: 'coral',
    accessory: 'none',
    totals: { feed: 0, pet: 0, play: 0, focus: 0 },
    daily: { date: localDate(now), feed: 0, pet: 0, play: 0, claimed: false },
    cooldowns: { feed: 0, pet: 0, play: 0 },
    settings: { sound: false, reducedMotion: false, eco: true, alwaysOnTop: true },
    focus: { endAt: null, startedAt: null, minutes: 25 },
    journal: [
      {
        id: `arrival-${now}`,
        at: now,
        text: '一只小螃蟹搬进了海边小屋。我们的故事，从今天开始。',
        kind: 'arrival',
      },
    ],
  };
}

// Timestamp-based care keeps the same pace with closed, hidden, or multiple windows.
// Absence is capped at 12 hours; this little companion never dies or loses levels.
export function advancePet(input: PetState, now = Date.now()): PetState {
  const state = structuredClone(input);
  const hours = Math.min(12, Math.max(0, now - state.updatedAt) / 3_600_000);
  state.hunger = clamp(state.hunger - hours * (state.sleeping ? 1.5 : 3));
  state.happiness = clamp(state.happiness - hours * (state.sleeping ? 0.5 : 2));
  state.energy = clamp(state.energy + hours * (state.sleeping ? 28 : -2));
  state.updatedAt = Math.max(now, state.updatedAt);
  if (state.daily.date !== localDate(now)) {
    state.daily = { date: localDate(now), feed: 0, pet: 0, play: 0, claimed: false };
  }
  return state;
}

function addEntry(state: PetState, text: string, kind: JournalEntry['kind'], now: number) {
  state.journal.unshift({ id: `${kind}-${now}-${state.journal.length}`, at: now, text, kind });
  state.journal = state.journal.slice(0, 80);
}
export function careAvailability(state: PetState, action: Action, now = Date.now()) {
  const cooldownSeconds =
    action === 'sleep'
      ? 0
      : Math.min(
          action === 'pet' ? 5 : 12,
          Math.max(
            0,
            Math.ceil(
              ((action === 'pet' ? 5_000 : 12_000) - (now - state.cooldowns[action])) / 1000,
            ),
          ),
        );
  const blocked =
    state.sleeping && action !== 'sleep'
      ? '先叫醒小家伙'
      : action === 'feed' && state.hunger > 95
        ? '肚子圆滚滚啦'
        : action === 'feed' && state.shells < 3
          ? '需要 3 枚贝壳'
          : action === 'play' && state.energy < 12
            ? '先睡一会儿吧'
            : action !== 'pet' && cooldownSeconds
              ? `再等 ${cooldownSeconds} 秒`
              : '';
  const detail =
    action === 'sleep'
      ? state.sleeping
        ? '睡饱就一起出发'
        : '精力慢慢恢复'
      : action === 'feed'
        ? '3 贝壳 · +8 XP'
        : action === 'play'
          ? '12 精力 · +3 贝壳'
          : cooldownSeconds
            ? '摸摸不用等'
            : '+1 贝壳 · +5 XP';
  return { blocked, cooldownSeconds, detail };
}
export type ActionResult = {
  state: PetState;
  ok: boolean;
  message: string;
  effect?: Action;
  reward?: { xp: number; shells: number; level: number | null; daily: boolean };
};
export function careForPet(input: PetState, action: Action, now = Date.now()): ActionResult {
  const state = advancePet(input, now);
  if (action === 'sleep') {
    state.sleeping = !state.sleeping;
    return {
      state,
      ok: true,
      message: state.sleeping ? '晚安，梦里也有一片小海。' : '睡饱啦！今天也请多多关照。',
      effect: action,
    };
  }
  if (state.sleeping) return { state, ok: false, message: '小家伙正在做梦，先轻轻叫醒它吧。' };
  const remaining = careAvailability(state, action, now).cooldownSeconds;
  // Affection is always welcome. Only progression rewards have a cooldown.
  if (action === 'pet' && remaining > 0)
    return { state, ok: true, message: '嘿嘿，再靠近你一点。', effect: 'pet' };
  if (remaining > 0)
    return { state, ok: false, message: `让小家伙缓一缓，${remaining} 秒后再来吧。` };
  if (action === 'feed' && state.shells < 3)
    return { state, ok: false, message: '海苔需要 3 枚贝壳，摸摸或玩耍可以收集贝壳哦。' };
  if (action === 'feed' && state.hunger > 95)
    return { state, ok: false, message: '肚子已经圆滚滚啦，留点海苔下次吃。' };
  if (action === 'play' && state.energy < 12)
    return { state, ok: false, message: '小钳子有点累了，让它睡一觉补充精力吧。' };
  const previousLevel = levelOf(state.xp);
  const previousXp = state.xp;
  const previousShells = state.shells;
  const wasClaimed = state.daily.claimed;
  state.cooldowns[action] = now;
  state.totals[action] += 1;
  state.daily[action] += 1;
  state.affection = clamp(state.affection + (action === 'play' ? 3 : 2));
  let message: string;
  if (action === 'feed') {
    state.hunger = clamp(state.hunger + 22);
    state.happiness = clamp(state.happiness + 4);
    state.shells -= 3;
    state.xp += 8;
    message = '咔嚓咔嚓，海苔是世界上最好吃的东西！';
  } else if (action === 'pet') {
    state.happiness = clamp(state.happiness + 12);
    state.xp += 5;
    state.shells += 1;
    message = ['嘿嘿，再摸一下嘛。', '把小钳子放在你的手心里。', '今天的快乐，有你的一份。'][
      state.totals.pet % 3
    ];
  } else {
    state.happiness = clamp(state.happiness + 18);
    state.energy = clamp(state.energy - 12);
    state.hunger = clamp(state.hunger - 5);
    state.xp += 12;
    state.shells += 3;
    message = '接住啦！一只很有运动天赋的小螃蟹。';
  }
  if (state.totals[action] === 1) {
    const first = {
      feed: '第一次一起吃饭。它把最后一片海苔，留给了你。',
      pet: '第一次摸摸。原来小螃蟹也会害羞呀。',
      play: '第一次玩皮球。小钳子接得可稳了！',
    };
    addEntry(state, first[action], 'care', now);
  }
  if (levelOf(state.xp) > previousLevel)
    addEntry(state, `长到 Lv.${levelOf(state.xp)} 啦！小小的陪伴，也在慢慢长大。`, 'growth', now);
  if (!state.daily.claimed && state.daily.feed > 0 && state.daily.pet > 0 && state.daily.play > 0) {
    state.daily.claimed = true;
    state.shells += 12;
    message += ' 今日心愿达成，收到了 12 枚贝壳！';
  }
  return {
    state,
    ok: true,
    message,
    effect: action,
    reward: {
      xp: state.xp - previousXp,
      shells: state.shells - previousShells,
      level: levelOf(state.xp) > previousLevel ? levelOf(state.xp) : null,
      daily: !wasClaimed && state.daily.claimed,
    },
  };
}

// Validate imported data and local saves rather than trusting a type assertion.
export function parseSave(text: string): PetState {
  const s = JSON.parse(text);
  const object = (x: unknown): x is Record<string, unknown> =>
    typeof x === 'object' && x !== null && !Array.isArray(x);
  const number = (x: unknown, max = 1e12) =>
    typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= max;
  const timestamp = (x: unknown) => number(x, 8.64e15);
  if (
    !object(s) ||
    s.version !== 1 ||
    typeof s.name !== 'string' ||
    !s.name.trim() ||
    [...s.name].length > 12 ||
    !timestamp(s.createdAt) ||
    !timestamp(s.updatedAt)
  )
    throw new Error('存档格式不正确');
  for (const key of ['hunger', 'happiness', 'energy', 'affection'])
    if (!number(s[key], 100)) throw new Error('状态数值不正确');
  if (
    !number(s.xp) ||
    !number(s.shells) ||
    typeof s.sleeping !== 'boolean' ||
    !palettes.some((p) => p.id === s.palette)
  )
    throw new Error('宠物信息不正确');
  // Version 0.1.0/0.1.1 saves have no outfit. Keep all their care and memories.
  if (s.accessory === undefined) s.accessory = 'none';
  if (!accessories.some((item) => item.id === s.accessory)) throw new Error('配饰信息不正确');
  if (!canWearAccessory(s as unknown as PetState, s.accessory as Accessory)) s.accessory = 'none';
  if (
    !object(s.totals) ||
    !object(s.daily) ||
    !object(s.cooldowns) ||
    !object(s.settings) ||
    !object(s.focus)
  )
    throw new Error('存档缺少信息');
  for (const key of ['feed', 'pet', 'play'])
    if (!number(s.totals[key]) || !number(s.daily[key]) || !timestamp(s.cooldowns[key]))
      throw new Error('互动信息不正确');
  if (
    !number(s.totals.focus) ||
    typeof s.daily.date !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(s.daily.date) ||
    typeof s.daily.claimed !== 'boolean'
  )
    throw new Error('每日信息不正确');
  for (const key of ['sound', 'reducedMotion', 'eco', 'alwaysOnTop'])
    if (typeof s.settings[key] !== 'boolean') throw new Error('设置不正确');
  if (
    !(s.focus.endAt === null || timestamp(s.focus.endAt)) ||
    !(s.focus.startedAt === null || timestamp(s.focus.startedAt)) ||
    ![15, 25, 45].includes(s.focus.minutes as number) ||
    (s.focus.endAt === null) !== (s.focus.startedAt === null)
  )
    throw new Error('专注信息不正确');
  if (
    s.focus.endAt !== null &&
    s.focus.startedAt !== null &&
    Math.abs(Number(s.focus.endAt) - Number(s.focus.startedAt) - Number(s.focus.minutes) * 60_000) >
      1_000
  )
    throw new Error('专注时长不正确');
  if (
    !Array.isArray(s.journal) ||
    s.journal.length > 80 ||
    !s.journal.every(
      (e) =>
        object(e) &&
        typeof e.id === 'string' &&
        e.id.length < 150 &&
        timestamp(e.at) &&
        typeof e.text === 'string' &&
        e.text.length < 500 &&
        ['arrival', 'care', 'growth', 'focus'].includes(e.kind as string),
    )
  )
    throw new Error('日记信息不正确');
  return s as unknown as PetState;
}

export class PetStore {
  private state = createPet();
  private listeners = new Set<() => void>();
  private queue: Promise<unknown> = Promise.resolve();
  private unsaved = false;
  private corrupt = false;
  storageProblem = false;
  recovered = false;
  damagedRaw: string | null = null;
  readonly ready: Promise<void>;

  constructor() {
    this.ready = this.serialize(() => {
      this.read();
      if (!this.storageProblem) this.save(this.snapshot());
    });
    window.addEventListener('storage', (event) => {
      if (event.key === SAVE_KEY || event.key === null) {
        void this.serialize(() => {
          this.read();
          this.notify();
        });
      }
    });
  }
  // Web Locks cover both tabs and the two native WebViews. The local queue also
  // keeps this window's mutations ordered on older engines without Web Locks.
  private serialize<T>(operation: () => T): Promise<T> {
    const run = () =>
      navigator.locks ? navigator.locks.request(SAVE_KEY, operation) : Promise.resolve(operation());
    const next = this.queue.then(run, run);
    this.queue = next.catch(() => {});
    return next;
  }
  private read() {
    // A failed write must not let the old disk value erase this session's care.
    if (this.unsaved) return;
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      try {
        this.state = parseSave(raw);
        this.storageProblem = false;
      } catch {
        this.damagedRaw = raw;
        try {
          localStorage.setItem(DAMAGED_KEY, raw);
        } catch {
          /* Keep the original in memory too. */
        }
        const backup = localStorage.getItem(BACKUP_KEY);
        try {
          if (!backup) throw new Error('No backup');
          this.state = parseSave(backup);
          this.recovered = true;
          this.save(this.state);
        } catch {
          // Keep the original on disk until the user explicitly imports a save.
          this.corrupt = true;
          this.unsaved = true;
          this.storageProblem = true;
        }
      }
    } catch {
      this.storageProblem = true;
      this.unsaved = true;
    }
  }
  snapshot(now = Date.now()) {
    return advancePet(this.state, now);
  }
  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  private notify() {
    this.listeners.forEach((listener) => listener());
  }
  update(fn: (state: PetState) => void) {
    return this.serialize(() => {
      this.read();
      const state = this.snapshot();
      fn(state);
      this.save(state);
    });
  }
  private save(state: PetState) {
    this.state = state;
    this.unsaved = true;
    try {
      if (this.corrupt) throw new Error('Original save preserved');
      const next = JSON.stringify(state);
      const previous = localStorage.getItem(SAVE_KEY);
      try {
        if (previous) parseSave(previous);
        localStorage.setItem(BACKUP_KEY, previous ?? next);
      } catch {
        /* Saving current care takes priority if backup space is unavailable. */
      }
      localStorage.setItem(SAVE_KEY, next);
      this.unsaved = false;
      this.storageProblem = false;
    } catch {
      this.storageProblem = true;
    }
    this.notify();
  }
  act(action: Action): Promise<ActionResult> {
    return this.serialize(() => {
      this.read();
      const result = careForPet(this.state, action);
      if (result.ok && (action === 'sleep' || result.reward)) this.save(result.state);
      return result;
    });
  }
  completeFocus(now = Date.now()): Promise<boolean> {
    if (this.state.focus.endAt === null || this.state.focus.endAt > now)
      return Promise.resolve(false);
    return this.serialize(() => {
      this.read();
      const state = this.snapshot(now);
      if (state.focus.endAt === null || state.focus.endAt > now) return false;
      const minutes = state.focus.minutes;
      const previousLevel = levelOf(state.xp);
      state.totals.focus += minutes;
      state.shells += 8;
      state.xp += 15;
      state.focus = { endAt: null, startedAt: null, minutes };
      addEntry(state, `安静地陪你专注了 ${minutes} 分钟。认真生活的你，闪闪发光。`, 'focus', now);
      if (levelOf(state.xp) > previousLevel)
        addEntry(
          state,
          `长到 Lv.${levelOf(state.xp)} 啦！小小的陪伴，也在慢慢长大。`,
          'growth',
          now,
        );
      this.save(state);
      return true;
    });
  }
  import(text: string) {
    const parsed = parseSave(text);
    return this.serialize(() => {
      this.corrupt = false;
      this.recovered = false;
      this.save(advancePet(parsed));
    });
  }
  export() {
    return JSON.stringify(this.snapshot(), null, 2);
  }
}
