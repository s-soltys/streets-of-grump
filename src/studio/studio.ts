import { fmSynth, MUSIC_TRACK_CATALOG, SFX_CATALOG } from '../audio/fmSynth';
import { CHARACTER_BRIEFS, STORY_NODES, STORY_PHASES, type CharacterBrief } from '../data/storyArc';
import { WEAPON_SOCKETS } from '../data/weaponSockets';
import type { FighterId } from '../types/game';

interface ArtItem {
  title: string;
  path: string;
  group: 'key' | 'glasgow' | 'berlin' | 'fantasy' | 'portraits' | 'sheets';
  note: string;
}

const ART_CATALOG: ArtItem[] = [
  // Key art & cutscenes
  { title: 'Title Key Art', path: '../assets/art/title-bg.png', group: 'key', note: '320×240 · Glasgow neon rain' },
  { title: 'Birthday Ending', path: '../assets/art/ending-birthday.png', group: 'key', note: '320×240 · Victory celebration' },
  { title: 'Corvid Sanctuary', path: '../assets/art/bg-corvid-sanctuary.png', group: 'key', note: '320×240 · Full-screen ritual scene' },
  { title: 'World Map', path: '../assets/art/world-map-bg.png', group: 'key', note: '320×240 · Glasgow -> Berlin -> Fantasy' },
  { title: 'Cutscene: Intro', path: '../assets/art/cutscene-intro.png', group: 'key', note: '320×112 · Prologue panel' },
  { title: 'Cutscene: Berlin', path: '../assets/art/cutscene-berlin.png', group: 'key', note: '320×112 · Kreuzberg intro' },
  { title: 'Cutscene: Corvid', path: '../assets/art/cutscene-corvid.png', group: 'key', note: '320×112 · Sanctuary panel' },
  { title: 'Cutscene: Baki', path: '../assets/art/cutscene-baki.png', group: 'key', note: '320×112 · Underground Dome panel' },
  { title: 'Cutscene: Fantasy', path: '../assets/art/cutscene-fantasy.png', group: 'key', note: '320×112 · Final Act panel' },

  // Glasgow
  { title: 'Glasgow Skyline', path: '../assets/art/bg-glasgow-skyline.png', group: 'glasgow', note: '512×112 · Seamless parallax' },
  { title: 'Glasgow Street (W1-1)', path: '../assets/art/bg-glasgow-street.png', group: 'glasgow', note: '640×148 · Sauchiehall & Barras' },
  { title: 'Glasgow Subway (W1-2)', path: '../assets/art/bg-glasgow-subway.png', group: 'glasgow', note: '640×148 · Clockwork Subcrawl' },
  { title: 'Glasgow Docks (W1-3)', path: '../assets/art/bg-glasgow-docks.png', group: 'glasgow', note: '640×148 · Finnieston Rift' },

  // Berlin & Baki
  { title: 'Berlin Skyline', path: '../assets/art/bg-berlin-skyline.png', group: 'berlin', note: '512×112 · Seamless parallax' },
  { title: 'Berlin Street (W2-1)', path: '../assets/art/bg-berlin-street.png', group: 'berlin', note: '640×148 · Kotti & Spati Night' },
  { title: 'Berlin U8 Tunnel (W2-2)', path: '../assets/art/bg-berlin-ubahn.png', group: 'berlin', note: '640×148 · Baki ambush tunnel' },
  { title: 'Berlin Concrete Club', path: '../assets/art/bg-berlin-club.png', group: 'berlin', note: '640×148 · Classic club backdrop' },
  { title: 'Underground Fight Dome (W2-3)', path: '../assets/art/bg-baki-arena.png', group: 'berlin', note: '640×148 · Baki & Yujiro arena' },

  // Fantasy
  { title: 'Emerald Ruins (W3-1)', path: '../assets/art/bg-fantasy-zelda.png', group: 'fantasy', note: '640×148 · Hyrule-inspired' },
  { title: 'Crystal Airship (W3-2)', path: '../assets/art/bg-fantasy-airship.png', group: 'fantasy', note: '640×148 · Sky dreadnought' },
  { title: 'Retcon Spire Throne (W3-3)', path: '../assets/art/bg-fantasy-throne.png', group: 'fantasy', note: '640×148 · Final showdown' },

  // Portraits
  { title: 'Danny Portrait', path: '../assets/art/portrait-danny.png', group: 'portraits', note: '48×48 · Hero' },
  { title: 'Ninja Brian Portrait', path: '../assets/art/portrait-brian.png', group: 'portraits', note: '48×48 · Hero' },
  { title: 'Arin Portrait', path: '../assets/art/portrait-arin.png', group: 'portraits', note: '48×48 · Hero' },
  { title: 'Baki Hanma Portrait', path: '../assets/art/portrait-boss_baki.png', group: 'portraits', note: '48×48 · Baki manga style' },
  { title: 'Yujiro Hanma Portrait', path: '../assets/art/portrait-boss_yujiro.png', group: 'portraits', note: '48×48 · The Ogre' },
  { title: 'Elder Corvid Portrait', path: '../assets/art/portrait-corvid_elder.png', group: 'portraits', note: '48×48 · Raven Oracle' },
  { title: 'Sven Portrait', path: '../assets/art/portrait-boss_sven.png', group: 'portraits', note: '48×48 · Gatekeeper' },
  { title: 'Lord Conehead Portrait', path: '../assets/art/portrait-boss_cone.png', group: 'portraits', note: '48×48 · W1 Boss' },
  { title: 'J.K. Scowling Portrait', path: '../assets/art/portrait-jk.png', group: 'portraits', note: '48×48 · Final Boss' },

  // Tiles, Props & Sheets
  { title: 'Road: Glasgow', path: '../assets/art/road-glasgow.png', group: 'sheets', note: '128×96 seamless road' },
  { title: 'Road: Subway', path: '../assets/art/road-subway.png', group: 'sheets', note: '128×96 seamless road' },
  { title: 'Road: Docks', path: '../assets/art/road-docks.png', group: 'sheets', note: '128×96 seamless road' },
  { title: 'Road: Berlin', path: '../assets/art/road-berlin.png', group: 'sheets', note: '128×96 seamless road' },
  { title: 'Road: U-Bahn', path: '../assets/art/road-ubahn.png', group: 'sheets', note: '128×96 seamless road' },
  { title: 'Road: Zelda Ruins', path: '../assets/art/road-zelda.png', group: 'sheets', note: '128×96 seamless road' },
  { title: 'Road: Airship', path: '../assets/art/road-airship.png', group: 'sheets', note: '128×96 seamless road' },
  { title: 'Road: Throne', path: '../assets/art/road-throne.png', group: 'sheets', note: '128×96 seamless road' },
  { title: 'All Props Sheet', path: '../assets/sprites/props.png', group: 'sheets', note: '17 frames · 48×64' },
  { title: 'All Items Sheet', path: '../assets/sprites/items.png', group: 'sheets', note: '13 frames · 24×24' },
  { title: 'Held Weapons (Fist Grip)', path: '../assets/sprites/held-weapons.png', group: 'sheets', note: '7 frames · 40×40 grip (8,32)' },
  { title: 'Combat FX Sheet', path: '../assets/sprites/fx.png', group: 'sheets', note: '48×48 cells' },
  { title: 'Corvid Flock Sheet', path: '../assets/sprites/corvid.png', group: 'sheets', note: '4 frames · 32×24' },
  { title: 'Corvid Feather & Wing FX', path: '../assets/sprites/corvid-fx.png', group: 'sheets', note: '4 frames · 24×24' },
  { title: 'Seagull Sheet', path: '../assets/sprites/seagull.png', group: 'sheets', note: '3 frames · 32×24' },
  { title: 'GO! Arrow Sheet', path: '../assets/sprites/go-arrow.png', group: 'sheets', note: '2 frames · 64×32' },
  { title: 'Sprite QA Contact Sheet', path: '../assets/sprites/_qa_preview.png', group: 'sheets', note: 'All extracted sheets side-by-side' },
  { title: 'Arcade BMFont Atlas', path: '../assets/font/arcade-font.png', group: 'sheets', note: 'Offline 8×8 bitmap font' }
];

