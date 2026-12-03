import '@fontsource/dm-sans/latin-400.css';
import '@fontsource/dm-sans/latin-500.css';
import '@fontsource/dm-sans/latin-600.css';
import '@fontsource/dm-sans/latin-700.css';
import '@fontsource/silkscreen/latin-400.css';
import './style.css';
import {
  PetStore,
  palettes,
  levelOf,
  levelProgress,
  parseSave,
  careAvailability,
  accessories,
  canWearAccessory,
  dressPet,
  type Accessory,
  type Action,
  type PetState,
  type Palette,
} from './state';
import { icon } from './icons';
import { version as appVersion } from '../package.json';
import { seasideTime, daysTogether, formatCountdown } from './time';
import { PetScene, paintPortrait } from './scene';
import { chime } from './audio';
import {
  nativeDesktop,
  petWindow,
  showPet,
  showHome,
  hidePet,
  dragPet,
  pinPet,
  exportNativeSave,
  recoverPet,
  quitApp,
} from './desktop';

const app = document.querySelector<HTMLDivElement>('#app')!;
const store = new PetStore();
type Page = 'home' | 'collection' | 'journal' | 'settings';
let page: Page = 'home';
let scene: PetScene | undefined;
let preview: PetScene | undefined;
let toastTimer: ReturnType<typeof setTimeout> | undefined;
let rewardTimer: ReturnType<typeof setTimeout> | undefined;
let modalTrigger: HTMLElement | null = null;
let focusCompleted = false;
let lastChime = 0;
let bubbleTimer: ReturnType<typeof setTimeout> | undefined;
const $ = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector);
const escape = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
const text = (selector: string, content: string) => {
  const node = $(selector);
  if (node && node.textContent !== content) node.textContent = content;
};
const titles: Record<Page, string> = {
  home: '我的小屋',
  collection: '宠物图鉴',
  journal: '成长日记',
  settings: '偏好设置',
};

function toast(message: string) {
  const node = $('#toast');
  if (!node) return;
  node.textContent = message;
  node.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove('visible'), 4300);
}
function speak(message: string) {
  const node = $('#pet-bubble');
  if (!node) return;
  node.textContent = message;
  node.classList.add('speaking');
  clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(() => {
    node.classList.remove('speaking');
    text('#pet-bubble', restingMessage(store.snapshot()));
  }, 5000);
}
function restingMessage(s: PetState) {
  return s.sleeping
    ? '呼噜…梦里有好多小贝壳。'
    : s.focus.endAt
      ? '你认真忙，我乖乖陪着。'
      : s.hunger < 30
        ? '好像闻到了海苔的香味…'
        : s.energy < 25
          ? '想躺在沙滩上，眯一小会儿。'
          : s.happiness < 40
            ? '小钳子空着呢，想要一个摸摸。'
            : seasideTime().greeting;
}
async function act(action: Action) {
  const result = await store.act(action);
  if (result.ok) {
    scene?.react(action);
    preview?.react(action);
    if (result.state.settings.sound && performance.now() - lastChime > 600) {
      chime(action);
      lastChime = performance.now();
    }
    speak(result.message);
  }
  if (!result.ok) speak(result.message);
  text('#care-announcement', result.message);
  if (result.reward) {
    const { xp, shells, level, daily } = result.reward;
    const reward = $('#care-reward');
    if (reward) {
      reward.textContent = [
        level ? `长到 Lv.${level} 啦！` : '',
        `+${xp} XP`,
        `${shells > 0 ? '+' : ''}${shells} 贝壳`,
        daily ? '今日心愿达成' : '',
      ]
        .filter(Boolean)
        .join(' · ');
      reward.classList.add('visible');
      clearTimeout(rewardTimer);
      rewardTimer = setTimeout(() => reward.classList.remove('visible'), 3000);
    }
    if (level || daily)
      toast(
        level
          ? `长到 Lv.${level} 啦！${accessories.find((item) => item.level === level && level > 1) ? `衣橱里多了「${accessories.find((item) => item.level === level)!.name}」，去试试吧。` : '又和你靠近了一点。'}`
          : '今日心愿达成，12 枚贝壳已经收好。',
      );
  }
}
function actions(compact = false) {
  const names = { feed: '喂食', pet: '摸摸', play: '玩耍', sleep: '睡觉' };
  const symbols = { feed: 'leaf', pet: 'heart', play: 'ball', sleep: 'moon' };
  return `<div class="care-actions ${compact ? 'compact' : ''}" aria-label="照顾小螃蟹">${(['feed', 'pet', 'play', 'sleep'] as const).map((action, index) => `<button class="care-button ${action}" data-action="${action}" aria-label="${names[action]}">${icon(symbols[action])}<span><span class="action-name">${names[action]}</span><small class="action-detail"></small></span><kbd>${index + 1}</kbd><span class="cooldown-label" aria-hidden="true"></span></button>`).join('')}</div>`;
}

function refreshActions(s = store.snapshot()) {
  document.querySelectorAll<HTMLButtonElement>('[data-action]').forEach((button) => {
    const action = button.dataset.action as Action;
    const { blocked, cooldownSeconds, detail } = careAvailability(s, action);
    button.disabled = s.sleeping && action !== 'sleep';
    button.setAttribute('aria-disabled', String(Boolean(blocked)));
    const name =
      action === 'sleep' && s.sleeping
        ? '叫醒'
        : { feed: '喂食', pet: '摸摸', play: '玩耍', sleep: '睡觉' }[action];
    button.setAttribute('aria-label', name);
    button.title = `${name} · ${blocked || detail}${action === 'pet' ? '，随时可以摸摸，成长奖励间隔 5 秒' : ''}`;
    const detailNode = button.querySelector('.action-detail');
    const caption = blocked || detail;
    if (detailNode && detailNode.textContent !== caption) detailNode.textContent = caption;
    const nameNode = button.querySelector('.action-name');
    if (nameNode && nameNode.textContent !== name) nameNode.textContent = name;
    const countdown = button.querySelector('.cooldown-label');
    const counter = cooldownSeconds && !s.sleeping ? `${cooldownSeconds}s` : '';
    if (countdown && countdown.textContent !== counter) countdown.textContent = counter;
    button.classList.toggle('cooling', cooldownSeconds > 0 && !s.sleeping);
    button.style.setProperty(
      '--recovery',
      `${(1 - cooldownSeconds / (action === 'pet' ? 5 : 12)) * 100}%`,
    );
    if (action === 'sleep') button.setAttribute('aria-pressed', String(s.sleeping));
    if (action === 'sleep' && button.dataset.sleeping !== String(s.sleeping)) {
      button.dataset.sleeping = String(s.sleeping);
      const symbol = button.querySelector('.icon');
      if (symbol) symbol.outerHTML = icon(s.sleeping ? 'sun' : 'moon');
    }
  });
}

