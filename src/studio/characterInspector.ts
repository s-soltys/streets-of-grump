/**
 * Character Animation Inspector & Feedback Review Drawer for Dev Studio.
 *
 * - Displays ALL animations of a selected character playing in parallel with
 *   global & per-clip playback controls (Play/Pause, Prev/Next frame, Speed, Zoom, Flip X).
 * - Toggles individual animations on/off to focus your review.
 * - Combines the character's 4-frame animated speaking portrait (when available),
 *   showing both the live speaking/blink loop (via PortraitTalkController) and all
 *   4 individual frames side-by-side plus a Shout/Death Glare/Roar (f3) preview toggle.
 * - Persists Approve / Needs Change verdicts and notes to localStorage per character.
 * - Generates a pre-filled GitHub Issue URL (and Copy Markdown button) for
 *   `s-soltys/streets-of-grump` with structured review feedback.
 */

import { ITEM_DEFS } from '../data/items';
import {
  HAND_CLASPS_SHEET,
  HELD_WEAPON_FRAMES,
  HELD_WEAPONS_SHEET
} from '../data/spriteFrames';
import { resolveWeaponRigTransform, type WeaponRigTransform } from '../data/weaponSockets';
import { PortraitTalkController } from '../systems/PortraitTalkController';
import type { FighterId, WeaponType } from '../types/game';

const FEEDBACK_STORAGE_KEY = 'streets-of-grump-studio-feedback-v1';
const GITHUB_REPO_SLUG = 's-soltys/streets-of-grump';
const MAX_ENCODED_ISSUE_BODY_CHARS = 3600;

export type FeedbackVerdict = 'approved' | 'needs_change';

export interface FeedbackEntry {
  verdict?: FeedbackVerdict;
  note?: string;
  updatedAt: string;
}

export type CharacterFeedbackMap = Record<string, FeedbackEntry>;
type AllFeedbackStore = Record<string, CharacterFeedbackMap>;

export interface InspectorPortraitMeta {
  portraitKey: string;
  animPath: string;
  fallbackPath: string;
  moodLabels: readonly [string, string, string, string];
  sampleLine: string;
}

export interface InspectorAnimSpec {
  frames: readonly number[];
  fps: number;
  loop?: boolean;
  stateName?: string;
  defaultWeapon?: WeaponType;
  weaponGroup?: 'small' | 'big' | 'gun' | 'thrown';
}

export interface InspectorCharacterSpec {
  id: string;
  name: string;
  roleLabel: string;
  worldTag: string;
  category: string;
  path: string;
  cols: number;
  rows: number;
  frameWidth: number;
  frameHeight: number;
  footAnchorY?: number;
  animations: Record<string, InspectorAnimSpec>;
  animLabels?: Record<string, string>;
  defaultAnim: string;
}

export const CHARACTER_PORTRAIT_MAP: Readonly<Record<string, InspectorPortraitMeta>> = {
  danny: {
    portraitKey: 'portrait-danny',
    animPath: '../assets/art/portrait-danny-anim.png',
    fallbackPath: '../assets/art/portrait-danny.png',
    moodLabels: ['NEUTRAL (f0)', 'HALF-OPEN (f1)', 'OPEN TALK (f2)', 'BATTLE SHOUT (f3)'],
    sampleLine: 'TIME TO KICK BUTT AND ROCK GLASGOW! READY, BRIAN?'
  },
  brian: {
    portraitKey: 'portrait-brian',
    animPath: '../assets/art/portrait-brian-anim.png',
    fallbackPath: '../assets/art/portrait-brian.png',
    moodLabels: ['NEUTRAL (f0)', 'HALF-LID (f1)', 'CALM BLINK (f2)', 'DEATH GLARE (f3)'],
    sampleLine: '... (SILENT, CALM, LETHAL. EYES NEVER LEAVE THE TARGET.)'
  },
  arin: {
    portraitKey: 'portrait-arin',
    animPath: '../assets/art/portrait-arin-anim.png',
    fallbackPath: '../assets/art/portrait-arin.png',
    moodLabels: ['NEUTRAL (f0)', 'HALF-OPEN (f1)', 'OPEN TALK (f2)', 'GRUMP RAGE (f3)'],
    sampleLine: 'OH COME ON! MY CHIN IS NOT THAT POWERFUL... OKAY MAYBE!'
  },
  conehead: {
    portraitKey: 'portrait-boss_cone',
    animPath: '../assets/art/portrait-boss-conehead-anim.png',
    fallbackPath: '../assets/art/portrait-boss_cone.png',
    moodLabels: ['STERN SCOWL (f0)', 'HALF-OPEN (f1)', 'OPEN TALK (f2)', 'CONE LIGHTNING (f3)'],
    sampleLine: 'NONE SHALL CROSS THE TRAFFIC CONE OF GLASGOW!'
  },
  sven: {
    portraitKey: 'portrait-boss_sven',
    animPath: '../assets/art/portrait-boss-sven-anim.png',
    fallbackPath: '../assets/art/portrait-boss_sven.png',
    moodLabels: ['STOIC FROWN (f0)', 'HALF-OPEN (f1)', 'OPEN TALK (f2)', 'CLUB STROBE (f3)'],
    sampleLine: 'TONIGHT... NOT EVEN ON THE LIST. GO HOME.'
  },
  baki: {
    portraitKey: 'portrait-boss_baki',
    animPath: '../assets/art/portrait-boss-baki-anim.png',
    fallbackPath: '../assets/art/portrait-boss_baki.png',
    moodLabels: ['STOIC STARE (f0)', 'HALF-OPEN (f1)', 'OPEN TALK (f2)', 'DEMON-BRAIN (f3)'],
    sampleLine: 'INTERESTING... YOUR STANCE HAS ZERO WASTED MOTION.'
  },
  yujiro: {
    portraitKey: 'portrait-boss_yujiro',
    animPath: '../assets/art/portrait-boss-yujiro-anim.png',
    fallbackPath: '../assets/art/portrait-boss_yujiro.png',
    moodLabels: ['OGRE SMIRK (f0)', 'HALF-OPEN (f1)', 'OPEN TALK (f2)', 'CRIMSON ROAR (f3)'],
    sampleLine: 'KUKUKU... SHOW ME IF YOU CAN SURVIVE THE OGRE!'
  },
  jk: {
    portraitKey: 'portrait-jk',
    animPath: '../assets/art/portrait-boss-jk-anim.png',
    fallbackPath: '../assets/art/portrait-jk.png',
    moodLabels: ['PURSED SCOWL (f0)', 'HALF-OPEN (f1)', 'OPEN TALK (f2)', 'ARCANE ROAR (f3)'],
    sampleLine: 'I SHALL RETCON YOUR ENTIRE SOUNDTRACK INTO CANON!'
  },
  corvid_elder: {
    portraitKey: 'portrait-corvid_elder',
    animPath: '../assets/art/portrait-corvid-elder-anim.png',
    fallbackPath: '../assets/art/portrait-corvid_elder.png',
    moodLabels: ['SERENE BEAK (f0)', '2px HINGE (f1)', '5px HINGE (f2)', 'PROPHECY (f3)'],
    sampleLine: 'SEVENTEEN WINGS REMEMBER THE SONG OF THE RIFT.'
  }
};