// ---------------------------------------------------------------------------
// Accessible Tabs (Modern Web Guidance)
// ---------------------------------------------------------------------------

function initTabs(): void {
  const tablist = document.querySelector<HTMLElement>('[role="tablist"]');
  if (!tablist) return;
  const tabs = Array.from(tablist.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  const panels = Array.from(document.querySelectorAll<HTMLElement>('[role="tabpanel"]'));

  const activate = (target: HTMLButtonElement, moveFocus = false) => {
    for (const tab of tabs) {
      const active = tab === target;
      tab.setAttribute('aria-selected', String(active));
      tab.toggleAttribute('focusgroupstart', active);
      tab.tabIndex = active ? 0 : -1;
    }
    for (const panel of panels) {
      const match = panel.getAttribute('aria-labelledby') === target.id;
      if (match) {
        panel.removeAttribute('hidden');
        panel.tabIndex = 0;
      } else {
        panel.setAttribute('hidden', 'until-found');
        panel.removeAttribute('tabindex');
      }
    }
    target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (moveFocus) target.focus();
  };

  tabs.forEach((tab, idx) => {
    tab.addEventListener('click', () => activate(tab));
    tab.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        activate(tabs[(idx + 1) % tabs.length], true);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        activate(tabs[(idx - 1 + tabs.length) % tabs.length], true);
      } else if (e.key === 'Home') {
        e.preventDefault();
        activate(tabs[0], true);
      } else if (e.key === 'End') {
        e.preventDefault();
        activate(tabs[tabs.length - 1], true);
      }
    });
  });

  panels.forEach((panel) => {
    panel.addEventListener('beforematch', () => {
      const id = panel.getAttribute('aria-labelledby');
      const tab = tabs.find((t) => t.id === id);
      if (tab) activate(tab);
    });
  });

  activate(tabs[0]);
}