function shell() {
  app.innerHTML = `<div class="app-shell">
    <aside class="sidebar">
      <a class="brand" href="#home" aria-label="Dotpet 我的小屋"><span class="brand-mark"><img src="/favicon.svg" alt="" /></span><span>dotpet<span class="brand-dot">.</span><small>小小陪伴，点点快乐</small></span></a>
      <div class="nav-caption">MY LITTLE CORNER</div>
      <nav class="main-nav" aria-label="主导航">
        <a href="#home" data-page="home">${icon('home')}<span>我的小屋</span><span class="nav-live"></span></a>
        <a href="#collection" data-page="collection">${icon('paw')}<span>宠物图鉴</span><span class="nav-count">01</span></a>
        <a href="#journal" data-page="journal">${icon('book')}<span>成长日记</span></a>
      </nav>
      <div class="sidebar-rule"></div>
      <div class="nav-caption">A LITTLE EVERYDAY</div>
      <nav class="main-nav secondary-nav" aria-label="工具">
        <button data-command="focus">${icon('coffee')}<span>陪你专注</span><span class="small-dot"></span></button>
        <a href="#settings" data-page="settings">${icon('settings')}<span>偏好设置</span></a>
      </nav>
      <div class="sidebar-bottom"><div class="little-note"><div class="note-stamp">${icon('sun')}<span>A SLOW LITTLE LIFE</span></div><p>世界很大，<br>有个小家伙在等你。</p><div class="note-ground"><canvas id="sidebar-crab" aria-label="像素小螃蟹"></canvas><span class="grass">⌁</span></div></div>
      <div class="version"><span><i></i> 离线也能好好陪伴</span><span>v${appVersion}</span></div></div>
    </aside>
    <div class="workspace"><header class="topbar"><div class="breadcrumb"><span class="desktop-label">你的像素小天地</span><span class="breadcrumb-slash">/</span><strong id="page-title">我的小屋</strong></div><div class="topbar-tools"><span class="saved-label" id="saved-label">${icon('check')}已在本机保存</span><div class="shell-wallet" title="照顾宠物、完成心愿和专注可以获得贝壳">${icon('shell')}<span id="shell-count">24</span><span class="wallet-label">贝壳</span></div><button class="avatar-button" data-command="name" aria-label="给小螃蟹改名"><img src="/favicon.svg" alt="" /></button></div></header>
    <div id="storage-notice" class="storage-notice" role="status" hidden></div><main id="page-content"></main><footer class="page-footer"><span>一点像素，一点陪伴。</span><span>MADE FOR YOUR EVERYDAY ${icon('heart')}</span></footer></div>
  </div><div id="toast" class="toast" role="status" aria-live="polite"></div><div id="care-announcement" class="sr-only" role="status" aria-live="polite"></div><dialog id="modal" aria-labelledby="modal-title"></dialog><input id="import-file" type="file" accept="application/json,.json" hidden />`;
  renderPage();
}

function renderPage() {
  clearTimeout(bubbleTimer);
  clearTimeout(rewardTimer);
  scene?.destroy();
  scene = undefined;
  const content = $('#page-content')!;
  document.querySelectorAll('[data-page]').forEach((el) => {
    const active = (el as HTMLElement).dataset.page === page;
    el.classList.toggle('active', active);
    if (active) el.setAttribute('aria-current', 'page');
    else el.removeAttribute('aria-current');
  });
  text('#page-title', titles[page]);
  if (page === 'home') content.innerHTML = homePage();
  else if (page === 'collection') content.innerHTML = collectionPage();
  else if (page === 'journal') content.innerHTML = journalPage();
  else content.innerHTML = settingsPage();
  refresh();
  const canvas = $<HTMLCanvasElement>('#beach-canvas');
  if (canvas) {
    scene = new PetScene(canvas, store.snapshot());
    if ($<HTMLDialogElement>('#modal')?.open) scene.setSuppressed(true);
    canvas.addEventListener('click', (event) => {
      if (scene?.isPetAt(event.clientX, event.clientY)) act('pet');
      else scene?.walkTo(event.clientX);
    });
    canvas.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        act('pet');
      }
    });
  }
  paintPortraits();
}