function loadAllFeedback(): AllFeedbackStore {
  try {
    const raw = window.localStorage.getItem(FEEDBACK_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as AllFeedbackStore) : {};
  } catch {
    return {};
  }
}

function saveAllFeedback(store: AllFeedbackStore): void {
  try {
    window.localStorage.setItem(FEEDBACK_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors
  }
}

export function getCharacterFeedbackCounts(charId: string): { approved: number; needsChange: number; notes: number } {
  const store = loadAllFeedback();
  const map = store[charId] ?? {};
  let approved = 0;
  let needsChange = 0;
  let notes = 0;
  for (const entry of Object.values(map)) {
    if (entry.verdict === 'approved') approved += 1;
    else if (entry.verdict === 'needs_change') needsChange += 1;
    if (entry.note && entry.note.trim().length > 0) notes += 1;
  }
  return { approved, needsChange, notes };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildFeedbackMarkdown(
  spec: InspectorCharacterSpec,
  charMap: CharacterFeedbackMap,
  portraitMeta?: InspectorPortraitMeta
): string {
  const animKeys = Object.keys(spec.animations);
  const needsChange: Array<{ label: string; key: string; note: string }> = [];
  const approved: Array<{ label: string; key: string; note: string }> = [];
  const notedOnly: Array<{ label: string; key: string; note: string }> = [];

  const allItems: Array<{ key: string; label: string }> = animKeys.map((k) => ({
    key: `anim:${k}`,
    label: `${spec.animLabels?.[k] ?? k} (\`${k}\`)`
  }));
  if (portraitMeta) {
    allItems.push({ key: 'portrait:speaking', label: 'Speaking Portrait Loop (`0->1->2->1->0`)' });
    for (let f = 0; f < 4; f++) {
      allItems.push({ key: `portrait:f${f}`, label: `Portrait Frame: ${portraitMeta.moodLabels[f]}` });
    }
  }

  for (const item of allItems) {
    const entry = charMap[item.key];
    if (!entry) continue;
    const note = (entry.note ?? '').trim();
    if (entry.verdict === 'needs_change') needsChange.push({ ...item, note });
    else if (entry.verdict === 'approved') approved.push({ ...item, note });
    else if (note.length > 0) notedOnly.push({ ...item, note });
  }

  const lines: string[] = [
    `## Animation & Portrait Review: ${spec.name}`,
    '',
    `- **Character ID:** \`${spec.id}\``,
    `- **Category:** \`${spec.category}\` (${spec.roleLabel} · ${spec.worldTag})`,
    `- **Sprite Sheet:** \`${spec.path.replace(/^\.\.\//, 'public/')}\` (${spec.cols}×${spec.rows} grid, ${spec.frameWidth}×${spec.frameHeight}px cells)`,
  ];
  if (portraitMeta) {
    lines.push(`- **Portrait Sheet:** \`${portraitMeta.animPath.replace(/^\.\.\//, 'public/')}\` (4×1 of 96×96px)`);
  }
  lines.push(
    `- **Summary:** ${approved.length} approved · ${needsChange.length} needs change · ${allItems.length - approved.length - needsChange.length} unreviewed`,
    ''
  );

  if (needsChange.length > 0) {
    lines.push('### Needs Change');
    for (const item of needsChange) {
      lines.push(`- [ ] **${item.label}**${item.note ? ` — ${item.note}` : ''}`);
    }
    lines.push('');
  }
  if (notedOnly.length > 0) {
    lines.push('### Notes');
    for (const item of notedOnly) {
      lines.push(`- **${item.label}** — ${item.note}`);
    }
    lines.push('');
  }
  if (approved.length > 0) {
    lines.push('### Approved');
    for (const item of approved) {
      lines.push(`- [x] ${item.label}${item.note ? ` — ${item.note}` : ''}`);
    }
    lines.push('');
  }
  if (needsChange.length === 0 && approved.length === 0 && notedOnly.length === 0) {
    lines.push('_No verdicts recorded yet. Add your feedback below._', '');
  }

  lines.push('---', '_Generated from Streets of Grump Dev Studio Character Inspector._');
  return lines.join('\n');
}

export interface InspectorController {
  open(charId: string): void;
  close(): void;
}

interface ClipRuntime {
  key: string;
  label: string;
  frames: readonly number[];
  fps: number;
  loop: boolean;
  stateName: string;
  defaultWeapon?: WeaponType;
  step: number;
  accumMs: number;
  paused: boolean;
  hiddenByToggle: boolean;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  readout: HTMLElement;
  weaponBadge: HTMLElement;
  tile: HTMLElement;
  toggleChip: HTMLButtonElement;
}

export function createCharacterInspector(
  getSpecs: () => InspectorCharacterSpec[],
  onFeedbackChange?: (charId: string) => void
): InspectorController {
  const modal = document.createElement('dialog');
  modal.id = 'char-inspector-modal';
  modal.className = 'inspector-modal';
  modal.setAttribute('aria-label', 'Character Animation Inspector');
  modal.innerHTML = `
    <div class="inspector-shell">
      <header class="inspector-head">
        <div class="inspector-title-wrap">
          <button type="button" class="studio-btn" id="insp-prev-char" title="Previous character">&lt; PREV</button>
          <div>
            <h2 id="insp-char-name">CHARACTER</h2>
            <p class="studio-subtitle" id="insp-char-meta"></p>
          </div>
          <button type="button" class="studio-btn" id="insp-next-char" title="Next character">NEXT &gt;</button>
        </div>
        <div class="inspector-head-actions">
          <span class="inspector-summary-pill" id="insp-summary-pill">0 approved · 0 changes</span>
          <button type="button" class="studio-btn" id="insp-copy-md">COPY MARKDOWN</button>
          <a class="studio-btn studio-btn--primary" id="insp-open-issue" href="#" target="_blank" rel="noopener">OPEN GITHUB ISSUE</a>
          <button type="button" class="studio-btn" id="insp-clear-fb" title="Clear saved feedback for this character">CLEAR</button>
          <button type="button" class="studio-btn" id="insp-close" aria-label="Close inspector">CLOSE [ESC]</button>
        </div>
      </header>

      <div class="inspector-toolbar">
        <div class="controls-row">
          <button type="button" class="studio-btn" id="insp-play-toggle" aria-pressed="true">PLAYING</button>
          <label class="ctrl-label" for="insp-speed">
            SPEED
            <select id="insp-speed">
              <option value="0.5">0.5x</option>
              <option value="1" selected>1x</option>
              <option value="1.5">1.5x</option>
            </select>
          </label>
          <label class="ctrl-label" for="insp-zoom">
            ZOOM
            <select id="insp-zoom">
              <option value="1">1x</option>
              <option value="1.5">1.5x</option>
              <option value="2" selected>2x</option>
              <option value="3">3x</option>
            </select>
          </label>
          <label class="ctrl-label" for="insp-weapon-mode" id="insp-weapon-wrap" hidden>
            WEAPON
            <select id="insp-weapon-mode">
              <option value="auto" selected>Auto (Small + Big + Gun)</option>
              <option value="none">Unarmed Only (Raw Sprite)</option>
              <option value="hero_sword">All: Small (Hero Sword)</option>
              <option value="cone_bat">All: Small (Cone Bat)</option>
              <option value="buster_blade">All: Big (Buster Blade)</option>
              <option value="lead_pipe">All: Big (Lead Pipe)</option>
              <option value="synth_blaster">All: Ranged (Synth Blaster)</option>
              <option value="berlin_smg">All: Ranged (Berlin SMG)</option>
              <option value="kunai_pack">All: Thrown (Kunai Pack)</option>
            </select>
          </label>
          <button type="button" class="studio-btn" id="insp-flip-x" aria-pressed="false">FLIP X</button>
          <button type="button" class="studio-btn" id="insp-grid" aria-pressed="true">GRID</button>
          <button type="button" class="studio-btn" id="insp-show-all">SHOW ALL CLIPS</button>
          <span class="studio-subtitle" id="insp-status-msg"></span>
        </div>
        <div class="chip-row" id="insp-clip-toggles" role="group" aria-label="Toggle visible animations"></div>
      </div>

      <div class="inspector-body">
        <section class="inspector-portraits" id="insp-portrait-section" hidden></section>
        <section class="inspector-portraits" id="insp-grapple-lab" hidden>
          <div class="inspector-section-head">
            <h3 class="section-heading" style="margin:0;">PAIRED GRAPPLE CHOREOGRAPHY LAB (LIVE 60FPS)</h3>
            <span class="studio-subtitle" id="insp-grapple-readout">HERO f89 · VICTIM f24 · CLINCH</span>
          </div>
          <div class="insp-portrait-row" style="align-items:center;gap:14px;flex-wrap:wrap;">
            <canvas id="insp-grapple-canvas" width="340" height="164" style="width:510px;max-width:100%;height:auto;image-rendering:pixelated;border:1px solid #2b3556;border-radius:6px;background:#0e1324;"></canvas>
            <div style="display:flex;flex-direction:column;gap:8px;min-width:200px;">
              <label class="ctrl-label" for="insp-grapple-mode">
                THROW MODE
                <select id="insp-grapple-mode">
                  <option value="back_suplex" selected>Overhead Back-Throw</option>
                  <option value="forward_heave">Forward Heave</option>
                  <option value="power_slam">Power Slam</option>
                  <option value="vault_behind">Vault Behind + Suplex</option>
                </select>
              </label>
              <button type="button" class="studio-btn" id="insp-grapple-play" aria-pressed="true">PLAYING</button>
              <p class="studio-subtitle" style="margin:0;line-height:1.4;">Shows grab reach, struggle clinch (24/25), knee x2 + gut recoil (90/26), overhead hoist (91/27), and bowling spin (26/54 + 28).</p>
            </div>
          </div>
        </section>
        <section class="inspector-clips-wrap">
          <div class="inspector-section-head">
            <h3 class="section-heading" style="margin:0;">ALL ANIMATIONS (PARALLEL VIEW)</h3>
            <span class="studio-subtitle">Click a chip above to toggle visibility · Review each clip &amp; save feedback</span>
          </div>
          <div class="inspector-clips-grid" id="insp-clips-grid"></div>
        </section>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  const prevCharBtn = modal.querySelector<HTMLButtonElement>('#insp-prev-char')!;
  const nextCharBtn = modal.querySelector<HTMLButtonElement>('#insp-next-char')!;
  const nameEl = modal.querySelector<HTMLElement>('#insp-char-name')!;
  const metaEl = modal.querySelector<HTMLElement>('#insp-char-meta')!;
  const summaryPill = modal.querySelector<HTMLElement>('#insp-summary-pill')!;
  const copyMdBtn = modal.querySelector<HTMLButtonElement>('#insp-copy-md')!;
  const openIssueLink = modal.querySelector<HTMLAnchorElement>('#insp-open-issue')!;
  const clearFbBtn = modal.querySelector<HTMLButtonElement>('#insp-clear-fb')!;
  const closeBtn = modal.querySelector<HTMLButtonElement>('#insp-close')!;
  const playBtn = modal.querySelector<HTMLButtonElement>('#insp-play-toggle')!;
  const speedSel = modal.querySelector<HTMLSelectElement>('#insp-speed')!;
  const zoomSel = modal.querySelector<HTMLSelectElement>('#insp-zoom')!;
  const weaponWrap = modal.querySelector<HTMLElement>('#insp-weapon-wrap')!;
  const weaponSel = modal.querySelector<HTMLSelectElement>('#insp-weapon-mode')!;
  const flipBtn = modal.querySelector<HTMLButtonElement>('#insp-flip-x')!;
  const gridBtn = modal.querySelector<HTMLButtonElement>('#insp-grid')!;
  const showAllBtn = modal.querySelector<HTMLButtonElement>('#insp-show-all')!;
  const statusEl = modal.querySelector<HTMLElement>('#insp-status-msg')!;
  const togglesWrap = modal.querySelector<HTMLElement>('#insp-clip-toggles')!;
  const portraitSection = modal.querySelector<HTMLElement>('#insp-portrait-section')!;
  const grappleLabSection = modal.querySelector<HTMLElement>('#insp-grapple-lab')!;
  const grappleCanvas = modal.querySelector<HTMLCanvasElement>('#insp-grapple-canvas')!;
  const grappleCtx = grappleCanvas.getContext('2d')!;
  grappleCtx.imageSmoothingEnabled = false;
  const grappleReadout = modal.querySelector<HTMLElement>('#insp-grapple-readout')!;
  const grappleModeSel = modal.querySelector<HTMLSelectElement>('#insp-grapple-mode')!;
  const grapplePlayBtn = modal.querySelector<HTMLButtonElement>('#insp-grapple-play')!;
  const clipsGrid = modal.querySelector<HTMLElement>('#insp-clips-grid')!;

  const labHeroImg = new Image();
  labHeroImg.src = '../assets/sprites/hero-danny.png';
  const labVictimImg = new Image();
  labVictimImg.src = '../assets/sprites/enemy-corner.png';
  let grapplePlaying = true;
  let grappleTimeMs = 0;
  grapplePlayBtn.addEventListener('click', () => {
    grapplePlaying = !grapplePlaying;
    grapplePlayBtn.setAttribute('aria-pressed', String(grapplePlaying));
    grapplePlayBtn.textContent = grapplePlaying ? 'PLAYING' : 'PAUSED';
  });

  let currentSpec: InspectorCharacterSpec | null = null;
  let currentPortraitMeta: InspectorPortraitMeta | undefined;
  let spriteImg: HTMLImageElement | null = null;
  const heldWeaponsImg = new Image();
  heldWeaponsImg.src = '../assets/sprites/held-weapons.png';
  const handClaspsImg = new Image();
  handClaspsImg.src = '../assets/sprites/hand-clasps.png';
  let portraitAnimImg: HTMLImageElement | null = null;
  let portraitFallbackImg: HTMLImageElement | null = null;
  let portraitSpeakingCanvas: HTMLCanvasElement | null = null;
  let portraitSpeakingCtx: CanvasRenderingContext2D | null = null;
  let portraitSpeakingReadout: HTMLElement | null = null;
  let portraitShoutForced = false;
  const talkCtrl = new PortraitTalkController();
  let talkIdleMs = 0;

  let clips: ClipRuntime[] = [];
  let globalPlaying = true;
  let speed = 1;
  let zoom = 2;
  let weaponMode: 'auto' | 'none' | WeaponType = 'auto';
  let flipX = false;
  let showGrid = true;
  let rafId: number | null = null;
  let lastTs = performance.now();

  const rigScratch: WeaponRigTransform = {
    visible: false,
    x: 0,
    y: 0,
    angleDeg: 0,
    worldAngleDeg: 0,
    weaponDepthOff: 0.45,
    claspDepthOff: 0.55,
    claspVisible: false,
    handClaspRow: 0,
    claspStyle: 0,
    claspFrame: 0,
    behindBody: false,
    muzzleX: 0,
    muzzleY: 0
  };

  const feedbackStore = loadAllFeedback();

  const getCharMap = (charId: string): CharacterFeedbackMap => {
    if (!feedbackStore[charId]) feedbackStore[charId] = {};
    return feedbackStore[charId];
  };

  const setFeedback = (charId: string, itemKey: string, patch: { verdict?: FeedbackVerdict | null; note?: string }) => {
    const map = getCharMap(charId);
    const prev = map[itemKey] ?? { updatedAt: new Date().toISOString() };
    const next: FeedbackEntry = { ...prev, updatedAt: new Date().toISOString() };
    if (patch.verdict === null) delete next.verdict;
    else if (patch.verdict !== undefined) next.verdict = patch.verdict;
    if (patch.note !== undefined) next.note = patch.note;

    if (!next.verdict && (!next.note || next.note.trim() === '')) {
      delete map[itemKey];
    } else {
      map[itemKey] = next;
    }
    saveAllFeedback(feedbackStore);
    syncSummaryAndIssueLink();
    onFeedbackChange?.(charId);
  };

  const syncSummaryAndIssueLink = () => {
    if (!currentSpec) return;
    const counts = getCharacterFeedbackCounts(currentSpec.id);
    summaryPill.textContent = `${counts.approved} approved · ${counts.needsChange} changes${counts.notes > 0 ? ` · ${counts.notes} notes` : ''}`;

    const md = buildFeedbackMarkdown(currentSpec, getCharMap(currentSpec.id), currentPortraitMeta);
    const trimmed =
      encodeURIComponent(md).length > MAX_ENCODED_ISSUE_BODY_CHARS
        ? `${md.slice(0, 1800)}\n\n_(Truncated — click COPY MARKDOWN in Studio for full feedback.)_`
        : md;
    const title = `[Studio Review] ${currentSpec.name} (${currentSpec.id}) — ${counts.needsChange > 0 ? `${counts.needsChange} animation change(s)` : 'review feedback'}`;
    openIssueLink.href = `https://github.com/${GITHUB_REPO_SLUG}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(trimmed)}&labels=${encodeURIComponent('art,studio-feedback')}`;
  };

  const attachFeedbackControls = (parent: HTMLElement, charId: string, itemKey: string, label: string) => {
    const map = getCharMap(charId);
    const entry = map[itemKey];

    const wrap = document.createElement('div');
    wrap.className = 'insp-fb-bar';
    wrap.innerHTML = `
      <div class="insp-fb-btns">
        <button type="button" class="insp-fb-btn insp-fb-approve${entry?.verdict === 'approved' ? ' is-active' : ''}" aria-pressed="${entry?.verdict === 'approved'}" title="Approve ${escapeHtml(label)}">APPROVE</button>
        <button type="button" class="insp-fb-btn insp-fb-change${entry?.verdict === 'needs_change' ? ' is-active' : ''}" aria-pressed="${entry?.verdict === 'needs_change'}" title="Request changes for ${escapeHtml(label)}">CHANGE</button>
      </div>
      <textarea class="insp-fb-note" rows="2" placeholder="Optional feedback note..." aria-label="Feedback note for ${escapeHtml(label)}">${escapeHtml(entry?.note ?? '')}</textarea>
    `;

    const approveBtn = wrap.querySelector<HTMLButtonElement>('.insp-fb-approve')!;
    const changeBtn = wrap.querySelector<HTMLButtonElement>('.insp-fb-change')!;
    const noteEl = wrap.querySelector<HTMLTextAreaElement>('.insp-fb-note')!;
    const cardRoot = parent.closest('.insp-clip-tile, .insp-portrait-card') as HTMLElement | null;

    const syncCardState = () => {
      const cur = getCharMap(charId)[itemKey];
      const isApp = cur?.verdict === 'approved';
      const isChg = cur?.verdict === 'needs_change';
      approveBtn.classList.toggle('is-active', isApp);
      approveBtn.setAttribute('aria-pressed', String(isApp));
      changeBtn.classList.toggle('is-active', isChg);
      changeBtn.setAttribute('aria-pressed', String(isChg));
      cardRoot?.classList.toggle('is-approved', isApp);
      cardRoot?.classList.toggle('is-needs-change', isChg);
    };

    approveBtn.addEventListener('click', () => {
      const cur = getCharMap(charId)[itemKey]?.verdict;
      setFeedback(charId, itemKey, { verdict: cur === 'approved' ? null : 'approved' });
      syncCardState();
    });
    changeBtn.addEventListener('click', () => {
      const cur = getCharMap(charId)[itemKey]?.verdict;
      setFeedback(charId, itemKey, { verdict: cur === 'needs_change' ? null : 'needs_change' });
      syncCardState();
      if (getCharMap(charId)[itemKey]?.verdict === 'needs_change') noteEl.focus();
    });
    noteEl.addEventListener('input', () => {
      setFeedback(charId, itemKey, { note: noteEl.value });
      syncCardState();
    });

    parent.appendChild(wrap);
    syncCardState();
  };

  const syncZoomSizes = () => {
    if (!currentSpec) return;
    const { frameWidth, frameHeight, category } = currentSpec;
    const padX = category === 'hero' ? 16 : 0;
    const padTop = category === 'hero' ? 10 : 0;
    const cw = frameWidth + padX * 2;
    const ch = frameHeight + padTop;
    const effZoom = frameWidth <= 24 ? Math.max(zoom * 2, 4) : frameWidth <= 64 ? Math.max(zoom, 2) : zoom;
    for (const c of clips) {
      c.canvas.width = cw;
      c.canvas.height = ch;
      c.canvas.style.width = `${Math.round(cw * effZoom)}px`;
      c.canvas.style.height = `${Math.round(ch * effZoom)}px`;
    }
  };

  const resolveClipWeapon = (clip: ClipRuntime): WeaponType | undefined => {
    if (!currentSpec || currentSpec.category !== 'hero') return undefined;
    if (weaponMode === 'none') return undefined;
    if (weaponMode === 'auto') return clip.defaultWeapon;
    return weaponMode;
  };

  const drawHeldWeapon = (ctx: CanvasRenderingContext2D, weapon: WeaponType, rig: WeaponRigTransform) => {
    if (!heldWeaponsImg.complete || heldWeaponsImg.naturalWidth <= 0) return;
    const col = HELD_WEAPON_FRAMES[weapon];
    const def = ITEM_DEFS[weapon];
    const gripX = def.gripX ?? HELD_WEAPONS_SHEET.gripX;
    const gripY = def.gripY ?? HELD_WEAPONS_SHEET.gripY;
    const cellW = heldWeaponsImg.naturalWidth / HELD_WEAPONS_SHEET.cols;
    const cellH = heldWeaponsImg.naturalHeight;
    ctx.save();
    ctx.translate(rig.x, rig.y);
    ctx.rotate((rig.angleDeg * Math.PI) / 180);
    ctx.drawImage(
      heldWeaponsImg,
      col * cellW,
      0,
      cellW,
      cellH,
      -gripX,
      -gripY,
      HELD_WEAPONS_SHEET.frameWidth,
      HELD_WEAPONS_SHEET.frameHeight
    );
    ctx.restore();
  };

  const drawHandClasp = (ctx: CanvasRenderingContext2D, rig: WeaponRigTransform) => {
    if (!rig.claspVisible || !handClaspsImg.complete || handClaspsImg.naturalWidth <= 0) return;
    const cellW = handClaspsImg.naturalWidth / HAND_CLASPS_SHEET.cols;
    const cellH = handClaspsImg.naturalHeight / HAND_CLASPS_SHEET.rows;
    const col = rig.claspFrame % HAND_CLASPS_SHEET.cols;
    const row = Math.floor(rig.claspFrame / HAND_CLASPS_SHEET.cols);
    ctx.save();
    ctx.translate(rig.x, rig.y);
    ctx.rotate((rig.angleDeg * Math.PI) / 180);
    ctx.drawImage(
      handClaspsImg,
      col * cellW,
      row * cellH,
      cellW,
      cellH,
      -HAND_CLASPS_SHEET.frameWidth / 2,
      -HAND_CLASPS_SHEET.frameHeight / 2,
      HAND_CLASPS_SHEET.frameWidth,
      HAND_CLASPS_SHEET.frameHeight
    );
    ctx.restore();
  };

  const drawFrame = (
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    spec: InspectorCharacterSpec,
    clip: ClipRuntime,
    frameIdx: number,
    stepInAnim: number,
    nowMs: number,
    mirror: boolean,
    grid: boolean
  ) => {
    const { cols, frameWidth: fw, frameHeight: fh, category } = spec;
    const padX = category === 'hero' ? 16 : 0;
    const padTop = category === 'hero' ? 10 : 0;
    const cw = fw + padX * 2;
    const ch = fh + padTop;
    const footAnchorY = spec.footAnchorY ?? fh - 6;
    ctx.clearRect(0, 0, cw, ch);
    if (grid) {
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(Math.floor(cw / 2) + 0.5, 0);
      ctx.lineTo(Math.floor(cw / 2) + 0.5, ch);
      ctx.moveTo(0, padTop + footAnchorY + 0.5);
      ctx.lineTo(cw, padTop + footAnchorY + 0.5);
      ctx.stroke();
    }
    const weapon = resolveClipWeapon(clip);
    const rig =
      weapon && category === 'hero'
        ? resolveWeaponRigTransform(
            {
              heroId: spec.id as FighterId,
              state: clip.stateName,
              frameIdx,
              progress: clip.frames.length > 1 ? stepInAnim / (clip.frames.length - 1) : 0,
              timeMs: nowMs,
              facing: 1,
              anchorX: padX + fw / 2,
              anchorY: padTop + footAnchorY,
              gripArchetype: ITEM_DEFS[weapon].gripArchetype ?? 'melee_light',
              weaponId: weapon,
              gripX: ITEM_DEFS[weapon].gripX,
              gripY: ITEM_DEFS[weapon].gripY,
              muzzleX: ITEM_DEFS[weapon].muzzleX,
              muzzleY: ITEM_DEFS[weapon].muzzleY,
              recoilPx: frameIdx === 59 ? (ITEM_DEFS[weapon].rangedProfile?.recoilPx ?? 3) : 0
            },
            rigScratch
          )
        : null;

    const sx = (frameIdx % cols) * fw;
    const sy = Math.floor(frameIdx / cols) * fh;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (mirror) {
      ctx.translate(cw, 0);
      ctx.scale(-1, 1);
    }
    if (weapon && rig && rig.visible && rig.behindBody) {
      drawHeldWeapon(ctx, weapon, rig);
    }
    ctx.drawImage(img, sx, sy, fw, fh, padX, padTop, fw, fh);
    if (weapon && rig && rig.visible) {
      if (!rig.behindBody) {
        drawHeldWeapon(ctx, weapon, rig);
      }
      drawHandClasp(ctx, rig);
    }
    ctx.restore();
  };

  const renderPortraitSection = (spec: InspectorCharacterSpec) => {
    portraitSection.innerHTML = '';
    portraitSpeakingCanvas = null;
    portraitSpeakingCtx = null;
    portraitSpeakingReadout = null;
    portraitAnimImg = null;
    portraitFallbackImg = null;
    portraitShoutForced = false;

    const pMeta = CHARACTER_PORTRAIT_MAP[spec.id];
    currentPortraitMeta = pMeta;
    if (!pMeta) {
      portraitSection.hidden = true;
      return;
    }

    portraitSection.hidden = false;
    portraitSection.innerHTML = `
      <div class="inspector-section-head">
        <h3 class="section-heading" style="margin:0;">PORTRAITS &amp; SPEAKING ANIMATION (96×96 · 4 FRAMES)</h3>
        <button type="button" class="studio-btn portrait-shout-btn" id="insp-shout-toggle" aria-pressed="false">PREVIEW f3 SHOUT / GLARE</button>
      </div>
      <div class="insp-portrait-row"></div>
    `;

    const row = portraitSection.querySelector<HTMLElement>('.insp-portrait-row')!;
    const shoutBtn = portraitSection.querySelector<HTMLButtonElement>('#insp-shout-toggle')!;
    shoutBtn.addEventListener('click', () => {
      portraitShoutForced = !portraitShoutForced;
      shoutBtn.setAttribute('aria-pressed', String(portraitShoutForced));
    });

    const animImg = new Image();
    const fbImg = new Image();
    portraitAnimImg = animImg;
    portraitFallbackImg = fbImg;

    // 1. Live speaking portrait card
    const speakCard = document.createElement('article');
    speakCard.className = 'insp-portrait-card insp-portrait-card--live';
    speakCard.innerHTML = `
      <div class="insp-clip-head">
        <strong>SPEAKING LOOP</strong>
        <span class="frame-readout" id="insp-speak-readout">f0</span>
      </div>
      <div class="insp-portrait-stage"></div>
    `;
    const speakCanvas = document.createElement('canvas');
    speakCanvas.width = 96;
    speakCanvas.height = 96;
    speakCanvas.style.width = '144px';
    speakCanvas.style.height = '144px';
    const speakCtx = speakCanvas.getContext('2d')!;
    speakCtx.imageSmoothingEnabled = false;
    speakCard.querySelector('.insp-portrait-stage')!.appendChild(speakCanvas);
    portraitSpeakingCanvas = speakCanvas;
    portraitSpeakingCtx = speakCtx;
    portraitSpeakingReadout = speakCard.querySelector<HTMLElement>('#insp-speak-readout')!;
    attachFeedbackControls(speakCard, spec.id, 'portrait:speaking', 'Speaking Loop');
    row.appendChild(speakCard);

    // 2. All 4 individual frames side-by-side
    const frameCanvases: Array<{ canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; fi: number }> = [];
    for (let fi = 0; fi < 4; fi++) {
      const fCard = document.createElement('article');
      fCard.className = 'insp-portrait-card';
      fCard.innerHTML = `
        <div class="insp-clip-head">
          <strong>${escapeHtml(pMeta.moodLabels[fi])}</strong>
        </div>
        <div class="insp-portrait-stage"></div>
      `;
      const fc = document.createElement('canvas');
      fc.width = 96;
      fc.height = 96;
      fc.style.width = '96px';
      fc.style.height = '96px';
      const fctx = fc.getContext('2d')!;
      fctx.imageSmoothingEnabled = false;
      fCard.querySelector('.insp-portrait-stage')!.appendChild(fc);
      attachFeedbackControls(fCard, spec.id, `portrait:f${fi}`, pMeta.moodLabels[fi]);
      row.appendChild(fCard);
      frameCanvases.push({ canvas: fc, ctx: fctx, fi });
    }

    const drawStaticFrames = () => {
      const useAnim = animImg.complete && animImg.naturalWidth >= 384;
      const useFb = fbImg.complete && fbImg.naturalWidth > 0;
      for (const { ctx, fi } of frameCanvases) {
        ctx.clearRect(0, 0, 96, 96);
        if (useAnim) {
          ctx.drawImage(animImg, fi * 96, 0, 96, 96, 0, 0, 96, 96);
        } else if (useFb && fi === 0) {
          ctx.drawImage(fbImg, 0, 0, 96, 96);
        }
      }
    };

    animImg.addEventListener('load', drawStaticFrames);
    fbImg.addEventListener('load', drawStaticFrames);
    animImg.src = pMeta.animPath;
    fbImg.src = pMeta.fallbackPath;

    talkCtrl.startLine(pMeta.portraitKey, pMeta.sampleLine, 0);
    talkIdleMs = 0;
  };

  const renderCharacter = (spec: InspectorCharacterSpec) => {
    currentSpec = spec;
    weaponWrap.hidden = spec.category !== 'hero';
    weaponSel.value = weaponMode;
    nameEl.textContent = spec.name;
    metaEl.textContent = `${spec.roleLabel} · ${spec.worldTag} · ${spec.frameWidth}×${spec.frameHeight}px · ${Object.keys(spec.animations).length} animations`;
    statusEl.textContent = '';

    spriteImg = new Image();
    spriteImg.src = spec.path;

    renderPortraitSection(spec);

    const showGrappleLab =
      (spec.category === 'hero' && spec.cols >= 10) ||
      (spec.category === 'enemy' && spec.cols >= 6 && spec.rows >= 5);
    grappleLabSection.hidden = !showGrappleLab;
    if (showGrappleLab) {
      grappleTimeMs = 0;
      if (spec.category === 'hero') {
        labHeroImg.src = spec.path;
        labVictimImg.src = '../assets/sprites/enemy-corner.png';
      } else {
        labHeroImg.src = '../assets/sprites/hero-danny.png';
        labVictimImg.src = spec.path;
      }
    }

    togglesWrap.innerHTML = '';
    clipsGrid.innerHTML = '';
    clips = [];

    for (const [key, anim] of Object.entries(spec.animations)) {
      const label = spec.animLabels?.[key] ?? key;

      const toggleChip = document.createElement('button');
      toggleChip.type = 'button';
      toggleChip.className = 'chip is-active';
      toggleChip.setAttribute('aria-pressed', 'true');
      toggleChip.textContent = `${label} (${anim.frames.length}f)`;
      togglesWrap.appendChild(toggleChip);

      const tile = document.createElement('article');
      tile.className = 'insp-clip-tile';
      tile.innerHTML = `
        <div class="insp-clip-head">
          <div>
            <strong>${escapeHtml(label)}</strong>
            <span class="insp-clip-sub">${escapeHtml(key)} · ${anim.fps} fps · ${anim.frames.length}f</span>
          </div>
          <div class="insp-clip-ctrl">
            <button type="button" class="anim-pill insp-step-prev" title="Previous frame">-1</button>
            <button type="button" class="anim-pill insp-clip-pause" aria-pressed="false" title="Pause/resume this clip">II</button>
            <button type="button" class="anim-pill insp-step-next" title="Next frame">+1</button>
          </div>
        </div>
        <div class="insp-clip-stage"></div>
        <div class="insp-clip-meta">
          <span class="frame-readout">f${anim.frames[0] ?? 0}</span>
          <span class="tag tag--v3 insp-weapon-badge" hidden></span>
        </div>
      `;

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d')!;
      ctx.imageSmoothingEnabled = false;
      tile.querySelector('.insp-clip-stage')!.appendChild(canvas);

      const readout = tile.querySelector<HTMLElement>('.frame-readout')!;
      const weaponBadge = tile.querySelector<HTMLElement>('.insp-weapon-badge')!;
      const pauseBtn = tile.querySelector<HTMLButtonElement>('.insp-clip-pause')!;
      const prevBtn = tile.querySelector<HTMLButtonElement>('.insp-step-prev')!;
      const nextBtn = tile.querySelector<HTMLButtonElement>('.insp-step-next')!;

      const runtime: ClipRuntime = {
        key,
        label,
        frames: anim.frames,
        fps: anim.fps || 8,
        loop: anim.loop !== false,
        stateName: anim.stateName ?? key,
        defaultWeapon: anim.defaultWeapon,
        step: 0,
        accumMs: 0,
        paused: false,
        hiddenByToggle: false,
        canvas,
        ctx,
        readout,
        weaponBadge,
        tile,
        toggleChip
      };

      toggleChip.addEventListener('click', () => {
        runtime.hiddenByToggle = !runtime.hiddenByToggle;
        tile.hidden = runtime.hiddenByToggle;
        toggleChip.classList.toggle('is-active', !runtime.hiddenByToggle);
        toggleChip.setAttribute('aria-pressed', String(!runtime.hiddenByToggle));
      });

      pauseBtn.addEventListener('click', () => {
        runtime.paused = !runtime.paused;
        pauseBtn.setAttribute('aria-pressed', String(runtime.paused));
        pauseBtn.textContent = runtime.paused ? '>' : 'II';
      });
      prevBtn.addEventListener('click', () => {
        runtime.paused = true;
        pauseBtn.setAttribute('aria-pressed', 'true');
        pauseBtn.textContent = '>';
        runtime.step = (runtime.step - 1 + runtime.frames.length) % runtime.frames.length;
      });
      nextBtn.addEventListener('click', () => {
        runtime.paused = true;
        pauseBtn.setAttribute('aria-pressed', 'true');
        pauseBtn.textContent = '>';
        runtime.step = (runtime.step + 1) % runtime.frames.length;
      });

      attachFeedbackControls(tile, spec.id, `anim:${key}`, label);
      clipsGrid.appendChild(tile);
      clips.push(runtime);
    }

    syncZoomSizes();
    syncSummaryAndIssueLink();
  };

  const tick = (ts: number) => {
    rafId = null;
    if (!modal.open || !currentSpec) return;
    const dtMs = Math.min(50, Math.max(0, ts - lastTs));
    lastTs = ts;

    // 1. Draw all animation clips in parallel
    const ready = spriteImg && spriteImg.complete && spriteImg.naturalWidth > 0;
    for (const c of clips) {
      if (c.hiddenByToggle) continue;
      if (globalPlaying && !c.paused && c.frames.length > 1) {
        const frameMs = 1000 / Math.max(1, c.fps * speed);
        c.accumMs += dtMs;
        while (c.accumMs >= frameMs) {
          c.accumMs -= frameMs;
          c.step = (c.step + 1) % c.frames.length;
        }
      }
      const frameIdx = c.frames[c.step] ?? 0;
      const activeWeapon = resolveClipWeapon(c);
      c.readout.textContent = `${c.step + 1}/${c.frames.length} · cell f${frameIdx}`;
      if (activeWeapon) {
        c.weaponBadge.hidden = false;
        c.weaponBadge.textContent = ITEM_DEFS[activeWeapon].label.toUpperCase();
      } else {
        c.weaponBadge.hidden = true;
      }
      if (ready && spriteImg) {
        drawFrame(
          c.ctx,
          spriteImg,
          currentSpec,
          c,
          frameIdx,
          c.step,
          ts,
          flipX,
          showGrid
        );
      }
    }

    // 2. Draw live speaking portrait loop
    if (portraitSpeakingCanvas && portraitSpeakingCtx && currentPortraitMeta) {
      const useAnim = portraitAnimImg && portraitAnimImg.complete && portraitAnimImg.naturalWidth >= 384;
      const useFb = portraitFallbackImg && portraitFallbackImg.complete && portraitFallbackImg.naturalWidth > 0;
      let frame = 0;
      if (portraitShoutForced) {
        frame = 3;
      } else if (globalPlaying) {
        frame = talkCtrl.updateTimed(dtMs * speed, currentPortraitMeta.sampleLine);
        talkIdleMs += dtMs * speed;
        if (talkIdleMs >= 3200) {
          talkIdleMs = 0;
          talkCtrl.startLine(currentPortraitMeta.portraitKey, currentPortraitMeta.sampleLine, 0);
        }
      }
      portraitSpeakingCtx.clearRect(0, 0, 96, 96);
      if (useAnim && portraitAnimImg) {
        portraitSpeakingCtx.drawImage(portraitAnimImg, frame * 96, 0, 96, 96, 0, 0, 96, 96);
      } else if (useFb && portraitFallbackImg) {
        portraitSpeakingCtx.drawImage(portraitFallbackImg, 0, 0, 96, 96);
      }
      if (portraitSpeakingReadout) {
        portraitSpeakingReadout.textContent = portraitShoutForced ? 'SHOUT f3' : `TALK f${frame}`;
      }
    }

    // 3. Draw live Paired Grapple Choreography Lab
    if (!grappleLabSection.hidden) {
      if (grapplePlaying && globalPlaying) {
        grappleTimeMs = (grappleTimeMs + dtMs * speed) % 3400;
      }
      const mode = grappleModeSel.value;
      const cw = grappleCanvas.width;
      const ch = grappleCanvas.height;
      const groundY = 148;
      const heroBaseX = 166;
      const cell = 120;
      grappleCtx.clearRect(0, 0, cw, ch);
      grappleCtx.fillStyle = '#0e1324';
      grappleCtx.fillRect(0, 0, cw, ch);
      grappleCtx.fillStyle = '#182038';
      grappleCtx.fillRect(0, groundY - 22, cw, 44);
      grappleCtx.fillStyle = 'rgba(255, 207, 68, 0.35)';
      grappleCtx.fillRect(0, groundY, cw, 1);

      let heroFrame = 89;
      let heroX = heroBaseX;
      let heroZ = 0;
      let heroFacing: 1 | -1 = 1;
      let vicFrame = 24;
      let vicX = heroBaseX + 32;
      let vicZ = 0;
      let vicFacing: 1 | -1 = -1;
      let vicAngle = 0;
      let phaseLabel = 'CLINCH';
      let spark = false;
      let ring = false;

      const t = grappleTimeMs;
      if (t < 300) {
        heroFrame = 88;
        vicFrame = 24;
        vicX = heroBaseX + 42 - (t / 300) * 10;
        phaseLabel = 'GRAB REACH';
      } else if (t < 820) {
        heroFrame = 89;
        vicFrame = Math.floor((t - 300) / 180) % 2 === 0 ? 24 : 25;
        vicX = heroBaseX + 32 + Math.round(Math.sin(t * 0.025) * 1);
        phaseLabel = 'STRUGGLE CLINCH';
      } else if (t < 1180) {
        const kp = t - 820;
        heroFrame = kp < 180 ? 90 : 89;
        vicFrame = kp < 210 ? 26 : 24;
        vicX = heroBaseX + 32 + (kp < 100 ? 2 : 0);
        spark = kp < 90;
        phaseLabel = 'KNEE #1 -> GUT HIT';
      } else if (t < 1520) {
        if (mode === 'vault_behind') {
          const vp = (t - 1180) / 340;
          heroFrame = 33;
          heroX = heroBaseX + vp * 64;
          heroZ = Math.sin(vp * Math.PI) * 34;
          vicFrame = 25;
          vicX = heroBaseX + 32;
          vicFacing = -1;
          phaseLabel = 'VAULT BEHIND';
        } else {
          heroFrame = 89;
          vicFrame = Math.floor(t / 160) % 2 === 0 ? 24 : 25;
          phaseLabel = 'HOLD';
        }
      } else if (t < 1900) {
        if (mode === 'vault_behind') {
          heroX = heroBaseX + 64;
          heroFacing = -1;
          vicX = heroBaseX + 32;
          vicFacing = -1;
        }
        const kp = t - 1520;
        heroFrame = kp < 180 ? 90 : 89;
        vicFrame = kp < 210 ? 26 : 25;
        spark = kp < 90;
        phaseLabel = 'KNEE #2 -> GUT HIT';
      } else if (t < 2360) {
        const lp = (t - 1900) / 460;
        if (mode === 'vault_behind') {
          heroX = heroBaseX + 64;
          heroFacing = -1;
          vicX = heroBaseX + 32 + (heroX - (heroBaseX + 32)) * lp;
        } else {
          const targetPeakX = mode === 'forward_heave' ? heroBaseX + 8 : heroBaseX - 8;
          vicX = heroBaseX + 32 + (targetPeakX - (heroBaseX + 32)) * lp;
        }
        heroFrame = 91;
        vicFrame = 27;
        vicZ = 14 + Math.sin(lp * Math.PI * 0.5) * 38;
        phaseLabel = 'OVERHEAD HOIST';
      } else {
        const tp = (t - 2360) / 1040;
        const dir: 1 | -1 = mode === 'forward_heave' ? 1 : mode === 'vault_behind' ? 1 : -1;
        heroX = mode === 'vault_behind' ? heroBaseX + 64 : heroBaseX;
        heroFacing = mode === 'power_slam' ? 1 : dir;
        heroFrame = tp < 0.3 ? 26 : tp < 0.65 ? 54 : 45;
        if (mode === 'power_slam') {
          vicFrame = tp < 0.18 ? 28 : 7;
          vicX = heroBaseX + 46;
          vicZ = tp < 0.18 ? Math.max(0, 48 * (1 - tp / 0.18)) : 0;
          vicFacing = -1;
          ring = tp >= 0.18 && tp < 0.55;
          phaseLabel = 'POWER SLAM CRASH';
        } else {
          vicFrame = 28;
          vicX = heroX + dir * (16 + tp * 140);
          vicZ = Math.max(0, 48 + tp * 12 - tp * tp * 98);
          vicFacing = dir === 1 ? -1 : 1;
          vicAngle = tp * 220 * dir;
          phaseLabel = mode === 'forward_heave' ? 'FORWARD HEAVE' : 'BACK-THROW SPIN';
        }
      }

      const drawCell = (img: HTMLImageElement, cols: number, frame: number, x: number, z: number, facing: 1 | -1, deg: number) => {
        if (!img.complete || img.naturalWidth <= 0) return;
        const sx = (frame % cols) * cell;
        const sy = Math.floor(frame / cols) * cell;
        grappleCtx.save();
        grappleCtx.translate(Math.round(x), Math.round(groundY - z));
        if (deg !== 0) {
          grappleCtx.translate(0, -34);
          grappleCtx.rotate((deg * Math.PI) / 180);
          grappleCtx.translate(0, 34);
        }
        grappleCtx.scale(facing, 1);
        grappleCtx.drawImage(img, sx, sy, cell, cell, -60, -114, cell, cell);
        grappleCtx.restore();
      };

      const shadowEllipse = (x: number, w: number) => {
        grappleCtx.fillStyle = 'rgba(5, 6, 14, 0.52)';
        grappleCtx.beginPath();
        grappleCtx.ellipse(Math.round(x), groundY + 1, w, 5, 0, 0, Math.PI * 2);
        grappleCtx.fill();
      };
      shadowEllipse(heroX, 18);
      shadowEllipse(vicX, Math.max(9, 18 - vicZ * 0.14));

      const hCols = labHeroImg.complete && labHeroImg.naturalWidth >= cell * 10 ? 10 : 8;
      const vCols = labVictimImg.complete && labVictimImg.naturalWidth >= cell * 6 ? 6 : 4;
      drawCell(labVictimImg, vCols, vicFrame, vicX, vicZ, vicFacing, vicAngle);
      drawCell(labHeroImg, hCols, heroFrame, heroX, heroZ, heroFacing, 0);

      if (spark) {
        const sx = Math.round(heroX + 26);
        const sy = groundY - 34;
        grappleCtx.fillStyle = '#05060e';
        grappleCtx.fillRect(sx - 2, sy - 10, 4, 20);
        grappleCtx.fillStyle = '#ffcf44';
        grappleCtx.fillRect(sx - 10, sy - 2, 20, 4);
        grappleCtx.fillStyle = '#ffffff';
        grappleCtx.fillRect(sx - 3, sy - 3, 6, 6);
      }
      if (ring) {
        grappleCtx.strokeStyle = '#ffcf44';
        grappleCtx.lineWidth = 2;
        grappleCtx.beginPath();
        grappleCtx.ellipse(Math.round(vicX), groundY - 2, 34, 9, 0, 0, Math.PI * 2);
        grappleCtx.stroke();
      }
      grappleReadout.textContent = `HERO f${heroFrame} · VICTIM f${vicFrame} · ${phaseLabel}`;
    }

    rafId = requestAnimationFrame(tick);
  };

  const ensureLoop = () => {
    if (rafId === null && modal.open) {
      lastTs = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  };

  const stepCharacter = (delta: number) => {
    const specs = getSpecs();
    if (!currentSpec || specs.length === 0) return;
    const idx = specs.findIndex((s) => s.id === currentSpec!.id);
    const nextIdx = (idx + delta + specs.length) % specs.length;
    renderCharacter(specs[nextIdx]);
  };

  prevCharBtn.addEventListener('click', () => stepCharacter(-1));
  nextCharBtn.addEventListener('click', () => stepCharacter(1));
  closeBtn.addEventListener('click', () => modal.close());
  modal.addEventListener('close', () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  });
  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.close();
  });

  playBtn.addEventListener('click', () => {
    globalPlaying = !globalPlaying;
    playBtn.setAttribute('aria-pressed', String(globalPlaying));
    playBtn.textContent = globalPlaying ? 'PLAYING' : 'PAUSED';
  });
  speedSel.addEventListener('change', () => {
    speed = Number(speedSel.value) || 1;
  });
  zoomSel.addEventListener('change', () => {
    zoom = Number(zoomSel.value) || 2;
    syncZoomSizes();
  });
  weaponSel.addEventListener('change', () => {
    weaponMode = (weaponSel.value as 'auto' | 'none' | WeaponType) || 'auto';
  });
  flipBtn.addEventListener('click', () => {
    flipX = !flipX;
    flipBtn.setAttribute('aria-pressed', String(flipX));
  });
  gridBtn.addEventListener('click', () => {
    showGrid = !showGrid;
    gridBtn.setAttribute('aria-pressed', String(showGrid));
  });
  showAllBtn.addEventListener('click', () => {
    for (const c of clips) {
      c.hiddenByToggle = false;
      c.tile.hidden = false;
      c.toggleChip.classList.add('is-active');
      c.toggleChip.setAttribute('aria-pressed', 'true');
    }
  });

  copyMdBtn.addEventListener('click', async () => {
    if (!currentSpec) return;
    const md = buildFeedbackMarkdown(currentSpec, getCharMap(currentSpec.id), currentPortraitMeta);
    try {
      await navigator.clipboard.writeText(md);
      statusEl.textContent = 'Copied feedback Markdown to clipboard!';
    } catch {
      statusEl.textContent = 'Clipboard unavailable — use Open GitHub Issue.';
    }
  });

  clearFbBtn.addEventListener('click', () => {
    if (!currentSpec) return;
    delete feedbackStore[currentSpec.id];
    saveAllFeedback(feedbackStore);
    renderCharacter(currentSpec);
    onFeedbackChange?.(currentSpec.id);
    statusEl.textContent = 'Cleared saved feedback for this character.';
  });

  return {
    open(charId: string) {
      const specs = getSpecs();
      const spec = specs.find((s) => s.id === charId);
      if (!spec) return;
      renderCharacter(spec);
      if (!modal.open) modal.showModal();
      ensureLoop();
    },
    close() {
      if (modal.open) modal.close();
    }
  };
}
