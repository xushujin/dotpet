import type { Accessory, Action, Palette, PetState } from './state';
import { seasideTime, type DayPhase } from './time';
import { animationDelay, petMood, type PetMood } from './pet-animation';

type Pose = 'idle' | 'walk' | 'feed' | 'pet' | 'play' | 'sleep' | 'focus';
const colors: Record<Palette, { body: string; light: string; dark: string; blush: string }> = {
  coral: { body: '#e78465', light: '#f6ad83', dark: '#bb5f48', blush: '#e96858' },
  sand: { body: '#d8b060', light: '#f4d48a', dark: '#a78046', blush: '#d8916c' },
  blue: { body: '#7e9fb7', light: '#aed0d6', dark: '#536f8d', blush: '#c48c98' },
};

export function drawCrab(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  palette: Palette,
  pose: Pose = 'idle',
  time = 0,
  appearance: { accessory?: Accessory; mood?: PetMood; look?: number } = {},
) {
  const c = colors[palette];
  const asleep = pose === 'sleep';
  const mood = appearance.mood ?? 'content';
  const resting = pose === 'idle' || pose === 'walk';
  const tired = resting && mood === 'tired';
  const happy = pose === 'pet';
  const look = resting && !tired ? Math.max(-1, Math.min(1, Math.round(appearance.look ?? 0))) : 0;
  const step = pose === 'walk' || pose === 'play' ? Math.floor(time * 5) % 2 : 0;
  const bob =
    pose === 'play'
      ? Math.round(Math.abs(Math.sin(time * 7)) * -5)
      : asleep || pose === 'focus'
        ? 0
        : pose === 'walk'
          ? -step
          : -Math.floor((time % 4) / 2);
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(scale, scale);
  const rect = (color: string, a: number, b: number, w: number, h: number) => {
    ctx.fillStyle = color;
    ctx.fillRect(a, b, w, h);
  };
  rect('#334b3720', -13, -1, 26, 3);
  rect('#334b3710', -17, 0, 34, 1);
  ctx.translate(0, bob);
  // Three jointed feet per side, with a two-frame sideways shuffle.
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    rect(c.dark, 10, -9, 6, 2);
    rect(c.body, 15, -8 + step, 3, 2);
    rect(c.dark, 10, -5, 5, 2);
    rect(c.body, 14, -3 + step, 4, 2);
    rect(c.dark, 7, -2, 4, 3);
    rect(c.body, 10 + step, 0, 4, 2);
    // Raised pincers are the pet's most expressive pixels.
    const wave = pose === 'idle' && mood === 'content' && time % 18 > 15 && side === 1;
    const lift =
      happy || pose === 'play'
        ? -3 - step
        : tired || asleep
          ? 5
          : wave
            ? -2 - (Math.floor(time * 3) % 2)
            : 0;
    ctx.translate(0, lift);
    rect(c.dark, 11, -13, 4, 3);
    rect(c.body, 14, -17, 3, 6);
    rect(c.dark, 14, -21, 8, 5);
    rect(c.body, 13, -22, 8, 5);
    rect(c.body, 13, -25, 3, 5);
    rect(c.light, 13, -25, 2, 3);
    rect(c.body, 19, -25 + step, 3, 5);
    rect(c.light, 19, -25 + step, 2, 2);
    ctx.restore();
  }
  rect(c.dark, -10, -16, 20, 14);
  rect(c.dark, -12, -13, 24, 9);
  rect(c.body, -11, -15, 22, 11);
  rect(c.body, -9, -17, 18, 13);
  rect(c.light, -8, -17, 16, 2);
  rect(c.light, -10, -15, 3, 3);
  rect(c.dark, -7, -21, 3, 6);
  rect(c.dark, 4, -21, 3, 6);
  if (asleep) {
    rect('#493e36', -8, -20, 5, 1);
    rect('#493e36', 3, -20, 5, 1);
  } else if (happy) {
    for (const eye of [-6, 5]) {
      rect('#493e36', eye - 1, -22, 3, 1);
      rect('#493e36', eye - 2, -21, 1, 2);
      rect('#493e36', eye + 2, -21, 1, 2);
    }
  } else {
    rect('#fff8e6', -8, -23, 5, 6);
    rect('#fff8e6', 3, -23, 5, 6);
    if (time % 6.8 > 6.62 && resting) {
      rect('#493e36', -7, -20, 3, 1);
      rect('#493e36', 4, -20, 3, 1);
    } else {
      rect('#403b32', -7 + look, tired ? -20 : -22, 3, tired ? 2 : 4);
      rect('#403b32', 4 + look, tired ? -20 : -22, 3, tired ? 2 : 4);
      if (tired) {
        rect(c.dark, -8, -23, 5, 3);
        rect(c.dark, 3, -23, 5, 3);
      } else {
        rect('#fff8e6', -7 + look, -22, 1, 1);
        rect('#fff8e6', 4 + look, -22, 1, 1);
      }
    }
  }
  rect(c.blush, -8, -11, 4, 2);
  rect(c.blush, 5, -11, 4, 2);
  if (resting && (mood === 'hungry' || mood === 'lonely')) {
    rect('#754a3d', -1, -9, 3, 1);
    if (mood === 'hungry') rect('#754a3d', 0, -10, 1, 3);
  } else {
    rect('#754a3d', -2, -10, 1, 2);
    rect('#754a3d', 2, -10, 1, 2);
    rect('#754a3d', -1, -8, 3, 1);
  }
  if (appearance.accessory === 'ribbon') {
    rect('#a84d47', -4, -5, 3, 4);
    rect('#a84d47', 2, -5, 3, 4);
    rect('#e7a089', -3, -4, 2, 1);
    rect('#e7a089', 3, -4, 1, 1);
    rect('#c96a5e', -1, -4, 3, 2);
  } else if (appearance.accessory === 'sprout') {
    rect('#6f8650', 0, -31, 2, 14);
    rect('#93b86a', -5, -32, 5, 3);
    rect('#759e52', -4, -29, 5, 2);
    rect('#acc77e', 2, -34, 5, 3);
    rect('#84a65b', 2, -31, 4, 2);
    rect('#c8da98', 3, -34, 3, 1);
  } else if (appearance.accessory === 'sailor') {
    rect('#d6d6be', -10, -27, 20, 3);
    rect('#fff3d7', -9, -28, 18, 2);
    rect('#efecd4', -7, -33, 14, 5);
    rect('#fff9df', -5, -34, 10, 2);
    rect('#607e89', -7, -29, 14, 2);
    rect('#72909a', -1, -33, 2, 3);
  }
  if (pose === 'feed') {
    rect('#467852', -3, -6, 7, 7);
    rect('#719b5b', -2, -5, 2, 5);
    rect('#c9ca79', 2, -4, 1, 2);
  }
  if (pose === 'focus') {
    rect('#54664c', -11, -2, 22, 4);
    rect('#f0e2b6', -10, -2, 9, 2);
    rect('#f5edcf', 1, -2, 9, 2);
  }
  ctx.restore();
}