function homePage() {
  return `<section class="page-intro"><div><div class="eyebrow"><span class="tiny-sun">✳</span> A LITTLE FRIEND, A LITTLE JOY</div><h1 id="greeting-title">平凡的一天，也有小小的陪伴。</h1><p><span data-pet-name></span>已经把小钳子擦干净，准备好和你一起度过今天了。</p></div><button class="button primary desktop-button" data-command="desktop">${icon('monitor')} 放到桌面 <span>↗</span></button></section>
  <div class="home-grid"><section class="habitat-card" aria-labelledby="habitat-title"><div class="card-heading"><div><span class="live-dot"></span><h2 id="habitat-title">海边的小屋</h2><span class="english-label">SEASIDE COTTAGE</span></div><span class="weather" id="scene-weather">${icon('sun')} 晴 · 微风刚刚好</span></div>
    <div class="scene-wrap"><canvas id="beach-canvas" tabindex="0" role="button" aria-label="点击小螃蟹摸摸它，点击沙滩让它走过去；按回车摸摸"></canvas><span class="scene-day">DAY <b data-days>01</b><span>和你在一起</span></span><div class="scene-bubble" id="pet-bubble">今天也想和你待在一起。</div><div class="care-reward" id="care-reward" aria-hidden="true"></div><div class="scene-caption" id="scene-caption">慢慢来，我们还有一整个下午。</div><button class="scene-sound icon-button" data-command="sound" aria-label="开启互动音效">${icon('mute')}</button></div>
    <div class="interaction-panel"><div class="interaction-heading"><span>把一点点时间，分给小家伙</span><span>点击小蟹也可以摸摸 ${icon('heart')}</span></div>${actions()}<div class="interaction-hint"><span class="key-hint">1 — 4</span> 快捷互动 <span class="hint-dot">·</span> 点击沙滩，让小蟹走向你</div></div>
  </section>
  <aside class="pet-column"><section class="profile-card" aria-labelledby="pet-title"><div class="profile-top"><span class="section-label">MY LITTLE FRIEND</span><span class="status-badge" id="mood-label">心情超好</span></div><div class="pet-identity"><div class="portrait-circle"><canvas data-portrait="current"></canvas><span class="portrait-spark">✦</span></div><div><div class="pet-name-row"><h2 id="pet-title" data-pet-name></h2><button class="icon-button edit-name" data-command="name" aria-label="修改宠物名字">${icon('edit')}</button></div><p><span id="palette-name">珊瑚小蟹</span><span class="identity-dot">·</span><span id="life-stage">幼年期</span></p><div class="level-tag">Lv.<span id="level-number">1</span> <span>小小探险家</span></div></div></div>
    <div class="xp-line"><span>下一点成长</span><span id="xp-text">0 / 40 XP</span></div><div class="xp-track"><i id="xp-bar"></i></div><div class="profile-divider"></div>
    <div class="needs">${meter('hunger', '饱食度', 'leaf')}${meter('happiness', '心情值', 'heart')}${meter('energy', '精力值', 'bolt')}</div>
    <div class="affection-line">${icon('heart')}<span>亲密度 <strong id="affection-number">0</strong></span><span id="affection-label">初次见面，请多关照</span></div><button class="wardrobe-link" data-command="wardrobe">${icon('outfit')}<span>小蟹衣橱<small id="outfit-name"></small></span>${icon('chevron')}</button>
  </section><section class="wishes-card"><div class="wishes-title"><h2>今日小心愿</h2><span id="wishes-count">0 / 3</span></div><p>小小的日常，大大的满足。</p><div class="wish-list" id="wish-list"></div><div class="wishes-reward">${icon('shell')}<span id="wish-reward">全部完成，收集 <strong>12</strong> 枚贝壳</span>${icon('spark')}</div></section></aside>
  <section class="focus-card"><div class="focus-illustration">${icon('coffee')}<span>z z</span><div class="coffee-line"></div></div><div class="focus-copy"><span class="section-label">IN GOOD COMPANY</span><h2>你专心，我陪你。</h2><p id="focus-description">留一段安静的时间，让小蟹陪你一起完成。</p></div><button class="button focus-button" data-command="focus">${icon('play')}<span id="focus-button-label">开始专注</span></button></section>
  <section class="memory-card"><div class="memory-heading"><span class="section-label">LITTLE MOMENTS</span><a href="#journal" aria-label="查看成长日记">${icon('arrow')}</a></div><h2>我们的第 <span data-days>1</span> 天</h2><p id="latest-memory">一只小螃蟹搬进了海边小屋。</p><span class="memory-stamp">${icon('heart')} 把小小的幸福，慢慢存起来</span></section>
  </div>`;
}
function meter(key: string, label: string, symbol: string) {
  return `<div class="need ${key}"><div class="need-label">${icon(symbol)}<span>${label}</span><span class="need-number" id="${key}-value">0<span>/ 100</span></span></div><div class="need-track" role="meter" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" id="${key}-meter"><i id="${key}-bar"></i></div></div>`;
}
function collectionPage() {
  const state = store.snapshot();
  return `<section class="page-intro"><div><div class="eyebrow">MEET YOUR LITTLE FRIEND</div><h1>每一只，都有自己的可爱。</h1><p>先从一只小螃蟹开始，一起把平凡日子过得有趣。</p></div><span class="outline-badge">01 种宠物 · 03 种颜色</span></section>
  <section class="collection-feature"><div class="collection-art"><canvas data-portrait="current"></canvas><span>THE LITTLE CRAB</span><div class="art-corner">NO. 001</div></div><div class="collection-story"><span class="section-label">海边来的新朋友</span><h2>个头很小，<br>喜欢你的心很大。</h2><p>喜欢海苔，喜欢晒太阳，也喜欢在你忙碌时安静地待在一旁。两只小钳子，总有一只想牵住你。</p><div class="trait-tags"><span>慢热但黏人</span><span>横着走的快乐</span><span>海苔鉴赏家</span></div><div class="collection-fact">${icon('heart')} 已陪伴你 <strong data-days>1</strong> 天，小故事还在继续。</div></div></section>
  <div class="subsection-heading"><div><h2>给今天，换一种颜色</h2><p>同一个小家伙，三种好心情。颜色可以随时免费切换。</p></div></div><div class="palette-grid">${palettes.map((p) => `<button class="palette-card ${state.palette === p.id ? 'selected' : ''}" data-palette="${p.id}" aria-pressed="${state.palette === p.id}"><span class="palette-preview ${p.id}"><canvas data-portrait="${p.id}"></canvas><span class="selected-check">${icon('check')}</span></span><span class="palette-info"><strong>${p.name}</strong><span>${p.description}</span><small>${state.palette === p.id ? '正在陪伴你' : '换上这个颜色'} ${icon('arrow')}</small></span></button>`).join('')}</div>
  <section class="wardrobe-section"><div class="subsection-heading"><div><h2>陪你长大，也陪你打扮</h2><p>每一点成长，都有看得见的小惊喜。</p></div></div>${wardrobeContents()}</section><div class="coming-note">${icon('paw')}<div><strong>更多小伙伴，会慢慢来到这里。</strong><p>目前可领养小螃蟹。其他物种还在设计中。</p></div><span>TO BE CONTINUED…</span></div>`;
}
function journalPage() {
  const s = store.snapshot();
  return `<section class="page-intro"><div><div class="eyebrow">OUR TINY, HAPPY MEMORIES</div><h1>长大一点，靠近一点。</h1><p>不必记住每一个日子，总有些小瞬间值得留下。</p></div><button class="button secondary" data-command="export">${icon('download')} 备份回忆</button></section><div class="journal-stats"><div><span class="section-label">DAYS TOGETHER</span><strong><span data-days>1</span><small>天的陪伴</small></strong></div><div><span class="section-label">LITTLE INTERACTIONS</span><strong>${s.totals.feed + s.totals.pet + s.totals.play}<small>次温柔互动</small></strong></div><div><span class="section-label">TIME WELL SPENT</span><strong>${s.totals.focus}<small>分钟一起专注</small></strong></div></div><div class="journal-layout"><section class="journal-timeline" aria-label="成长记录">${s.journal.map((entry, i) => `<article class="journal-entry"><div class="timeline-icon ${entry.kind}">${icon(entry.kind === 'arrival' ? 'home' : entry.kind === 'growth' ? 'spark' : entry.kind === 'focus' ? 'coffee' : 'heart')}</div><div><time datetime="${new Date(entry.at).toISOString()}">${new Date(entry.at).toLocaleString('zh-CN', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })}${i === 0 ? '<span>最近的一点幸福</span>' : ''}</time><h2>${{ arrival: '初次见面，往后请多关照', care: '平凡生活里的小确幸', growth: '又长大了一点点', focus: '安静的陪伴，也很有力量' }[entry.kind]}</h2><p>${escape(entry.text)}</p></div></article>`).join('')}</section><aside class="journal-letter"><span class="section-label">A NOTE FROM YOUR FRIEND</span><canvas data-portrait="current"></canvas><h2>谢谢你，<br>让我成为你的日常。</h2><p>我没有很厉害的超能力，<br>但可以陪你发呆，<br>陪你认真，<br>陪你度过每一个普通的今天。</p><span class="letter-sign">你的小螃蟹 · <span data-pet-name></span></span></aside></div>`;
}
function settingsPage() {
  const s = store.snapshot();
  return `<section class="page-intro"><div><div class="eyebrow">JUST THE WAY YOU LIKE IT</div><h1>舒服的陪伴，由你决定。</h1><p>少一点打扰，多一点恰到好处。</p></div></section><div class="settings-layout"><section class="settings-panel"><div class="settings-heading"><h2>陪伴的方式</h2><p>每个小习惯，都值得被照顾。</p></div>${setting('sound', '互动音效', '摸摸、喂食时，听见一小段轻柔的像素音符。', s.settings.sound, 'sound')}${setting('eco', '省电模式', '让陪伴更省电。睡觉与专注时减慢动画，窗口隐藏或画面滚出视野时暂停绘制。', s.settings.eco, 'leaf')}${setting('reducedMotion', '减少动态效果', '让小蟹安静待着，停下走动和目光跟随。摸摸它时仍会给你一个回应。', s.settings.reducedMotion, 'moon')}${setting('alwaysOnTop', '桌宠始终置顶', '在桌面模式下，让小家伙陪在其他窗口上方。', s.settings.alwaysOnTop, 'pin')}<div class="setting-row"><div class="setting-icon">${icon('edit')}</div><div class="setting-copy"><h3>小家伙的名字</h3><p>现在叫 <span data-pet-name></span>，名字最多 12 个字。</p></div><button class="button small secondary" data-command="name">改个名字</button></div></section>
  <section class="settings-panel save-panel"><div class="settings-heading"><h2>把回忆好好收起来</h2><p>状态保存在这台设备上，不需要注册，也不需要联网。</p></div><div class="save-illustration">${icon('book')}<span>YOUR LITTLE STORY,<br>SAFE WITH YOU.</span></div><p class="save-description">每次照顾都会自动保存，并保留上一份备份。换电脑前，记得把这些小回忆导出带走。</p><div class="save-buttons"><button class="button secondary" data-command="export">${icon('download')} 导出存档</button><button class="button secondary" data-command="import">${icon('upload')} 导入存档</button></div><div class="local-note">${icon('check')} 本地保存 · 自动保留上一份备份</div></section></div><div class="desktop-help"><div>${icon('monitor')}<span><strong>小蟹藏到哪里了？</strong><small>换了显示器，或者不小心拖远了，都可以叫它回来。</small></span></div><button class="button secondary small" data-command="recover">把小蟹叫回来 ${icon('arrow')}</button>${nativeDesktop ? '<button class="quit-button" data-command="quit">退出 Dotpet</button>' : ''}</div><div class="about-note"><img src="/favicon.svg" alt=""/><div><strong>dotpet. <span>v${appVersion}</span></strong><p>一只小螃蟹，和一段慢慢长大的陪伴。</p></div><span>WINDOWS · UBUNTU · macOS</span></div>`;
}
function setting(
  key: string,
  title: string,
  description: string,
  checked: boolean,
  symbol: string,
) {
  return `<label class="setting-row"><span class="setting-icon">${icon(symbol)}</span><span class="setting-copy"><span class="setting-title">${title}</span><span class="setting-description">${description}</span></span><input class="toggle" type="checkbox" data-setting="${key}" ${checked ? 'checked' : ''} aria-label="${title}" /></label>`;
}

