/**
 * STORY PITCH tab: scene-by-scene preview of the proposed story, boss entrance comparison and
 * the art fix list, with per-scene decisions and a Markdown / GitHub Issue export. Studio-only.
 */

import { drawBossEntrance, drawStoryScene, entranceDuration, SCENE_LOOP_SEC } from './storyBlockouts';
import {
  ART_FIXES,
  ENTRANCE_BOSSES,
  ENTRANCE_STYLES,
  STORY_ACTS,
  STORY_SCENES,
  STORY_SPEAKERS,
  type EntranceBossId,
  type EntranceStyleId,
  type StoryScene
} from './storyPitchCatalog';

const STORAGE_KEY = 'streets-of-grump-story-decisions-v1';
const REPO = 's-soltys/streets-of-grump';
const MAX_ISSUE_BODY = 3600;
const LINE_SEC = 3.4;

type Verdict = 'undecided' | 'accept' | 'tweak' | 'reject';

interface Decision {
  verdict: Verdict;
  choice?: string;
  note?: string;
}

const VERDICTS: readonly { id: Verdict; label: string }[] = [
  { id: 'accept', label: 'KEEP' },
  { id: 'tweak', label: 'TWEAK' },
  { id: 'reject', label: 'CUT' }
];

const FIX_VERDICT_LABELS: Record<Verdict, string> = { undecided: '', accept: 'FIX IT', tweak: 'FIX DIFFERENTLY', reject: 'LEAVE IT' };

const KIND_LABEL: Record<StoryScene['kind'], string> = {
  cutscene: 'CUTSCENE', stage: 'STAGE', boss: 'BOSS', race: 'RACE', open: 'OPEN'
};

const ART_URLS = import.meta.glob('./storyArt/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const artUrl = (id: string): string | undefined => ART_URLS[`./storyArt/${id}.webp`];

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function load(): Record<string, Decision> {
  try {
    const v = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}') as unknown;
    return v && typeof v === 'object' ? (v as Record<string, Decision>) : {};
  } catch {
    return {};
  }
}

export interface StoryPitchInitOpts {
  subscribeTabChange: (fn: (tabId: string) => void) => void;
  subscribeVisibility: (fn: () => void) => void;
  subscribeReducedMotion: (fn: (reduced: boolean) => void) => void;
}