function pixelHeart(ctx: CanvasRenderingContext2D, x: number, y: number, color = '#df795e') {
  ctx.fillStyle = color;
  ctx.fillRect(x + 1, y, 2, 1);
  ctx.fillRect(x + 4, y, 2, 1);
  ctx.fillRect(x, y + 1, 7, 2);
  ctx.fillRect(x + 1, y + 3, 5, 1);
  ctx.fillRect(x + 2, y + 4, 3, 1);
  ctx.fillRect(x + 3, y + 5, 1, 1);
}
function cloud(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  phase: DayPhase,
) {
  ctx.fillStyle = phase === 'night' ? '#3b5264' : phase === 'dusk' ? '#fff0d4' : '#f9fcf0';
  ctx.fillRect(x, y + 5, width, 5);
  ctx.fillRect(x + 4, y + 2, width - 8, 9);
  ctx.fillRect(x + 10, y, width - 20, 12);
  ctx.fillStyle = phase === 'night' ? '#344958' : phase === 'dusk' ? '#e8c6ab' : '#dfece1';
  ctx.fillRect(x + 4, y + 10, width - 8, 2);
}

function buildBeach(phase: DayPhase): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 228;
  const ctx = canvas.getContext('2d')!;
  const r = (color: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  r('#d9e9dd', 0, 0, 384, 228);
  r('#d5e7de', 0, 32, 384, 47);
  r('#cfe4d9', 0, 79, 384, 20);
  // The sun is stepped, so every piece belongs to the same pixel world.
  if (phase !== 'night') {
    r('#f6edbc', 300, 23, 22, 30);
    r('#f6edbc', 296, 27, 30, 22);
    r('#faf1ca', 303, 25, 15, 3);
  }
  r('#b8d1b5', 0, 88, 47, 14);
  r('#b8d1b5', 13, 83, 29, 8);
  r('#b8d1b5', 26, 78, 11, 8);
  r('#9dbd9e', 0, 92, 59, 11);
  r('#9dbd9e', 12, 88, 29, 6);
  r('#92bdb5', 0, 101, 384, 47);
  r('#9ac9bd', 0, 115, 384, 42);
  r('#a6d1bf', 0, 137, 384, 22);
  r('#c8dec7', 0, 151, 384, 16);
  r('#e7e6c4', 0, 160, 384, 68);
  // Irregular, layered shoreline.
  for (let x = 0; x < 384; x += 8) {
    const y = 153 + Math.round(Math.sin(x / 53) * 5) + Math.round(Math.sin(x / 19) * 2);
    r('#f2f0d5', x, y, 8, 6);
    r('#dddab2', x, y + 6, 8, 3);
    r('#e8e3bb', x, y + 9, 8, 74 - y + 153);
  }
  // Sand grains are deterministic; no expensive per-frame texture generation.
  let seed = 31;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 155; i++) {
    const x = Math.floor(rand() * 384);
    const y = 170 + Math.floor(rand() * 58);
    r(i % 3 ? '#d4cba1' : '#f6edcf', x, y, i % 4 === 0 ? 3 : 1, 1);
  }
  // The small wooden cabin sits on a green bank at the edge of the sea.
  r('#aebd80', 0, 155, 126, 9);
  r('#aebd80', 0, 163, 116, 16);
  r('#c2c48b', 0, 179, 96, 6);
  r('#8eaa73', 0, 151, 111, 8);
  r('#8eaa73', 13, 147, 81, 12);
  r('#aaa16f', 44, 156, 56, 5);
  r('#aa895c', 43, 109, 55, 47);
  r('#cca575', 45, 110, 51, 44);
  for (let x = 48; x < 95; x += 7) r('#b58d5f', x, 111, 1, 43);
  r('#7c8060', 38, 105, 66, 7);
  r('#7c8060', 43, 99, 55, 6);
  r('#7c8060', 48, 93, 46, 6);
  r('#92a374', 43, 103, 57, 3);
  r('#92a374', 48, 97, 46, 3);
  r('#a7b78a', 53, 91, 36, 6);
  r('#7c8060', 57, 86, 27, 5);
  r('#9aab7c', 58, 86, 25, 5);
  r('#6f7554', 74, 126, 15, 28);
  r('#8e8d61', 76, 128, 11, 26);
  r('#e8cd7f', 84, 139, 2, 2);
  r('#8b7651', 50, 123, 17, 17);
  r('#ece3b5', 52, 125, 13, 13);
  r('#bccdad', 53, 126, 11, 10);
  r('#f3e6ae', 58, 125, 2, 13);
  r('#f3e6ae', 52, 131, 13, 2);
  r('#b49161', 48, 140, 21, 3);
  r('#8b7651', 72, 154, 20, 3);
  r('#b8a275', 70, 157, 24, 3);
  r('#66885b', 96, 140, 11, 14);
  r('#7e9d67', 93, 143, 17, 8);
  r('#9cb378', 98, 139, 7, 3);
  r('#a17d58', 96, 153, 10, 6);
  r('#c2a06b', 94, 151, 14, 3);
  // Tiny mailbox, stepping stones, and a picnic mat.
  r('#877854', 119, 145, 3, 19);
  r('#b8785c', 113, 140, 15, 8);
  r('#d6966c', 115, 138, 11, 3);
  r('#5c6c4e', 115, 143, 10, 1);
  r('#d7b375', 127, 137, 2, 7);
  r('#c3b78d', 79, 165, 12, 3);
  r('#c3b78d', 91, 173, 12, 3);
  r('#c3b78d', 104, 181, 12, 3);
  r('#d7a882', 39, 183, 39, 15);
  r('#eee0b9', 39, 187, 39, 3);
  r('#eee0b9', 39, 194, 39, 2);
  r('#eee0b9', 45, 183, 3, 15);
  r('#eee0b9', 57, 183, 3, 15);
  r('#eee0b9', 69, 183, 3, 15);
  r('#9e9766', 49, 181, 10, 7);
  r('#c2b47b', 50, 179, 8, 5);
  r('#809167', 64, 186, 4, 4);
  // Striped parasol and its little empty chair.
  r('#a19b6d', 313, 138, 2, 46);
  r('#c6bd8e', 302, 184, 25, 2);
  for (let row = 0; row < 4; row++) {
    const width = 12 + row * 12;
    r('#d29d7c', 314 - width / 2, 124 + row * 4, width, 4);
    r('#f0dbb1', 310 - row * 2, 124 + row * 4, 8 + row * 4, 4);
  }
  r('#b78464', 290, 140, 48, 2);
  r('#e9c7a0', 309, 122, 10, 2);
  r('#9b9c71', 326, 169, 3, 20);
  r('#9b9c71', 309, 182, 3, 7);
  r('#efe1bc', 311, 174, 16, 7);
  r('#b4b180', 310, 181, 19, 3);
  // Foreground rocks, grass, flowers, and shells.
  r('#a4ae8e', 348, 194, 25, 14);
  r('#a4ae8e', 353, 189, 15, 5);
  r('#c0c5a6', 351, 193, 17, 5);
  r('#879878', 352, 206, 18, 3);
  r('#bec1a1', 369, 202, 10, 7);
  for (const [x, y] of [
    [11, 166],
    [22, 160],
    [7, 204],
    [18, 211],
    [369, 181],
    [378, 185],
    [335, 214],
  ]) {
    r('#86a06c', x, y - 6, 2, 7);
    r('#86a06c', x - 3, y - 4, 2, 4);
    r('#9cb179', x + 3, y - 5, 2, 5);
  }
  for (const [x, y] of [
    [24, 173],
    [34, 158],
    [102, 163],
  ]) {
    r('#f2e6ac', x, y, 5, 2);
    r('#f2e6ac', x + 1, y - 1, 3, 4);
    r('#d3b26c', x + 2, y, 1, 1);
  }
  for (const [x, y] of [
    [147, 196],
    [271, 204],
    [180, 172],
  ]) {
    r('#c99e82', x, y, 7, 3);
    r('#edc4a5', x + 1, y - 2, 5, 4);
    r('#fae3bd', x + 3, y - 2, 1, 3);
  }
  r('#c89873', 287, 179, 2, 7);
  r('#c89873', 284, 182, 8, 2);
  r('#c89873', 285, 180, 6, 5);
  // Recolor the static scene once when the local time changes, not every frame.
  if (phase !== 'day') {
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const y = Math.floor(i / 4 / canvas.width);
      const mix = phase === 'dusk' ? 0.7 : y < 101 ? 0.2 : y < 160 ? 0.28 : 0.38;
      const light = phase === 'dusk' ? [71, 43, 32] : y < 101 ? [10, 19, 36] : [10, 18, 26];
      for (let channel = 0; channel < 3; channel++)
        pixels.data[i + channel] = pixels.data[i + channel] * mix + light[channel];
    }
    ctx.putImageData(pixels, 0, 0);
  }
  if (phase === 'night') {
    ctx.fillStyle = '#eee3b3';
    ctx.beginPath();
    [
      [306, 23],
      [314, 23],
      [314, 26],
      [308, 26],
      [308, 38],
      [312, 38],
      [312, 42],
      [320, 42],
      [320, 46],
      [312, 46],
      [312, 48],
      [306, 48],
      [306, 44],
      [302, 44],
      [302, 28],
      [306, 28],
    ].forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fill();
    r('#ffe2a012', 43, 116, 30, 31);
    r('#ffe2a01a', 48, 121, 21, 22);
    r('#f3d68d', 52, 125, 13, 13);
    r('#f9e6aa', 53, 126, 11, 10);
    r('#a08b66', 58, 125, 2, 13);
    r('#a08b66', 52, 131, 13, 2);
  }
  return canvas;
}