function paintPortraits() {
  const s = store.snapshot();
  document
    .querySelectorAll<HTMLCanvasElement>('[data-portrait]')
    .forEach((canvas) =>
      paintPortrait(
        canvas,
        canvas.dataset.portrait === 'current' ? s.palette : (canvas.dataset.portrait as Palette),
        s.sleeping,
        s.accessory,
      ),
    );
  const side = $<HTMLCanvasElement>('#sidebar-crab');
  if (side) paintPortrait(side, s.palette, false, s.accessory);
  document.querySelectorAll<HTMLCanvasElement>('[data-outfit-preview]').forEach((canvas) => {
    paintPortrait(canvas, s.palette, false, canvas.dataset.outfitPreview as Accessory);
  });
}

function wardrobeContents() {
  return `<div class="wardrobe-heading"><span class="section-label">A LITTLE MORE YOU</span><span class="wardrobe-count" id="wardrobe-count"></span></div>
    <div class="wardrobe-grid">${accessories.map((item) => `<button class="outfit-card" data-accessory="${item.id}" aria-label="${item.name}" aria-pressed="false"><span class="outfit-preview"><canvas data-outfit-preview="${item.id}" aria-hidden="true"></canvas><span class="outfit-mark" aria-hidden="true"></span></span><strong>${item.name}</strong><span class="outfit-description">${item.description}</span><span class="outfit-status"></span></button>`).join('')}</div>
    <p class="wardrobe-note">${icon('heart')} 只要一起慢慢长大，礼物就会来。配饰不消耗贝壳。</p>`;
}