// ---------------------------------------------------------------------------
// Tab 1: Characters & Live Sprite Animator
// ---------------------------------------------------------------------------

interface AnimatedCard {
  brief: CharacterBrief;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  img: HTMLImageElement;
  activeAnim: string;
  frameReadout: HTMLElement;
  el: HTMLElement;
}

function initCharactersTab(): void {
  const grid = document.getElementById('char-grid')!;
  const filterWrap = document.getElementById('char-filters')!;
  const playBtn = document.getElementById('anim-play-toggle') as HTMLButtonElement;
  const stepBtn = document.getElementById('anim-step') as HTMLButtonElement;
  const speedSel = document.getElementById('anim-speed') as HTMLSelectElement;
  const zoomSel = document.getElementById('anim-zoom') as HTMLSelectElement;
  const auraBtn = document.getElementById('toggle-corvid-aura') as HTMLButtonElement;
  const socketBtn = document.getElementById('toggle-sockets') as HTMLButtonElement;
  const gridBtn = document.getElementById('toggle-grid') as HTMLButtonElement;

  let playing = true;
  let speed = 1;
  let zoom = 2;
  let showAura = true;
  let showSockets = false;
  let showGrid = true;
  let stepTick = 0;

  const cards: AnimatedCard[] = [];
  const corvidFxImg = new Image();
  corvidFxImg.src = '../assets/sprites/corvid-fx.png';

  const syncCanvasSize = (card: AnimatedCard) => {
    card.canvas.width = card.brief.frameWidth;
    card.canvas.height = card.brief.frameHeight;
    card.canvas.style.width = `${card.brief.frameWidth * zoom}px`;
    card.canvas.style.height = `${card.brief.frameHeight * zoom}px`;
  };

  for (const brief of CHARACTER_BRIEFS) {
    const el = document.createElement('article');
    el.className = 'char-card';
    el.dataset.category = brief.category;

    const tagClass = `tag--${brief.category}`;
    const defaultAnim = Object.keys(brief.animations)[0] === 'idle' && brief.animations.walk ? 'walk' : Object.keys(brief.animations)[0];

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    const img = new Image();
    img.src = `../assets/sprites/${brief.textureKey}.png`;

    el.innerHTML = `
      <div class="char-head">
        <div>
          <h3>${brief.name}</h3>
          <p class="char-meta">${brief.roleLabel} · ${brief.worldTag}</p>
        </div>
        <span class="tag ${tagClass}">${brief.category}</span>
      </div>
      <div class="char-stage"></div>
      <div class="anim-pills"></div>
      <div class="char-foot">
        <span class="frame-readout">${brief.frameWidth}×${brief.frameHeight} · frame 0</span>
        <span class="palette-dots">${brief.paletteHex.map((h) => `<span class="palette-dot" style="background:${h}" title="${h}"></span>`).join('')}</span>
      </div>
      <details class="brief-details">
        <summary>Appearance Brief &amp; Prompt Anchor</summary>
        <p>${brief.appearanceBrief}</p>
        ${brief.artStyleNote ? `<p><strong style="color:#f87171">Style:</strong> ${brief.artStyleNote}</p>` : ''}
        <p style="color:#a2abc6"><strong style="color:#48c9d6">Anchor:</strong> ${brief.promptAnchor}</p>
      </details>
    `;

    el.querySelector('.char-stage')!.appendChild(canvas);
    const frameReadout = el.querySelector<HTMLElement>('.frame-readout')!;
    const pillsWrap = el.querySelector<HTMLElement>('.anim-pills')!;

    const card: AnimatedCard = { brief, canvas, ctx, img, activeAnim: defaultAnim, frameReadout, el };
    syncCanvasSize(card);

    for (const animName of Object.keys(brief.animations)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `anim-pill${animName === defaultAnim ? ' is-active' : ''}`;
      btn.textContent = animName;
      btn.addEventListener('click', () => {
        card.activeAnim = animName;
        pillsWrap.querySelectorAll('.anim-pill').forEach((p) => p.classList.remove('is-active'));
        btn.classList.add('is-active');
      });
      pillsWrap.appendChild(btn);
    }

    grid.appendChild(el);
    cards.push(card);
  }

  filterWrap.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.chip');
    if (!btn) return;
    const f = btn.dataset.filter ?? 'all';
    filterWrap.querySelectorAll('.chip').forEach((c) => c.classList.remove('is-active'));
    btn.classList.add('is-active');
    for (const c of cards) {
      const show = f === 'all' || c.brief.category === f || (f === 'biker' && (c.brief.category === 'biker' || c.brief.category === 'npc'));
      c.el.style.display = show ? '' : 'none';
    }
  });

  playBtn.addEventListener('click', () => {
    playing = !playing;
    playBtn.setAttribute('aria-pressed', String(playing));
    playBtn.textContent = playing ? 'PLAYING' : 'PAUSED';
  });
  stepBtn.addEventListener('click', () => {
    playing = false;
    playBtn.setAttribute('aria-pressed', 'false');
    playBtn.textContent = 'PAUSED';
    stepTick += 1;
  });
  speedSel.addEventListener('change', () => { speed = Number(speedSel.value) || 1; });
  zoomSel.addEventListener('change', () => {
    zoom = Number(zoomSel.value) || 2;
    cards.forEach(syncCanvasSize);
  });
  auraBtn.addEventListener('click', () => {
    showAura = !showAura;
    auraBtn.setAttribute('aria-pressed', String(showAura));
    auraBtn.textContent = showAura ? 'CORVID AURA: ON' : 'CORVID AURA: OFF';
  });
  socketBtn.addEventListener('click', () => {
    showSockets = !showSockets;
    socketBtn.setAttribute('aria-pressed', String(showSockets));
  });
  gridBtn.addEventListener('click', () => {
    showGrid = !showGrid;
    gridBtn.setAttribute('aria-pressed', String(showGrid));
  });

  let accum = 0;
  let lastTs = performance.now();

  const render = (now: number) => {
    const dt = Math.min(80, now - lastTs);
    lastTs = now;
    if (playing) {
      accum += dt * speed;
      if (accum >= 170) {
        accum -= 170;
        stepTick += 1;
      }
    }

    const t = now * 0.004;
    for (const card of cards) {
      if (card.el.style.display === 'none') continue;
      const { ctx, brief, img } = card;
      const cw = brief.frameWidth;
      const ch = brief.frameHeight;
      ctx.clearRect(0, 0, cw, ch);
      ctx.imageSmoothingEnabled = false;

      if (showGrid) {
        ctx.strokeStyle = 'rgba(72, 201, 214, 0.25)';
        ctx.lineWidth = 1;
        ctx.strokeRect(0.5, 0.5, cw - 1, ch - 1);
        ctx.strokeStyle = 'rgba(245, 185, 66, 0.55)';
        ctx.beginPath();
        ctx.moveTo(0, brief.footAnchorY + 0.5);
        ctx.lineTo(cw, brief.footAnchorY + 0.5);
        ctx.stroke();
      }

      if (showAura && brief.category === 'hero') {
        ctx.save();
        ctx.fillStyle = 'rgba(126, 34, 206, 0.28)';
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
        ctx.beginPath();
        ctx.ellipse(cw / 2, brief.footAnchorY + 1, 18, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      const frames = brief.animations[card.activeAnim] ?? [0];
      const frameIdx = frames[stepTick % frames.length];
      if (img.complete && img.naturalWidth > 0) {
        const col = frameIdx % brief.cols;
        const row = Math.floor(frameIdx / brief.cols);
        ctx.drawImage(img, col * cw, row * ch, cw, ch, 0, 0, cw, ch);
      }

      if (showAura && brief.category === 'hero' && corvidFxImg.complete && corvidFxImg.naturalWidth > 0) {
        for (let i = 0; i < 3; i++) {
          const ang = t + i * ((Math.PI * 2) / 3);
          const ox = Math.cos(ang) * 20;
          const oy = 24 + Math.sin(ang * 2 + i) * 9;
          const srcX = i === 2 ? 24 : 0;
          ctx.drawImage(corvidFxImg, srcX, 0, 24, 24, Math.round(cw / 2 + ox - 9), Math.round(brief.footAnchorY - oy - 9), 18, 18);
        }
      }

      if (showSockets && brief.category === 'hero') {
        const socks = WEAPON_SOCKETS[brief.id as FighterId];
        if (socks) {
          const s = card.activeAnim.includes('jab') ? socks.jab : card.activeAnim === 'walk' ? socks.walk : socks.idle;
          const sx = Math.round(cw / 2 + s.x);
          const sy = Math.round(brief.footAnchorY - s.y);
          ctx.strokeStyle = '#3be07e';
          ctx.beginPath();
          ctx.moveTo(sx - 4, sy);
          ctx.lineTo(sx + 4, sy);
          ctx.moveTo(sx, sy - 4);
          ctx.lineTo(sx, sy + 4);
          ctx.stroke();
        }
      }

      card.frameReadout.textContent = `${cw}×${ch} · ${card.activeAnim} [#${frameIdx}]`;
    }

    requestAnimationFrame(render);
  };
  requestAnimationFrame(render);
}

// ---------------------------------------------------------------------------
// Tab 2: Screens & Art Gallery + Native Lightbox
// ---------------------------------------------------------------------------

function initArtTab(): void {
  const grid = document.getElementById('art-grid')!;
  const filterWrap = document.getElementById('art-filters')!;
  const dlg = document.getElementById('art-lightbox') as HTMLDialogElement;
  const dlgTitle = document.getElementById('lightbox-title')!;
  const dlgMeta = document.getElementById('lightbox-meta')!;
  const dlgImg = document.getElementById('lightbox-img') as HTMLImageElement;

  const cards: Array<{ item: ArtItem; el: HTMLButtonElement }> = [];
  for (const item of ART_CATALOG) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'art-card';
    btn.innerHTML = `
      <div class="art-thumb"><img src="${item.path}" alt="${item.title}" /></div>
      <h3>${item.title}</h3>
      <p>${item.note}</p>
    `;
    btn.addEventListener('click', () => {
      dlgTitle.textContent = item.title;
      dlgMeta.textContent = `${item.note} · ${item.path}`;
      dlgImg.src = item.path;
      dlgImg.alt = item.title;
      dlg.showModal();
    });
    grid.appendChild(btn);
    cards.push({ item, el: btn });
  }

  filterWrap.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.chip');
    if (!btn) return;
    const f = btn.dataset.filter ?? 'all';
    filterWrap.querySelectorAll('.chip').forEach((c) => c.classList.remove('is-active'));
    btn.classList.add('is-active');
    for (const c of cards) {
      c.el.style.display = f === 'all' || c.item.group === f ? '' : 'none';
    }
  });

  // Fallback light dismiss when closedBy isn't supported
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e: PointerEvent) => {
      const r = dlg.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    dlg.addEventListener('pointerdown', (e) => { pressedOutside = outside(e); });
    dlg.addEventListener('pointerup', (e) => { if (pressedOutside && outside(e)) dlg.close(); });
  }
}