export class PetScene {
  private ctx: CanvasRenderingContext2D;
  private beach?: HTMLCanvasElement;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private effectTimer: ReturnType<typeof setTimeout> | undefined;
  private observer: IntersectionObserver;
  private inView = true;
  private suppressed = false;
  private look = 0;
  private effect: { action: Action; until: number } | undefined;
  private running = true;
  private elapsed = 0;
  private lastTime = performance.now();
  private x = 210;
  private target = 210;
  private nextWalk = 6;
  private frameSeconds = 0;
  private phase = seasideTime().phase;
  private motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  private state: PetState;
  private onVisibility = () => this.restart();
  private onMotion = () => {
    this.look = 0;
    this.restart();
  };
  private onPointer = (event: PointerEvent) => {
    if (
      this.state.settings.reducedMotion ||
      this.motionQuery.matches ||
      this.state.sleeping ||
      event.pointerType === 'touch'
    )
      return;
    const point = this.canvasPoint(event.clientX, event.clientY);
    this.look = Math.max(-1, Math.min(1, (point.x - (this.mode === 'beach' ? this.x : 120)) / 35));
  };
  private onLeave = () => {
    this.look = 0;
  };
  constructor(
    private canvas: HTMLCanvasElement,
    state: PetState,
    private mode: 'beach' | 'desktop' = 'beach',
  ) {
    this.state = state;
    this.ctx = canvas.getContext('2d')!;
    canvas.width = mode === 'beach' ? 384 : 240;
    canvas.height = mode === 'beach' ? 228 : 145;
    if (mode === 'beach') this.beach = buildBeach(this.phase);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.motionQuery.addEventListener('change', this.onMotion);
    canvas.addEventListener('pointermove', this.onPointer, { passive: true });
    canvas.addEventListener('pointerleave', this.onLeave);
    this.observer = new IntersectionObserver(([entry]) => {
      const visible = entry.isIntersecting;
      if (visible !== this.inView) {
        this.inView = visible;
        this.restart();
      }
    });
    this.observer.observe(canvas);
    this.loop();
  }
  update(state: PetState) {
    const before = `${this.state.palette}:${this.state.accessory}:${this.state.sleeping}:${Boolean(this.state.focus.endAt)}:${this.state.settings.eco}:${this.state.settings.reducedMotion}:${petMood(this.state)}`;
    this.state = state;
    const after = `${state.palette}:${state.accessory}:${state.sleeping}:${Boolean(state.focus.endAt)}:${state.settings.eco}:${state.settings.reducedMotion}:${petMood(state)}`;
    const phase = seasideTime().phase;
    let changed = before !== after;
    if (phase !== this.phase) {
      this.phase = phase;
      if (this.mode === 'beach') this.beach = buildBeach(phase);
      changed = true;
    }
    if (changed) this.restart();
  }
  react(action: Action) {
    clearTimeout(this.effectTimer);
    this.effect = {
      action: action === 'sleep' && !this.state.sleeping ? 'pet' : action,
      until: performance.now() + 3300,
    };
    this.restart();
    this.effectTimer = setTimeout(() => {
      this.effect = undefined;
      this.restart();
    }, 3300);
  }
  setSuppressed(value: boolean) {
    if (this.suppressed === value) return;
    this.suppressed = value;
    this.restart();
  }
  private restart() {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.lastTime = performance.now();
    this.loop();
  }
  private canvasPoint(clientX: number, clientY: number) {
    const r = this.canvas.getBoundingClientRect();
    if (getComputedStyle(this.canvas).objectFit === 'cover') {
      const scale = Math.max(r.width / this.canvas.width, r.height / this.canvas.height);
      return {
        x: (clientX - r.left + (this.canvas.width * scale - r.width) / 2) / scale,
        y: (clientY - r.top + (this.canvas.height * scale - r.height) / 2) / scale,
      };
    }
    return {
      x: ((clientX - r.left) / r.width) * this.canvas.width,
      y: ((clientY - r.top) / r.height) * this.canvas.height,
    };
  }
  walkTo(clientX: number) {
    if (this.state.sleeping || this.state.focus.endAt || this.mode !== 'beach') return;
    this.target = Math.max(150, Math.min(274, this.canvasPoint(clientX, 0).x));
    this.nextWalk = this.elapsed + 12;
  }
  isPetAt(clientX: number, clientY: number) {
    const { x, y } = this.canvasPoint(clientX, clientY);
    return this.mode === 'desktop'
      ? x > 50 && x < 190 && y > 25 && y < 140
      : Math.abs(x - this.x) < 45 && y > 135 && y < 198;
  }
  private loop() {
    clearTimeout(this.timer);
    this.timer = undefined;
    if (!this.running || document.hidden || !this.inView || this.suppressed) return;
    const now = performance.now();
    this.frameSeconds = Math.min(0.5, (now - this.lastTime) / 1000);
    this.elapsed += this.frameSeconds;
    this.lastTime = now;
    this.draw();
    const delay = animationDelay({
      visible: true,
      reduced: this.state.settings.reducedMotion || this.motionQuery.matches,
      sleeping: this.state.sleeping,
      focused: Boolean(this.state.focus.endAt) && !this.effect,
      eco: this.state.settings.eco,
    });
    if (delay !== null) this.timer = setTimeout(() => this.loop(), delay);
  }
  private draw() {
    const { ctx, state } = this;
    const reduced = state.settings.reducedMotion || this.motionQuery.matches;
    const time = reduced ? 0 : this.elapsed;
    const activeEffect =
      this.effect && this.effect.until > performance.now() ? this.effect.action : undefined;
    const pose: Pose = state.sleeping
      ? 'sleep'
      : (activeEffect ?? (state.focus.endAt ? 'focus' : 'idle'));
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (this.mode === 'beach') {
      ctx.drawImage(this.beach!, 0, 0);
      if (this.phase === 'night') {
        for (let i = 0; i < 19; i++) {
          const x = (i * 67 + 27) % 380;
          const y = 15 + ((i * 29) % 68);
          ctx.globalAlpha = 0.5 + Math.sin(time * 0.7 + i) * 0.22;
          ctx.fillStyle = '#f5eac9';
          ctx.fillRect(x, y, 2, 1);
          if (i % 5 === 0) ctx.fillRect(x, y - 1, 1, 3);
        }
        ctx.globalAlpha = 1;
      }
      cloud(ctx, 61 + Math.floor(Math.sin(time / 40) * 9), 36, 40, this.phase);
      cloud(ctx, 185 + Math.floor(Math.sin(time / 50) * 7), 57, 30, this.phase);
      cloud(ctx, 342 + Math.floor(Math.sin(time / 30) * 6), 67, 33, this.phase);
      ctx.fillStyle =
        this.phase === 'night' ? '#8aa29d' : this.phase === 'dusk' ? '#e3d7b7' : '#d6e8d3';
      for (let i = 0; i < 12; i++) {
        const x = Math.round((i * 47 + Math.sin(time / 3 + i) * 4) % 384);
        ctx.fillRect(x, 107 + ((i * 11) % 40), 6 + (i % 3) * 7, 1);
      }
      ctx.fillStyle = this.phase === 'night' ? '#455e6b' : '#769a8b';
      for (const [x, y] of [
        [246, 76],
        [256, 72],
      ]) {
        const flap = Math.floor(time * 2) % 2;
        ctx.fillRect(x, y, 2, 1);
        ctx.fillRect(x - 2, y - flap, 2, 1);
        ctx.fillRect(x + 2, y - flap, 2, 1);
      }
      if (!reduced && pose === 'idle' && petMood(state) !== 'tired') {
        if (time > this.nextWalk) {
          this.target = 165 + Math.random() * 100;
          this.nextWalk = time + 9 + Math.random() * 6;
        }
        const movement = this.frameSeconds * 8;
        this.x += Math.max(-movement, Math.min(movement, this.target - this.x));
      }
      drawCrab(
        ctx,
        this.x,
        193,
        2,
        state.palette,
        pose === 'idle' &&
          !reduced &&
          petMood(state) !== 'tired' &&
          Math.abs(this.x - this.target) > 0.5
          ? 'walk'
          : pose,
        time,
        { accessory: state.accessory, mood: petMood(state), look: reduced ? 0 : this.look },
      );
      if (state.sleeping) {
        ctx.fillStyle = '#42595724';
        ctx.fillRect(0, 0, 384, 228);
      }
      this.drawEffect(this.x, 142, pose, time);
    } else {
      drawCrab(ctx, 120, 131, 3, state.palette, pose, time, {
        accessory: state.accessory,
        mood: petMood(state),
        look: reduced ? 0 : this.look,
      });
      this.drawEffect(120, 43, pose, time);
    }
  }
  private drawEffect(x: number, y: number, pose: Pose, time: number) {
    const { ctx } = this;
    if (pose === 'pet') {
      pixelHeart(ctx, Math.round(x - 18), Math.round(y - 12 + Math.sin(time * 3) * 3));
      pixelHeart(ctx, Math.round(x + 12), Math.round(y - 20 - Math.sin(time * 3) * 3), '#ebad89');
    } else if (pose === 'sleep') {
      ctx.fillStyle = '#607664';
      ctx.font = '9px Silkscreen, monospace';
      ctx.fillText('z', x + 18, y + Math.round(Math.sin(time * 2) * 2));
      ctx.fillText('z', x + 26, y - 10);
    } else if (pose === 'play') {
      const bx = Math.round(x + 32 + Math.sin(time * 5) * 17);
      const by = Math.round(y + 28 - Math.abs(Math.sin(time * 5)) * 20);
      ctx.fillStyle = '#e7a36d';
      ctx.fillRect(bx - 5, by - 7, 10, 14);
      ctx.fillRect(bx - 7, by - 5, 14, 10);
      ctx.fillStyle = '#f5e4ad';
      ctx.fillRect(bx - 1, by - 7, 3, 14);
      ctx.fillRect(bx - 7, by - 1, 14, 3);
    } else if (pose === 'feed') {
      ctx.fillStyle = '#718c54';
      ctx.fillRect(x + 26, y + 12, 2, 2);
      ctx.fillRect(x - 25, y + 16, 2, 1);
    }
  }
  destroy() {
    this.running = false;
    clearTimeout(this.timer);
    clearTimeout(this.effectTimer);
    this.observer.disconnect();
    this.motionQuery.removeEventListener('change', this.onMotion);
    this.canvas.removeEventListener('pointermove', this.onPointer);
    this.canvas.removeEventListener('pointerleave', this.onLeave);
    document.removeEventListener('visibilitychange', this.onVisibility);
  }
}

export function paintPortrait(
  canvas: HTMLCanvasElement,
  palette: Palette,
  sleeping = false,
  accessory: Accessory = 'none',
) {
  const appearance = `${palette}:${sleeping}:${accessory}`;
  if (canvas.dataset.appearance === appearance) return;
  canvas.dataset.appearance = appearance;
  canvas.width = 112;
  canvas.height = 88;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  drawCrab(ctx, 56, 72, 2, palette, sleeping ? 'sleep' : 'idle', 0, { accessory });
}