function refreshWardrobe(s: PetState) {
  text(
    '#wardrobe-count',
    `${accessories.filter((item) => canWearAccessory(s, item.id)).length} / ${accessories.length} 已解锁`,
  );
  const current = accessories.find((item) => item.id === s.accessory)!;
  text('#outfit-name', current.name);
  document.querySelectorAll<HTMLButtonElement>('[data-accessory]').forEach((button) => {
    const item = accessories.find((item) => item.id === button.dataset.accessory)!;
    const unlocked = canWearAccessory(s, item.id);
    const selected = s.accessory === item.id;
    button.disabled = !unlocked;
    button.classList.toggle('selected', selected);
    button.classList.toggle('locked', !unlocked);
    button.setAttribute('aria-pressed', String(selected));
    button.title = unlocked ? item.description : `成长到 Lv.${item.level} 解锁，不需要花贝壳。`;
    const status = button.querySelector('.outfit-status')!;
    const label = selected
      ? '正在佩戴'
      : unlocked
        ? item.id === 'none'
          ? '摘下配饰'
          : '给小蟹戴上'
        : `Lv.${item.level} 解锁 · 还差 ${40 * (item.level - 1) ** 2 - s.xp} XP`;
    if (status.textContent !== label) status.textContent = label;
    const mark = button.querySelector('.outfit-mark')!;
    const symbol = selected ? 'check' : unlocked ? '' : 'lock';
    if (mark.getAttribute('data-icon') !== symbol) {
      mark.setAttribute('data-icon', symbol);
      mark.innerHTML = symbol ? icon(symbol) : '';
    }
  });
}
function refresh() {
  const s = store.snapshot();
  scene?.update(s);
  preview?.update(s);
  refreshWardrobe(s);
  document.querySelectorAll<HTMLInputElement>('[data-setting]').forEach((input) => {
    input.checked = s.settings[input.dataset.setting as keyof PetState['settings']];
  });
  document.querySelectorAll<HTMLElement>('[data-palette]').forEach((button) => {
    const selected = button.dataset.palette === s.palette;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
    const label = button.querySelector('small');
    if (label) label.innerHTML = `${selected ? '正在陪伴你' : '换上这个颜色'} ${icon('arrow')}`;
  });
  document.documentElement.classList.toggle('reduced-motion', s.settings.reducedMotion);
  const pin = $('.widget-pin');
  if (pin) {
    pin.setAttribute('aria-pressed', String(s.settings.alwaysOnTop));
    pin.setAttribute('aria-label', s.settings.alwaysOnTop ? '取消桌宠置顶' : '置顶桌宠');
  }
  document.querySelectorAll('[data-pet-name]').forEach((node) => {
    node.textContent = s.name;
  });
  document.querySelectorAll('[data-days]').forEach((node) => {
    node.textContent = String(daysTogether(s.createdAt)).padStart(2, '0');
  });
  text('#shell-count', String(s.shells));
  text('#palette-name', palettes.find((p) => p.id === s.palette)!.name);
  text('#level-number', String(levelOf(s.xp)));
  text('#life-stage', levelOf(s.xp) < 3 ? '幼年期' : levelOf(s.xp) < 6 ? '成长期' : '成熟期');
  text('#affection-number', String(Math.round(s.affection)));
  text(
    '#affection-label',
    s.affection < 20
      ? '初次见面，请多关照'
      : s.affection < 50
        ? '是熟悉又喜欢的你'
        : s.affection < 80
          ? '已经离不开你啦'
          : '你是我最好的朋友',
  );
  text(
    '#mood-label',
    s.sleeping
      ? '做着好梦'
      : s.energy < 25
        ? '有点困困'
        : s.hunger < 30
          ? '肚子饿啦'
          : s.happiness > 70
            ? '心情超好'
            : '想要抱抱',
  );
  const xp = levelProgress(s.xp);
  text('#xp-text', `${xp.current} / ${xp.needed} XP`);
  if ($('#xp-bar')) $('#xp-bar')!.style.width = `${xp.percent}%`;
  for (const key of ['hunger', 'happiness', 'energy'] as const) {
    if ($(`#${key}-value`))
      $(`#${key}-value`)!.innerHTML = `${Math.round(s[key])}<span>/ 100</span>`;
    if ($(`#${key}-bar`)) $(`#${key}-bar`)!.style.width = `${s[key]}%`;
    $(`#${key}-meter`)?.setAttribute('aria-valuenow', String(Math.round(s[key])));
  }
  const completed = [s.daily.feed, s.daily.pet, s.daily.play].filter((n) => n > 0).length;
  text('#wishes-count', `${completed} / 3`);
  if ($('#wish-list'))
    $('#wish-list')!.innerHTML = (['feed', 'pet', 'play'] as const)
      .map(
        (key, i) =>
          `<div class="wish ${s.daily[key] ? 'done' : ''}"><span class="wish-check">${s.daily[key] ? icon('check') : ''}</span><span>${['一起吃一顿好吃的', '给小家伙一个摸摸', '留一点时间玩耍'][i]}</span><small>${s.daily[key] ? '1' : '0'} / 1</small></div>`,
      )
      .join('');
  if (s.daily.claimed) text('#wish-reward', '今日心愿已完成 · 12 枚贝壳已收好');
  else if ($('#wish-reward'))
    $('#wish-reward')!.innerHTML = '全部完成，收集 <strong>12</strong> 枚贝壳';
  text('#latest-memory', s.journal[0]?.text ?? '今天也有新的小故事。');
  refreshActions(s);
  document.querySelectorAll('[data-command="sound"]').forEach((button) => {
    button.innerHTML = icon(s.settings.sound ? 'sound' : 'mute');
    button.setAttribute('aria-label', s.settings.sound ? '关闭互动音效' : '开启互动音效');
    button.setAttribute('aria-pressed', String(s.settings.sound));
  });
  if (!$('#pet-bubble')?.classList.contains('speaking')) text('#pet-bubble', restingMessage(s));
  if ($('#saved-label'))
    $('#saved-label')!.innerHTML =
      `${icon(store.storageProblem ? 'bolt' : 'check')}${store.storageProblem ? '存储不可用，请导出备份' : '已在本机保存'}`;
  const ambience = seasideTime();
  $('.scene-wrap')?.setAttribute('data-phase', ambience.phase);
  document.documentElement.dataset.phase = ambience.phase;
  text('#greeting-title', ambience.heading);
  text('#scene-caption', ambience.caption);
  const weather = $('#scene-weather');
  if (weather && weather.dataset.phase !== ambience.label) {
    weather.innerHTML = `${icon(ambience.icon)} ${ambience.label}`;
    weather.dataset.phase = ambience.label;
  }
  const notice = $('#storage-notice');
  if (notice) {
    notice.hidden = !store.storageProblem && !store.recovered;
    notice.textContent = store.storageProblem
      ? '本机存档暂时无法写入，原有数据已保留。请到偏好设置导出当前进度。'
      : '已从自动备份恢复小家伙的进度，原来的损坏数据也已保留。';
  }
  paintPortraits();
  updateClock();
}