// ---------------------------------------------------------------------------
// Tab 3: Music & SFX Jukebox with Live Spectrum Analyzer
// ---------------------------------------------------------------------------

function initAudioTab(): void {
  const trackList = document.getElementById('track-list')!;
  const sfxBoard = document.getElementById('sfx-board')!;
  const nowTitle = document.getElementById('now-playing-title')!;
  const nowSub = document.getElementById('now-playing-sub')!;
  const stopBtn = document.getElementById('btn-audio-stop')!;
  const volSlider = document.getElementById('audio-volume') as HTMLInputElement;
  const specCanvas = document.getElementById('spectrum-canvas') as HTMLCanvasElement;
  const sctx = specCanvas.getContext('2d')!;

  const rows = new Map<string, HTMLButtonElement>();
  const syncActiveRow = () => {
    const cur = fmSynth.getCurrentTrack();
    rows.forEach((btn, id) => btn.classList.toggle('is-playing', id === cur));
  };

  for (const t of MUSIC_TRACK_CATALOG) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'track-row';
    btn.innerHTML = `
      <span>
        <strong>${t.title}</strong>
        <small>${t.world} · ${t.mood}</small>
      </span>
      <span class="tag tag--enemy">${t.bpm} BPM</span>
    `;
    btn.addEventListener('click', () => {
      fmSynth.unlock();
      fmSynth.setMuted(false);
      fmSynth.setMusicVolume(Number(volSlider.value));
      fmSynth.playTrack(t.id);
      nowTitle.textContent = `PLAYING: ${t.title}`;
      nowSub.textContent = `${t.world} · ${t.bpm} BPM · ${t.mood} (${t.id})`;
      syncActiveRow();
    });
    trackList.appendChild(btn);
    rows.set(t.id, btn);
  }

  for (const sfx of SFX_CATALOG) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sfx-btn';
    btn.innerHTML = `<strong>${sfx.label}</strong><small>${sfx.category} · ${sfx.id}</small>`;
    btn.addEventListener('click', () => {
      fmSynth.unlock();
      fmSynth.setMuted(false);
      fmSynth.sfx(sfx.id);
    });
    sfxBoard.appendChild(btn);
  }

  stopBtn.addEventListener('click', () => {
    fmSynth.stopMusic();
    nowTitle.textContent = 'Stopped';
    nowSub.textContent = 'Select any track or SFX button to audition';
    syncActiveRow();
  });

  volSlider.addEventListener('input', () => {
    fmSynth.setMusicVolume(Number(volSlider.value));
  });

  const bins = new Uint8Array(32);
  const drawSpectrum = () => {
    const w = specCanvas.width;
    const h = specCanvas.height;
    sctx.fillStyle = '#090a14';
    sctx.fillRect(0, 0, w, h);

    const analyser = fmSynth.getAnalyser();
    if (analyser && fmSynth.isPlaying()) {
      analyser.getByteFrequencyData(bins);
    } else {
      bins.fill(0);
    }

    const barW = Math.floor(w / 32) - 2;
    for (let i = 0; i < 32; i++) {
      const val = bins[i] / 255;
      const bh = Math.max(2, Math.round(val * (h - 6)));
      const hue = 255 - i * 4;
      sctx.fillStyle = fmSynth.isPlaying() ? `hsl(${hue}, 86%, 62%)` : '#252b45';
      sctx.fillRect(i * (barW + 2) + 1, h - bh - 2, barW, bh);
    }
    requestAnimationFrame(drawSpectrum);
  };
  requestAnimationFrame(drawSpectrum);
}