export function initStoryPitchTab(opts: StoryPitchInitOpts): void {
  const root = document.getElementById('storypitch-root');
  if (!root) return;
  const badge = document.getElementById('tab-storypitch-badge');

  const store = load();
  const get = (id: string): Decision => store[id] ?? { verdict: 'undecided' };
  const set = (id: string, patch: Partial<Decision>): void => {
    store[id] = { ...get(id), ...patch };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch {
      // Storage unavailable: decisions still live for this visit.
    }
    syncSummary();
  };

  let index = 0;
  let playing = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let autoplay = false;
  let showArt = true;
  let sceneT = 0;
  let boss: EntranceBossId = 'sven';
  let style: EntranceStyleId = 'walkon';
  let bossMs = 0;
  let view: 'scenes' | 'bosses' | 'fixes' = 'scenes';
  let tabActive = false;
  let raf = 0;
  let last = 0;

  root.innerHTML = `
    <div class="sp-head">
      <div>
        <h2 class="section-heading">STORY PITCH: THE BIRTHDAY HEIST</h2>
        <p class="studio-subtitle">Click through the whole game, scene by scene. Concept art shows the target look; moving previews are rough staging.</p>
      </div>
      <div class="sp-export">
        <span id="sp-summary" class="studio-subtitle" aria-live="polite"></span>
        <button type="button" class="studio-btn" id="sp-copy">COPY MARKDOWN</button>
        <button type="button" class="studio-btn studio-btn--primary" id="sp-issue">OPEN GITHUB ISSUE</button>
      </div>
    </div>
    <div class="chip-row" id="sp-views">
      <button type="button" class="chip is-active" aria-pressed="true" data-view="scenes">SCENES (${STORY_SCENES.length})</button>
      <button type="button" class="chip" aria-pressed="false" data-view="bosses">BOSS ENTRANCES</button>
      <button type="button" class="chip" aria-pressed="false" data-view="fixes">ART FIX LIST (${ART_FIXES.length})</button>
    </div>
    <div id="sp-scenes" class="sp-layout">
      <nav class="sp-rail" aria-label="Story scenes">
        ${STORY_ACTS.map((act) => `
          <div class="sp-act">
            <h3>${esc(act.label)}</h3>
            <p>${esc(act.note)}</p>
            ${STORY_SCENES.map((s, i) => (s.act === act.id ? `
              <button type="button" class="sp-stop" data-index="${i}">
                <span class="sp-stop-code">${s.code}</span><span class="sp-stop-title">${esc(s.title)}</span><span class="sp-stop-mark" aria-hidden="true"></span>
              </button>` : '')).join('')}
          </div>`).join('')}
      </nav>
      <div class="sp-main">
        <div class="sp-stage">
          <canvas id="sp-canvas" width="480" height="360" role="img"></canvas>
          <img id="sp-art" alt="" hidden />
        </div>
        <div class="sp-dialog"><div class="sp-face" id="sp-face"></div><div><strong id="sp-speaker"></strong><p id="sp-line"></p></div></div>
        <div class="sp-transport">
          <button type="button" class="studio-btn" id="sp-prev">PREVIOUS</button>
          <button type="button" class="studio-btn" id="sp-play"></button>
          <button type="button" class="studio-btn" id="sp-auto" aria-pressed="false">WATCH ALL</button>
          <button type="button" class="studio-btn" id="sp-mode"></button>
          <button type="button" class="studio-btn studio-btn--primary" id="sp-next">NEXT</button>
        </div>
      </div>
      <div class="sp-info" id="sp-info"></div>
    </div>
    <div id="sp-bosses" hidden>
      <div class="sp-boss-grid">
        <div>
          <div class="sp-stage"><canvas id="sp-boss-canvas" width="480" height="360" role="img" aria-label="Boss entrance preview"></canvas></div>
          <input type="range" id="sp-boss-scrub" min="0" max="1000" value="0" aria-label="Scrub boss entrance" />
        </div>
        <div>
          <h3 class="sp-label">BOSS</h3>
          <div class="chip-row" id="sp-boss-chips">${ENTRANCE_BOSSES.map((b) => `<button type="button" class="chip" data-boss="${b.id}">${esc(b.name)}</button>`).join('')}</div>
          <h3 class="sp-label">ENTRANCE</h3>
          <div class="sp-choices" id="sp-style-list">${ENTRANCE_STYLES.map((s) => `
            <button type="button" class="sp-choice" data-style="${s.id}"><strong>${esc(s.label)}${s.recommended ? ' <em>MY PICK</em>' : ''}</strong><span>${esc(s.detail)}</span></button>`).join('')}</div>
          <p id="sp-boss-gag" class="studio-subtitle"></p>
          <div id="sp-boss-decision"></div>
        </div>
      </div>
    </div>
    <div id="sp-fixes" class="sp-fix-grid" hidden></div>`;

  const $ = <T extends HTMLElement>(id: string): T => root.querySelector<T>(`#${id}`) as T;
  const canvas = $<HTMLCanvasElement>('sp-canvas');
  const ctx = canvas.getContext('2d');
  const bossCtx = $<HTMLCanvasElement>('sp-boss-canvas').getContext('2d');
  const artEl = $<HTMLImageElement>('sp-art');
  const scrub = $<HTMLInputElement>('sp-boss-scrub');

  // -------------------------------------------------------------- decisions
  const decisionRow = (id: string, placeholder: string): string => {
    const d = get(id);
    return `<div class="sp-decide" data-decide="${id}">
      <div class="chip-row">${VERDICTS.map((v) => `<button type="button" class="chip sp-v-${v.id}${d.verdict === v.id ? ' is-active' : ''}" aria-pressed="${d.verdict === v.id}" data-verdict="${v.id}">${id.startsWith('fix-') ? FIX_VERDICT_LABELS[v.id] : v.label}</button>`).join('')}</div>
      <textarea rows="2" aria-label="Note" placeholder="${esc(placeholder)}">${esc(d.note ?? '')}</textarea>
    </div>`;
  };

  root.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-verdict]');
    const box = btn?.closest<HTMLElement>('[data-decide]');
    if (!btn || !box) return;
    const id = box.dataset.decide ?? '';
    const next = btn.dataset.verdict as Verdict;
    const verdict = get(id).verdict === next ? 'undecided' : next;
    set(id, { verdict });
    box.querySelectorAll<HTMLButtonElement>('[data-verdict]').forEach((b) => {
      const on = b.dataset.verdict === verdict;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    syncRail();
  });
  root.addEventListener('input', (e) => {
    const area = e.target as HTMLElement;
    if (!(area instanceof HTMLTextAreaElement)) return;
    const id = area.closest<HTMLElement>('[data-decide]')?.dataset.decide;
    if (id) set(id, { note: area.value });
  });

  const syncRail = (): void => {
    root.querySelectorAll<HTMLButtonElement>('.sp-stop').forEach((b) => {
      const i = Number(b.dataset.index);
      b.classList.toggle('is-current', i === index);
      if (i === index) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
      b.dataset.verdict = get(STORY_SCENES[i].id).verdict;
    });
  };

  const syncSummary = (): void => {
    const ids = STORY_SCENES.map((s) => s.id);
    const done = ids.filter((id) => get(id).verdict !== 'undecided').length;
    $('sp-summary').textContent = `${done} of ${ids.length} scenes decided`;
    if (badge) {
      badge.textContent = String(ids.length - done);
      badge.hidden = done === ids.length;
    }
  };

  // -------------------------------------------------------------- scenes
  const syncLine = (): void => {
    const scene = STORY_SCENES[index];
    const li = Math.floor(sceneT / LINE_SEC) % scene.lines.length;
    const line = scene.lines[li];
    const who = STORY_SPEAKERS[line.who];
    const face = $('sp-face');
    const key = `${scene.id}:${li}`;
    if (face.dataset.key !== key) {
      face.dataset.key = key;
      face.style.borderColor = who.color;
      face.innerHTML = who.portrait
        ? `<img src="../assets/art/${who.portrait}.png" alt="" width="64" height="64" />`
        : `<span style="color:${who.color}">${esc(who.name.slice(0, 1))}</span>`;
      const speaker = $('sp-speaker');
      speaker.textContent = who.name;
      speaker.style.color = who.color;
    }
    const q = playing ? (sceneT % LINE_SEC) / LINE_SEC : 1;
    const shown = line.text.slice(0, Math.ceil(line.text.length * Math.min(1, q * 2.4)));
    const lineEl = $('sp-line');
    if (lineEl.textContent !== shown) lineEl.textContent = shown;
  };

  const drawScene = (): void => {
    if (ctx && artEl.hidden) drawStoryScene(ctx, STORY_SCENES[index].id, sceneT);
    syncLine();
  };

  const syncTransport = (): void => {
    $('sp-play').textContent = playing ? 'PAUSE' : 'PLAY';
    const auto = $('sp-auto');
    auto.setAttribute('aria-pressed', String(autoplay));
    auto.classList.toggle('is-on', autoplay);
    const url = artUrl(STORY_SCENES[index].id);
    const mode = $<HTMLButtonElement>('sp-mode');
    mode.disabled = !url;
    mode.textContent = !url ? 'NO CONCEPT ART YET' : showArt ? 'SHOW MOVING PREVIEW' : 'SHOW CONCEPT ART';
    artEl.hidden = !(url && showArt);
    if (url) {
      artEl.src = url;
      artEl.alt = `Concept art: ${STORY_SCENES[index].title}`;
    }
  };

  const questionHtml = (s: StoryScene, d: Decision): string => {
    const q = s.question;
    if (!q) return '';
    const settled = q.choices.find((c) => c.id === q.decided);
    if (settled) return `<div class="sp-question"><h4>DECIDED: ${esc(settled.label)}</h4><p>${esc(settled.detail)}</p></div>`;
    return `<div class="sp-question"><h4>${esc(q.ask)}</h4><div class="sp-choices" data-question="${s.id}">${q.choices.map((c) => `
        <button type="button" class="sp-choice${d.choice === c.id ? ' is-active' : ''}" aria-pressed="${d.choice === c.id}" data-choice="${c.id}"><strong>${esc(c.label)}${c.recommended ? ' <em>MY PICK</em>' : ''}</strong><span>${esc(c.detail)}</span></button>`).join('')}</div></div>`;
  };

  const renderInfo = (): void => {
    const s = STORY_SCENES[index];
    const d = get(s.id);
    const list = (items: readonly string[]): string => `<ul>${items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
    const lineup = s.lineup ? artUrl(s.lineup) : undefined;
    const looks = s.id === 'jk-ritual' ? artUrl('jk-designs') : undefined;
    $('sp-info').innerHTML = `
      <div class="sp-tags"><span>${s.code}</span><span>${KIND_LABEL[s.kind]}</span><span>SIZE ${s.scale}</span></div>
      <h3>${esc(s.title)}</h3>
      <p class="sp-place">${esc(s.place)}</p>
      <p>${esc(s.summary)}</p>
      ${s.question ? questionHtml(s, d) : ''}
      ${looks ? `<img class="sp-lineup" src="${looks}" alt="Rowling reference sheet: front, walk, quill lunge, laugh" loading="lazy" />` : ''}
      ${decisionRow(s.id, 'What would you change?')}
      <h4>WHAT HAPPENS</h4>${list(s.beats)}
      <h4>WHAT MAKES IT PLAY DIFFERENTLY</h4><p>${esc(s.hook)}</p>
      ${s.foes ? `<h4>NEW FACES</h4>${lineup ? `<img class="sp-lineup" src="${lineup}" alt="Enemy lineup concept" loading="lazy" />` : ''}<dl class="sp-foes">${s.foes.map((f) => `<div><dt>${esc(f.name)}</dt><dd><em>${esc(f.gag)}.</em> ${esc(f.move)}</dd></div>`).join('')}</dl>` : ''}
      <h4>JOKES</h4>${list(s.jokes)}
      <h4>FULL DIALOGUE</h4><dl class="sp-script">${s.lines.map((l) => `<div><dt style="color:${STORY_SPEAKERS[l.who].color}">${esc(STORY_SPEAKERS[l.who].name)}</dt><dd>${esc(l.text)}</dd></div>`).join('')}</dl>
      <h4>REUSED AND NEW</h4><p>${esc(s.reuse)}</p>`;
  };

  const go = (i: number): void => {
    index = (i + STORY_SCENES.length) % STORY_SCENES.length;
    sceneT = 0;
    const s = STORY_SCENES[index];
    canvas.setAttribute('aria-label', `Moving preview: ${s.title}, ${s.place}`);
    renderInfo();
    syncRail();
    syncTransport();
    drawScene();
  };

  $('sp-info').addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-choice]');
    const box = btn?.closest<HTMLElement>('[data-question]');
    if (!btn || !box) return;
    set(box.dataset.question ?? '', { choice: btn.dataset.choice });
    box.querySelectorAll<HTMLButtonElement>('[data-choice]').forEach((b) => {
      b.classList.toggle('is-active', b === btn);
      b.setAttribute('aria-pressed', String(b === btn));
    });
  });
  root.querySelectorAll<HTMLButtonElement>('.sp-stop').forEach((b) => b.addEventListener('click', () => go(Number(b.dataset.index))));
  $('sp-prev').addEventListener('click', () => go(index - 1));
  $('sp-next').addEventListener('click', () => go(index + 1));
  $('sp-play').addEventListener('click', () => {
    playing = !playing;
    syncTransport();
    drawScene();
    ensureLoop();
  });
  $('sp-auto').addEventListener('click', () => {
    autoplay = !autoplay;
    if (autoplay) playing = true;
    syncTransport();
    ensureLoop();
  });
  $('sp-mode').addEventListener('click', () => {
    showArt = !showArt;
    syncTransport();
    drawScene();
  });

  // -------------------------------------------------------------- bosses
  const drawBoss = (): void => {
    if (bossCtx) drawBossEntrance(bossCtx, boss, style, bossMs);
    scrub.value = String(Math.round((bossMs / entranceDuration(style)) * 1000));
  };
  const syncBoss = (): void => {
    root.querySelectorAll<HTMLButtonElement>('[data-boss]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.boss === boss);
      b.setAttribute('aria-pressed', String(b.dataset.boss === boss));
    });
    root.querySelectorAll<HTMLButtonElement>('[data-style]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.style === style);
      b.setAttribute('aria-pressed', String(b.dataset.style === style));
    });
    $('sp-boss-gag').textContent = `Signature gag: ${ENTRANCE_BOSSES.find((b) => b.id === boss)?.gag ?? ''}.`;
    bossMs = 0;
    drawBoss();
  };
  $('sp-boss-chips').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-boss]');
    if (!b) return;
    boss = b.dataset.boss as EntranceBossId;
    syncBoss();
  });
  $('sp-style-list').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-style]');
    if (!b) return;
    style = b.dataset.style as EntranceStyleId;
    if (style !== 'today') set('boss-entrance', { choice: style });
    syncBoss();
  });
  scrub.addEventListener('input', () => {
    playing = false;
    syncTransport();
    bossMs = (Number(scrub.value) / 1000) * entranceDuration(style);
    if (bossCtx) drawBossEntrance(bossCtx, boss, style, bossMs);
  });
  scrub.addEventListener('change', () => {
    playing = true;
    syncTransport();
    ensureLoop();
  });
  $('sp-boss-decision').innerHTML = decisionRow('boss-entrance', 'Too long? Too much? Other boss gags?');

  // -------------------------------------------------------------- fixes
  $('sp-fixes').innerHTML = ART_FIXES.map((f) => `
    <article class="sp-fix sp-fix--${f.severity}">
      <div class="sp-fix-shots">${f.images.map((im) => `<figure><canvas data-src="${im.path}" data-crop="${im.crop?.join(',') ?? ''}" role="img" aria-label="${esc(im.label)}"></canvas><figcaption>${esc(im.label)}</figcaption></figure>`).join('')}</div>
      <div class="sp-tags"><span>${f.id}</span><span>${f.severity.toUpperCase()}</span></div>
      <h3>${esc(f.title)}</h3>
      <p>${esc(f.issue)}</p>
      <p><strong>Fix:</strong> ${esc(f.fix)}</p>
      ${decisionRow(`fix-${f.id}`, 'Anything to add?')}
    </article>`).join('');
  let fixesDrawn = false;
  const drawFixes = (): void => {
    if (fixesDrawn) return;
    fixesDrawn = true;
    root.querySelectorAll<HTMLCanvasElement>('canvas[data-src]').forEach((cv) => {
      const im = new Image();
      im.onload = () => {
        const [x, y, w, h] = cv.dataset.crop ? cv.dataset.crop.split(',').map(Number) : [0, 0, im.naturalWidth, im.naturalHeight];
        cv.width = w;
        cv.height = h;
        cv.getContext('2d')?.drawImage(im, x, y, w, h, 0, 0, w, h);
      };
      im.src = cv.dataset.src ?? '';
    });
  };

  // -------------------------------------------------------------- views, loop, export
  root.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((b) => b.addEventListener('click', () => {
    view = b.dataset.view as typeof view;
    root.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((o) => {
      o.classList.toggle('is-active', o === b);
      o.setAttribute('aria-pressed', String(o === b));
    });
    $('sp-scenes').hidden = view !== 'scenes';
    $('sp-bosses').hidden = view !== 'bosses';
    $('sp-fixes').hidden = view !== 'fixes';
    if (view === 'bosses') syncBoss();
    if (view === 'fixes') drawFixes();
    ensureLoop();
  }));

  const shouldRun = (): boolean => tabActive && !document.hidden && playing && view !== 'fixes';
  const tick = (ts: number): void => {
    raf = 0;
    const dt = Math.min(0.05, Math.max(0, (ts - last) / 1000));
    last = ts;
    if (view === 'bosses') {
      bossMs = (bossMs + dt * 1000) % (entranceDuration(style) + 500);
      drawBoss();
    } else {
      sceneT += dt;
      const lines = STORY_SCENES[index].lines.length;
      if (autoplay && sceneT > Math.max(SCENE_LOOP_SEC, lines * LINE_SEC)) go(index + 1);
      else drawScene();
    }
    if (shouldRun()) raf = requestAnimationFrame(tick);
  };
  function ensureLoop(): void {
    if (raf || !shouldRun()) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  }

  const collect = (): { id: string; label: string; d: Decision }[] => [
    ...STORY_SCENES.map((s) => ({ id: s.id, label: `${s.code} ${s.title}`, d: get(s.id) })),
    { id: 'boss-entrance', label: 'Boss entrances', d: get('boss-entrance') },
    ...ART_FIXES.map((f) => ({ id: `fix-${f.id}`, label: `${f.id} ${f.title}`, d: get(`fix-${f.id}`) }))
  ];
  const touched = (d: Decision): boolean => d.verdict !== 'undecided' || Boolean(d.choice) || Boolean(d.note?.trim());
  const markdown = (): string => {
    const rows = collect().filter((r) => touched(r.d));
    const json = rows.map((r) => ({ id: r.id, verdict: r.d.verdict, ...(r.d.choice ? { choice: r.d.choice } : {}), ...(r.d.note?.trim() ? { note: r.d.note.trim() } : {}) }));
    return [
      '# Story pitch decisions',
      '',
      ...rows.map((r) => `- **${r.label}**: ${r.d.verdict}${r.d.choice ? `, choice \`${r.d.choice}\`` : ''}${r.d.note?.trim() ? `. ${r.d.note.trim()}` : ''}`),
      '',
      'Source: `src/studio/storyPitchCatalog.ts`',
      '',
      '```json',
      JSON.stringify({ schemaVersion: 1, pitch: 'birthday-heist', decisions: json }),
      '```'
    ].join('\n');
  };
  $('sp-copy').addEventListener('click', () => {
    const btn = $('sp-copy');
    navigator.clipboard.writeText(markdown()).then(
      () => { btn.textContent = 'COPIED'; },
      () => { btn.textContent = 'COPY FAILED'; }
    );
    window.setTimeout(() => { btn.textContent = 'COPY MARKDOWN'; }, 1600);
  });
  $('sp-issue').addEventListener('click', () => {
    let body = markdown();
    if (encodeURIComponent(body).length > MAX_ISSUE_BODY) {
      const short = collect().filter((r) => touched(r.d)).map((r) => `${r.id}: ${r.d.verdict}${r.d.choice ? ` / ${r.d.choice}` : ''}`).join('\n');
      body = `Notes were too long for a link. Use COPY MARKDOWN in Studio and paste the full version here.\n\n${short}`;
    }
    const url = `https://github.com/${REPO}/issues/new?title=${encodeURIComponent('Story pitch decisions: The Birthday Heist')}&body=${encodeURIComponent(body)}`;
    window.open(url, '_blank', 'noopener');
  });

  root.addEventListener('keydown', (e) => {
    if (view !== 'scenes' || e.target instanceof HTMLTextAreaElement) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      go(index + (e.key === 'ArrowRight' ? 1 : -1));
    }
  });
  opts.subscribeTabChange((id) => {
    tabActive = id === 'tab-storypitch';
    if (tabActive) drawScene();
    ensureLoop();
  });
  opts.subscribeVisibility(ensureLoop);
  opts.subscribeReducedMotion((reduced) => {
    if (!reduced) return;
    playing = false;
    autoplay = false;
    syncTransport();
  });

  go(0);
  syncSummary();
}