function updateClock() {
  const s = store.snapshot();
  const remaining = s.focus.endAt
    ? Math.max(0, Math.ceil((s.focus.endAt - Date.now()) / 1000))
    : s.focus.minutes * 60;
  const formatted = formatCountdown(remaining);
  text('#focus-button-label', s.focus.endAt ? formatted : '开始专注');
  text(
    '#focus-description',
    s.focus.endAt
      ? `${s.name}正在安静地陪着你。完成后一起收集 8 枚贝壳。`
      : '留一段安静的时间，让小蟹陪你一起完成。',
  );
  text('#focus-countdown', !s.focus.endAt && focusCompleted ? '完成啦' : formatted);
  text('#widget-focus-time', formatted);
  const widgetFocus = $('#widget-focus');
  if (widgetFocus) widgetFocus.hidden = !s.focus.endAt;
  const progress = $('#focus-progress');
  if (progress) {
    const percent = s.focus.endAt
      ? Math.min(100, 100 - (remaining / (s.focus.minutes * 60)) * 100)
      : focusCompleted
        ? 100
        : 0;
    progress.style.width = `${percent}%`;
  }
  const title = s.focus.endAt
    ? `${formatted} · ${s.name}陪你专注 · Dotpet`
    : petWindow
      ? 'Dotpet · 小螃蟹'
      : 'Dotpet · 小小陪伴，点点快乐';
  if (document.title !== title) document.title = title;
  text(
    '#focus-modal-status',
    s.focus.endAt
      ? '专注进行中。慢慢来，一次只做一件事。'
      : focusCompleted
        ? '8 枚贝壳已收好。喝口水，伸个懒腰吧。'
        : '选择一段时间，给手头的事，也给自己。',
  );
  const start = $<HTMLButtonElement>('#focus-start');
  if (start) start.hidden = s.focus.endAt !== null;
  const cancel = $<HTMLButtonElement>('#focus-cancel');
  if (cancel) cancel.hidden = s.focus.endAt === null;
  document.querySelectorAll<HTMLButtonElement>('[data-minutes]').forEach((button) => {
    button.disabled = s.focus.endAt !== null;
    button.classList.toggle('selected', Number(button.dataset.minutes) === s.focus.minutes);
    button.setAttribute('aria-pressed', String(Number(button.dataset.minutes) === s.focus.minutes));
  });
}

function openModal(body: string, className = '') {
  scene?.setSuppressed(true);
  preview?.destroy();
  preview = undefined;
  const modal = $<HTMLDialogElement>('#modal')!;
  modal.className = className;
  modal.innerHTML = `<button class="modal-close icon-button" data-command="close-modal" aria-label="关闭弹窗">${icon('close')}</button>${body}`;
  if (!modal.open) {
    modalTrigger = document.activeElement as HTMLElement;
    modal.showModal();
  }
}
function closeModal() {
  $<HTMLDialogElement>('#modal')?.close();
  finishModalClose();
}

function finishModalClose() {
  // A native close event is queued separately from timers. Resume immediately
  // for our close paths, and ignore a delayed event if another dialog is open.
  if ($<HTMLDialogElement>('#modal')?.open) return;
  preview?.destroy();
  preview = undefined;
  scene?.setSuppressed(false);
  const trigger = modalTrigger;
  modalTrigger = null;
  if (trigger?.isConnected) trigger.focus({ preventScroll: true });
}