// ---------------------------------------------------------------------------
// Tab 4: Story Arc Timeline & Persistent Idea Notebook
// ---------------------------------------------------------------------------

function initStoryTab(): void {
  const phasesGrid = document.getElementById('phases-grid')!;
  const timeline = document.getElementById('story-timeline')!;
  const notebook = document.getElementById('story-notebook') as HTMLTextAreaElement;
  const copyBtn = document.getElementById('btn-copy-notes')!;
  const resetBtn = document.getElementById('btn-reset-notes')!;
  const statusEl = document.getElementById('notebook-status')!;

  for (const ph of Object.values(STORY_PHASES)) {
    const card = document.createElement('article');
    card.className = 'phase-card';
    card.style.borderLeftColor = ph.accentHex;
    card.innerHTML = `
      <div class="char-head">
        <h3>${ph.name}</h3>
        <span class="tag" style="color:${ph.accentHex}">${ph.shortBadge}</span>
      </div>
      <p>${ph.description}</p>
      <p style="color:#a2abc6">DMG ×${ph.damageMultiplier} · SPD ×${ph.speedMultiplier} · SP Cost ×${ph.specialHpCostMultiplier} · Swap ${ph.swapCooldownMs}ms</p>
    `;
    phasesGrid.appendChild(card);
  }

  for (const node of STORY_NODES) {
    const card = document.createElement('article');
    card.className = 'node-card';
    card.style.borderTopColor = node.accentColor;
    card.innerHTML = `
      <div class="char-head">
        <h3>${node.title}</h3>
        <span class="tag" style="color:${node.status === 'implemented' ? '#3be07e' : '#48c9d6'}">${node.status}</span>
      </div>
      <p class="node-sub">${node.subtitle} · vs. ${node.antagonist}</p>
      <p>${node.summary}</p>
      <div class="node-impact"><strong>Gameplay Impact:</strong> ${node.gameplayImpact}</div>
      ${node.studioLaunchQuery ? `<a class="studio-btn studio-btn--primary" href="../${node.studioLaunchQuery}">TEST IN GAME</a>` : ''}
    `;
    timeline.appendChild(card);
  }

  const STORAGE_KEY = 'sog_story_notebook_v1';
  notebook.value = localStorage.getItem(STORAGE_KEY) ?? '';
  notebook.addEventListener('input', () => {
    localStorage.setItem(STORAGE_KEY, notebook.value);
    statusEl.textContent = 'Saved locally.';
  });

  copyBtn.addEventListener('click', async () => {
    const text = notebook.value.trim() || '(No notes yet)';
    try {
      await navigator.clipboard.writeText(text);
      statusEl.textContent = 'Copied Markdown notes to clipboard!';
    } catch {
      notebook.select();
      statusEl.textContent = 'Selected text — press Ctrl+C / Cmd+C to copy.';
    }
  });

  resetBtn.addEventListener('click', () => {
    notebook.value = '';
    localStorage.removeItem(STORAGE_KEY);
    statusEl.textContent = 'Notebook cleared.';
  });
}

initTabs();
initCharactersTab();
initArtTab();
initAudioTab();
initStoryTab();