function wardrobeModal() {
  openModal(
    `<span class="eyebrow">LITTLE THINGS TO GROW INTO</span><h2 id="modal-title">今天，想怎么可爱？</h2><p>一份小小装扮，纪念一起长大的日子。</p>${wardrobeContents()}`,
    'wardrobe-modal',
  );
  refreshWardrobe(store.snapshot());
  paintPortraits();
}
function nameModal() {
  openModal(
    `<span class="eyebrow">A NAME TO CALL YOU</span><h2 id="modal-title">给小家伙一个专属名字</h2><p>以后每一次陪伴，都叫着这个名字。</p><form id="name-form"><label class="input-label" for="pet-name">小螃蟹的名字</label><input class="text-input" id="pet-name" name="name" required maxlength="24" value="${escape(store.snapshot().name)}" autocomplete="off" /><span class="input-note">1–12 个字，都要可可爱爱。</span><button class="button primary full-width" type="submit">就叫这个名字 ${icon('heart')}</button></form>`,
  );
  $<HTMLInputElement>('#pet-name')?.select();
}
function focusModal() {
  openModal(
    `<div class="focus-modal-icon">${icon('coffee')}</div><span class="eyebrow">A QUIET MOMENT TOGETHER</span><h2 id="modal-title">你专心，我陪你。</h2><p id="focus-modal-status"></p><div class="focus-countdown" id="focus-countdown">25:00</div><div class="focus-progress-track" aria-hidden="true"><span id="focus-progress"></span></div><div class="duration-options" aria-label="专注时长">${[15, 25, 45].map((minutes) => `<button data-minutes="${minutes}">${minutes} 分钟</button>`).join('')}</div><button class="button primary full-width" id="focus-start" data-command="start-focus">${icon('play')} 开始这一段专注</button><button class="button secondary full-width" id="focus-cancel" data-command="cancel-focus" hidden>结束本次专注</button><div class="focus-reward">${icon('shell')} 完成后收集 8 枚贝壳 · 15 XP</div>`,
    'focus-modal',
  );
  updateClock();
}
async function launchDesktop() {
  try {
    if (await showPet(store.snapshot().settings.alwaysOnTop)) {
      toast('小家伙已经来到桌面啦，可以拖动它的小窗口。');
      return;
    }
    openModal(
      `<span class="eyebrow">TAKE YOUR FRIEND WITH YOU</span><h2 id="modal-title">让小家伙，陪在桌面上。</h2><p>这里是桌宠的浏览器预览。桌面版支持透明悬浮、拖动和置顶。</p><div class="desktop-preview"><canvas id="preview-canvas" aria-label="桌面小螃蟹预览"></canvas><span>小小一只，刚刚好。</span></div>${actions(true)}<p class="preview-note">浏览器里也可以摸摸、喂食。使用桌面版，就能让它陪在其他应用旁边。</p>`,
    );
    preview = new PetScene($<HTMLCanvasElement>('#preview-canvas')!, store.snapshot(), 'desktop');
    refresh();
  } catch {
    toast('桌宠窗口未能打开，请稍后重试。');
  }
}
async function exportSave() {
  try {
    const path = await exportNativeSave(store.export());
    if (path) {
      toast(`存档已保存到：${path}`);
      return;
    }
  } catch {
    toast('存档未能导出，请检查下载文件夹是否可写后重试。');
    return;
  }
  const url = URL.createObjectURL(new Blob([store.export()], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `dotpet-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  toast('存档已导出，把小小回忆好好收起来吧。');
}

function renderPetWindow() {
  document.documentElement.classList.add('desktop-pet');
  app.innerHTML = `<main class="pet-widget"><div class="widget-toolbar"><button class="icon-button" data-command="home" aria-label="回到小屋">${icon('home')}</button><button class="icon-button widget-pin" data-command="pin" aria-label="取消桌宠置顶">${icon('pin')}</button><button class="drag-handle icon-button" id="drag-handle" aria-label="按住拖动桌宠窗口" title="按住拖动">${icon('grip')}</button><button class="icon-button" data-command="hide" aria-label="收起桌宠">${icon('close')}</button></div><button class="widget-focus" id="widget-focus" data-command="focus" hidden>${icon('coffee')}<span id="widget-focus-time"></span></button><div class="widget-bubble" id="pet-bubble">今天也想和你待在一起。</div><canvas id="widget-canvas" tabindex="0" role="button" aria-label="摸摸小螃蟹"></canvas><div class="widget-name"><span data-pet-name></span><span class="widget-heart">♥</span></div><div class="care-reward" id="care-reward" aria-hidden="true"></div>${actions(true)}</main><div id="toast" class="toast" role="status"></div><div id="care-announcement" class="sr-only" role="status" aria-live="polite"></div><dialog id="modal" aria-labelledby="modal-title"></dialog>`;
  scene = new PetScene($<HTMLCanvasElement>('#widget-canvas')!, store.snapshot(), 'desktop');
  $('#widget-canvas')!.addEventListener('click', (event) => {
    if (scene?.isPetAt(event.clientX, event.clientY)) void act('pet');
  });
  $('#widget-canvas')!.addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      act('pet');
    }
  });
  $('#drag-handle')!.addEventListener('pointerdown', (e) => {
    if (e.button === 0) void dragPet().catch(() => toast('暂时无法拖动窗口'));
  });
  refresh();
}

document.addEventListener('click', async (event) => {
  const target = (event.target as Element).closest<HTMLElement>('button, a');
  if (!target) return;
  if (target.dataset.action) {
    act(target.dataset.action as Action);
    return;
  }
  if (target.dataset.palette) {
    await store.update((s) => {
      s.palette = target.dataset.palette as Palette;
    });
    toast('换上新颜色，今天也是可爱的一天。');
    return;
  }
  if (target.dataset.accessory) {
    let equipped = false;
    const accessory = target.dataset.accessory as Accessory;
    await store.update((s) => {
      equipped = dressPet(s, accessory);
    });
    if (equipped) {
      const item = accessories.find((item) => item.id === accessory)!;
      const message =
        accessory === 'none'
          ? '摘下小配饰，还是你熟悉的小家伙。'
          : `戴好${item.name}啦！把今天也过得可可爱爱。`;
      toast(message);
      speak(message);
    }
    return;
  }
  if (target.dataset.minutes) {
    await store.update((s) => {
      if (!s.focus.endAt) s.focus.minutes = Number(target.dataset.minutes);
    });
    return;
  }
  switch (target.dataset.command) {
    case 'name':
      nameModal();
      break;
    case 'wardrobe':
      wardrobeModal();
      break;
    case 'desktop':
      await launchDesktop();
      break;
    case 'close-modal':
      closeModal();
      break;
    case 'focus':
      focusModal();
      break;
    case 'sound':
      await store.update((s) => {
        s.settings.sound = !s.settings.sound;
      });
      if (store.snapshot().settings.sound) chime('pet');
      break;
    case 'start-focus':
      focusCompleted = false;
      await store.update((s) => {
        if (!s.focus.endAt) {
          s.focus.startedAt = Date.now();
          s.focus.endAt = s.focus.startedAt + s.focus.minutes * 60_000;
        }
      });
      toast('专注开始啦，小家伙会安静地陪着你。');
      break;
    case 'cancel-focus':
      focusCompleted = false;
      await store.update((s) => {
        s.focus.endAt = null;
        s.focus.startedAt = null;
      });
      closeModal();
      toast('这次先休息一下。随时可以重新开始。');
      break;
    case 'export':
      await exportSave();
      break;
    case 'import':
      $<HTMLInputElement>('#import-file')?.click();
      break;
    case 'pin': {
      const next = !store.snapshot().settings.alwaysOnTop;
      try {
        await pinPet(next);
        await store.update((s) => {
          s.settings.alwaysOnTop = next;
        });
      } catch {
        toast('置顶设置暂时未能应用，请重试。');
      }
      break;
    }
    case 'recover':
      if (nativeDesktop)
        await recoverPet()
          .then(() => toast('小蟹已经回到屏幕右下角啦。'))
          .catch(() => toast('暂时未能找回桌宠，请重试。'));
      else await launchDesktop();
      break;
    case 'quit':
      await quitApp().catch(() => toast('暂时无法退出，请使用系统菜单退出。'));
      break;
    case 'home':
      if (nativeDesktop) await showHome().catch(() => toast('暂时无法打开小屋'));
      else location.href = '/';
      break;
    case 'hide':
      if (nativeDesktop) await hidePet().catch(() => toast('暂时无法收起窗口'));
      else location.href = '/';
      break;
  }
});
document.addEventListener('change', async (event) => {
  const input = event.target as HTMLInputElement;
  if (input.dataset.setting) {
    const key = input.dataset.setting as keyof PetState['settings'];
    const checked = input.checked;
    if (key === 'alwaysOnTop') {
      try {
        await pinPet(checked);
      } catch {
        input.checked = !checked;
        toast('置顶设置未能应用，请重试。');
        return;
      }
    }
    await store.update((s) => {
      s.settings[key] = checked;
    });
    if (key === 'sound' && checked) chime('pet');
  }
  if (input.id === 'import-file' && input.files?.[0]) {
    const file = input.files[0];
    input.value = '';
    if (file.size > 256_000) {
      toast('存档文件过大，请选择 Dotpet 导出的 JSON 存档。');
      return;
    }
    try {
      const raw = await file.text();
      const saved = parseSave(raw);
      openModal(
        `<span class="eyebrow">WELCOME BACK, LITTLE FRIEND</span><h2 id="modal-title">恢复这段小小回忆？</h2><p>将恢复「${escape(saved.name)}」的 Lv.${levelOf(saved.xp)} 存档，替换这台设备上的当前进度。你可以先导出当前存档备份。</p><div class="modal-actions"><button class="button secondary" data-command="export">先备份当前存档</button><button class="button primary" id="confirm-import">恢复存档</button></div>`,
      );
      $('#confirm-import')!.addEventListener(
        'click',
        async () => {
          await store.import(raw);
          await pinPet(store.snapshot().settings.alwaysOnTop).catch(() =>
            toast('置顶偏好暂时未能应用'),
          );
          focusCompleted = false;
          closeModal();
          renderPage();
          toast('回忆已经收好，欢迎小家伙回家。');
        },
        { once: true },
      );
    } catch {
      toast('这份存档无法读取，请选择完整的 Dotpet JSON 存档。');
    }
  }
});
document.addEventListener('submit', async (event) => {
  if ((event.target as HTMLElement).id !== 'name-form') return;
  event.preventDefault();
  const input = $<HTMLInputElement>('#pet-name')!;
  const name = input.value.trim();
  if (!name || [...name].length > 12) {
    input.setCustomValidity('请取一个 1–12 个字的名字。');
    input.reportValidity();
    return;
  }
  await store.update((s) => {
    s.name = name;
  });
  closeModal();
  toast(`以后就叫 ${name} 啦。`);
});
document.addEventListener('input', (e) => {
  if ((e.target as HTMLElement).id === 'pet-name')
    (e.target as HTMLInputElement).setCustomValidity('');
});
document.addEventListener('keydown', (e) => {
  if (
    e.repeat ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    $<HTMLDialogElement>('#modal')?.open ||
    (e.target as Element).closest('input,textarea,select,[contenteditable="true"]')
  )
    return;
  if ((page === 'home' || petWindow) && ['1', '2', '3', '4'].includes(e.key)) {
    e.preventDefault();
    act((['feed', 'pet', 'play', 'sleep'] as const)[Number(e.key) - 1]);
  }
});
window.addEventListener('hashchange', () => {
  if (petWindow) return;
  const next = location.hash.slice(1);
  page = Object.hasOwn(titles, next) ? (next as Page) : 'home';
  renderPage();
  window.scrollTo(0, 0);
});
async function boot() {
  await store.ready;
  if (petWindow) renderPetWindow();
  else {
    const hash = location.hash.slice(1);
    if (Object.hasOwn(titles, hash)) page = hash as Page;
    shell();
    $('#modal')!.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) {
        const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
          closeModal();
      }
    });
  }
  $<HTMLDialogElement>('#modal')?.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeModal();
  });
  $<HTMLDialogElement>('#modal')?.addEventListener('close', finishModalClose);
  store.subscribe(() => {
    if (!petWindow && page === 'journal') renderPage();
    else refresh();
  });
  if (nativeDesktop && !petWindow)
    void pinPet(store.snapshot().settings.alwaysOnTop).catch(() =>
      toast('桌宠置顶偏好暂时未能应用，可在设置中重试。'),
    );
  let tick = 0;
  async function settleFocus() {
    if (await store.completeFocus()) {
      focusCompleted = true;
      toast('专注完成！8 枚贝壳已收好，站起来伸个懒腰吧。');
      if (store.snapshot().settings.sound) chime('focus');
      refresh();
    }
  }
  setInterval(() => {
    if (document.hidden) return;
    void settleFocus();
    if (tick++ % 10 === 0) refresh();
    else {
      updateClock();
      refreshActions();
    }
  }, 1000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      void settleFocus();
      refresh();
    }
  });
  await settleFocus();
  if (store.storageProblem) toast('本机存储暂时不可用，离开前请导出存档，保留这段陪伴。');
}
void boot();
