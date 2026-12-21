/**
 * Visual Pitches & Multi-Variant Feature Flag Review Tab for Dev Studio.
 *
 * - Presents batches of feature-flagged visual improvements (Batch 01: 12 pitches).
 * - Renders bespoke 60fps looping canvas previews with draggable Before/After Split Wipe.
 * - Includes an inline PLAYTEST HERE Sandbox <dialog> running the live game inside an
 *   isolated preview iframe (`?embed=1&vfMode=preview`) with 0ms postMessage variant switching.
 * - Persists Accept / Tweak / Reject verdicts, selected variants, and notes in localStorage.
 * - Exports clean GitHub Issues (with Agent Resolution JSON) and follow-up agent prompts so
 *   future agents can productize chosen picks, strip rejected code, and ship Batch 02+.
 */

import { fmSynth, type SfxName } from '../audio/fmSynth';
import {
  VISUAL_FLAGS_MESSAGE_TYPE,
  serializeVisualFlagQuery,
  visualFlags,
  type VisualFlagKey,
  type VisualFlagState
} from '../systems/VisualFlags';
import {
  PITCH_BATCHES,
  PITCH_CATEGORY_LABELS,
  getPitchesForBatch,
  getResolvedForBatch,
  type PitchCategory,
  type PitchDecision,
  type PitchScale,
  type VisualPitchDef
} from './pitchCatalog';
import { ensurePreviewAssetsLoaded, renderPitchPreviewFrame, renderSplitComparison } from './pitchPreviews';

const DECISIONS_STORAGE_KEY = 'streets-of-grump-pitch-decisions-v1';
const GITHUB_REPO_SLUG = 's-soltys/streets-of-grump';
const MAX_ENCODED_ISSUE_BODY_CHARS = 3600;
const LOOP_DURATION_SEC = 4.0;

interface AuditionCue {
  label: string;
  seq: readonly { sfx: SfxName; delay: number }[];
}

const PITCH_AUDITION_CUES: Partial<Record<VisualFlagKey, readonly AuditionCue[]>> = {
  bodyFoley: [
    { label: 'WHIFF', seq: [{ sfx: 'punch_light', delay: 0 }, { sfx: 'punch_heavy', delay: 0.28 }] },
    { label: 'LIGHT HIT', seq: [{ sfx: 'punch_light', delay: 0 }, { sfx: 'hit_light', delay: 0.05 }] },
    { label: 'HEAVY HIT', seq: [{ sfx: 'punch_heavy', delay: 0 }, { sfx: 'hit_heavy', delay: 0.07 }] },
    {
      label: '3-HIT COMBO',
      seq: [
        { sfx: 'punch_light', delay: 0 },
        { sfx: 'hit_light', delay: 0.04 },
        { sfx: 'punch_light', delay: 0.22 },
        { sfx: 'hit_light', delay: 0.26 },
        { sfx: 'punch_heavy', delay: 0.46 },
        { sfx: 'hit_heavy', delay: 0.52 }
      ]
    }
  ],
  steelFoley: [
    { label: 'SWORD HIT', seq: [{ sfx: 'weapon_hit_blade', delay: 0 }] },
    { label: 'PIPE HIT', seq: [{ sfx: 'weapon_hit_metal', delay: 0 }] },
    { label: 'SWORD → PIPE', seq: [{ sfx: 'weapon_hit_blade', delay: 0 }, { sfx: 'weapon_hit_metal', delay: 0.42 }] }
  ],
  floorFoley: [
    { label: 'ROLL', seq: [{ sfx: 'dodge_roll', delay: 0 }] },
    { label: 'LANDING', seq: [{ sfx: 'land_thud', delay: 0 }] },
    { label: 'ROLL → LAND', seq: [{ sfx: 'dodge_roll', delay: 0 }, { sfx: 'land_thud', delay: 0.46 }] }
  ]
};

function auditionSequence(seq: readonly { sfx: SfxName; delay: number }[], mode: string, baseDelay = 0): void {
  fmSynth.unlock();
  fmSynth.setMuted(false);
  fmSynth.setModernMix(true);
  for (const step of seq) {
    fmSynth.sfx(step.sfx, { mode, delay: baseDelay + step.delay });
  }
}

interface StoredPitchDecision {
  decision: PitchDecision;
  selectedVariant: string;
  note: string;
  updatedAt: string;
}

type DecisionStore = Record<string, StoredPitchDecision>;

export interface VisualPitchesInitOpts {
  subscribeTabChange: (listener: (tabId: string) => void) => void;
  subscribeVisibility: (listener: () => void) => void;
  subscribeReducedMotion: (listener: (reduced: boolean) => void) => void;
  onFlagsChanged?: () => void;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getRecommendedVariantId(pitch: VisualPitchDef): string {
  return pitch.variants.find((v) => v.recommended)?.id ?? pitch.variants[1]?.id ?? 'off';
}

function loadDecisions(): DecisionStore {
  try {
    const raw = window.localStorage.getItem(DECISIONS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as DecisionStore) : {};
  } catch {
    return {};
  }
}

function saveDecisions(store: DecisionStore): void {
  try {
    window.localStorage.setItem(DECISIONS_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors
  }
}

function buildPitchLaunchHref(query: string, flagKey: VisualFlagKey, variant: string, embed = false): string {
  const params = new URLSearchParams(query);
  params.set('vfMode', 'preview');
  if (variant !== 'off') {
    params.set('vf', `${flagKey}:${variant}`);
  } else {
    params.delete('vf');
  }
  if (embed) params.set('embed', '1');
  else params.delete('embed');
  return `../?${params.toString()}`;
}

export function initVisualPitchesTab(opts: VisualPitchesInitOpts): void {
  const root = document.getElementById('pitches-root');
  const tabBadge = document.getElementById('tab-pitches-badge');
  if (!root) return;

  ensurePreviewAssetsLoaded();

  const decisions = loadDecisions();
  let activeBatchId = PITCH_BATCHES.find((b) => b.status === 'active')?.id ?? PITCH_BATCHES[0].id;
  let activeCategory: PitchCategory | 'all' = 'all';
  let activeScale: PitchScale | 'all' = 'all';
  let activeDecisionFilter: PitchDecision | 'all' = 'all';
  let tabActive = false;
  let docVisible = !document.hidden;
  let reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let rafId: number | null = null;
  let lastTs = performance.now();

  const getState = (pitch: VisualPitchDef): StoredPitchDecision => {
    const existing = decisions[pitch.id];
    const validVariant =
      existing && pitch.variants.some((v) => v.id === existing.selectedVariant)
        ? existing.selectedVariant
        : getRecommendedVariantId(pitch);
    return {
      decision: existing?.decision ?? 'undecided',
      selectedVariant: validVariant,
      note: existing?.note ?? '',
      updatedAt: existing?.updatedAt ?? ''
    };
  };

  const setState = (pitch: VisualPitchDef, patch: Partial<StoredPitchDecision>): void => {
    const prev = getState(pitch);
    const next: StoredPitchDecision = {
      ...prev,
      ...patch,
      updatedAt: new Date().toISOString()
    };
    decisions[pitch.id] = next;
    saveDecisions(decisions);
    syncToolbarSummaryAndExports();
    syncCardUi(pitch.id);
    if (sandboxPitch?.id === pitch.id) {
      syncSandboxDecisionUi();
    }
  };

  const buildCombinedFlagState = (): Partial<VisualFlagState> => {
    const out: Partial<VisualFlagState> = {};
    for (const pitch of getPitchesForBatch(activeBatchId)) {
      const st = getState(pitch);
      if ((st.decision === 'accept' || st.decision === 'tweak') && st.selectedVariant !== 'off') {
        (out as Record<VisualFlagKey, string>)[pitch.flagKey] = st.selectedVariant;
      }
    }
    return out;
  };

  const buildIssueData = () => {
    const batch = PITCH_BATCHES.find((b) => b.id === activeBatchId) ?? PITCH_BATCHES[0];
    const pitches = getPitchesForBatch(batch.id);
    const accepted: Array<{ pitch: VisualPitchDef; st: StoredPitchDecision }> = [];
    const tweak: Array<{ pitch: VisualPitchDef; st: StoredPitchDecision }> = [];
    const rejected: Array<{ pitch: VisualPitchDef; st: StoredPitchDecision }> = [];
    let undecided = 0;

    for (const pitch of pitches) {
      const st = getState(pitch);
      if (st.decision === 'accept') accepted.push({ pitch, st });
      else if (st.decision === 'tweak') tweak.push({ pitch, st });
      else if (st.decision === 'reject') rejected.push({ pitch, st });
      else undecided += 1;
    }

    const combinedQuery = serializeVisualFlagQuery(buildCombinedFlagState());
    const payload = {
      schemaVersion: 1,
      batchId: batch.id,
      nextBatchRequested: true,
      decisions: pitches.map((p) => {
        const st = getState(p);
        return {
          id: p.id,
          flagKey: p.flagKey,
          decision: st.decision,
          variant: st.selectedVariant,
          note: st.note.trim(),
          files: p.files
        };
      })
    };

    const lines: string[] = [
      `## Visual Pitch Resolution: ${batch.title}`,
      '',
      `- **Batch ID:** \`${batch.id}\``,
      `- **Summary:** ${accepted.length} accept · ${tweak.length} tweak · ${rejected.length} reject · ${undecided} undecided`,
      `- **Combined Playtest Query:** \`${combinedQuery ? `?stage=w1-1&vf=${combinedQuery}` : '(no accepted flags yet)'}\``,
      '',
      '| ID | Pitch | Scale | Decision | Variant | Notes |',
      '| --- | --- | :---: | :---: | --- | --- |'
    ];

    for (const p of pitches) {
      const st = getState(p);
      const cleanNote = st.note.trim().replace(/\|/g, '/').replace(/\r?\n/g, ' ');
      lines.push(
        `| ${p.id} | ${p.title} (\`${p.flagKey}\`) | ${p.scale} | **${st.decision}** | \`${st.selectedVariant}\` | ${cleanNote || '-'} |`
      );
    }

    if (accepted.length > 0) {
      lines.push('', '### Accept & Productize (Apply & Remove Flag)');
      for (const { pitch, st } of accepted) {
        const noteStr = st.note.trim() ? ` — ${st.note.trim()}` : '';
        lines.push(
          `- [ ] **${pitch.id} ${pitch.title}** (\`${pitch.flagKey}: ${st.selectedVariant}\`)${noteStr} · Files: ${pitch.files.map((f) => `\`${f}\``).join(', ')}`
        );
      }
    }

    if (tweak.length > 0) {
      lines.push('', '### Apply With Tweaks');
      for (const { pitch, st } of tweak) {
        lines.push(
          `- [ ] **${pitch.id} ${pitch.title}** (\`${pitch.flagKey}: ${st.selectedVariant}\`) — ${st.note.trim() || 'See notes.'} · Files: ${pitch.files.map((f) => `\`${f}\``).join(', ')}`
        );
      }
    }

    if (rejected.length > 0) {
      lines.push('', '### Reject (Remove Flag & Prototype Code)');
      for (const { pitch, st } of rejected) {
        const noteStr = st.note.trim() ? ` — ${st.note.trim()}` : '';
        lines.push(
          `- [ ] **${pitch.id} ${pitch.title}** (\`${pitch.flagKey}\`)${noteStr} · Files: ${pitch.files.map((f) => `\`${f}\``).join(', ')}`
        );
      }
    }

    lines.push(
      '',
      '### Agent Resolution Payload (JSON)',
      '```json',
      JSON.stringify(payload, null, 2),
      '```',
      '',
      '### Suggested Follow-Up Prompt',
      'Apply the Visual Pitch decisions above following `docs/VISUAL_PITCH_WORKFLOW.md` (promote accepted variants and remove their flags, apply tweak notes, strip rejected prototypes), verify with `npm run verify`, and then generate the next batch of 10-15 feature-flagged visual pitches in Dev Studio.'
    );

    const markdown = lines.join('\n');
    const title = `[Visual Pitch ${batch.id}] ${accepted.length} accepted, ${tweak.length} tweak, ${rejected.length} rejected`;

    // Build compact URL-safe issue body strictly bounded by ENCODED URL length so GitHub never rejects it!
    const buildCompactUrlBody = (maxNoteChars: number): string => {
      const compactDecisions = pitches.map((p) => {
        const st = getState(p);
        const note = st.note.trim().replace(/\r?\n/g, ' ').slice(0, maxNoteChars);
        return { id: p.id, k: p.flagKey, d: st.decision, v: st.selectedVariant, ...(note ? { n: note } : {}) };
      });
      const compactLines: string[] = [
        `## Visual Pitch Resolution: ${batch.id}`,
        `${accepted.length} accept / ${tweak.length} tweak / ${rejected.length} reject / ${undecided} undecided`,
        `Playtest: \`${combinedQuery ? `?stage=w1-1&vf=${combinedQuery}` : 'none'}\``,
        '',
        '| ID | Flag | Decision | Variant | Note |',
        '| --- | --- | --- | --- | --- |'
      ];
      for (const item of compactDecisions) {
        const safeNote = (item.n ?? '-').replace(/\|/g, '/');
        compactLines.push(`| ${item.id} | \`${item.k}\` | **${item.d}** | \`${item.v}\` | ${safeNote} |`);
      }
      compactLines.push(
        '',
        '```json',
        JSON.stringify({ schemaVersion: 1, batchId: batch.id, nextBatchRequested: true, decisions: compactDecisions }),
        '```',
        'Resolve per `docs/VISUAL_PITCH_WORKFLOW.md` and prepare next batch.'
      );
      return compactLines.join('\n');
    };

    let urlBody = buildCompactUrlBody(60);
    if (encodeURIComponent(urlBody).length > MAX_ENCODED_ISSUE_BODY_CHARS) {
      urlBody = buildCompactUrlBody(24);
    }
    if (encodeURIComponent(urlBody).length > MAX_ENCODED_ISSUE_BODY_CHARS) {
      urlBody = buildCompactUrlBody(0);
    }
    if (encodeURIComponent(urlBody).length > MAX_ENCODED_ISSUE_BODY_CHARS) {
      const minimalPayload = JSON.stringify({
        schemaVersion: 1,
        batchId: batch.id,
        nextBatchRequested: true,
        decisions: pitches.map((p) => {
          const st = getState(p);
          return [p.id, p.flagKey, st.decision, st.selectedVariant];
        })
      });
      urlBody = `## Visual Pitch ${batch.id}\n${accepted.length}A/${tweak.length}T/${rejected.length}R/${undecided}U\n\`\`\`json\n${minimalPayload}\n\`\`\`\n_(Use COPY MARKDOWN in Studio for full notes.)_`;
    }

    const agentPrompt = [
      `Please resolve Visual Pitch ${batch.id} following docs/VISUAL_PITCH_WORKFLOW.md using the decisions below:`,
      `- Accepted (${accepted.length}): ${accepted.map((x) => `${x.pitch.id} (${x.pitch.flagKey}=${x.st.selectedVariant})`).join(', ') || 'none'}`,
      `- Tweak (${tweak.length}): ${tweak.map((x) => `${x.pitch.id} (${x.pitch.flagKey}=${x.st.selectedVariant}: ${x.st.note.trim() || 'see issue'})`).join(', ') || 'none'}`,
      `- Reject (${rejected.length}): ${rejected.map((x) => `${x.pitch.id} (${x.pitch.flagKey})`).join(', ') || 'none'}`,
      '',
      'After productizing/removing these flags and running npm run verify, generate the next batch (10-15 new visual pitches) behind VisualFlags in Dev Studio.',
      '',
      '```json',
      JSON.stringify(payload, null, 2),
      '```'
    ].join('\n');

    return { accepted, tweak, rejected, undecided, combinedQuery, markdown, urlBody, title, agentPrompt };
  };

  // ---- Build Top Toolbar + Grid Shell ----
  root.innerHTML = `
    <div class="toolbar pitches-toolbar">
      <div class="pitches-head-row">
        <div class="pitches-batch-wrap">
          <label class="ctrl-label" for="pitch-batch-select">
            BATCH
            <select id="pitch-batch-select"></select>
          </label>
          <span class="studio-subtitle" id="pitch-batch-sub"></span>
        </div>
        <span class="inspector-summary-pill" id="pitch-summary-pill"></span>
      </div>

      <div class="pitches-filter-row">
        <div class="chip-row" id="pitch-cat-filters" role="group" aria-label="Filter pitches by category"></div>
        <div class="controls-row">
          <label class="ctrl-label" for="pitch-scale-filter">
            SCALE
            <select id="pitch-scale-filter">
              <option value="all">All</option>
              <option value="S">S (Small)</option>
              <option value="M">M (Medium)</option>
              <option value="L">L (Large)</option>
            </select>
          </label>
          <label class="ctrl-label" for="pitch-decision-filter">
            STATUS
            <select id="pitch-decision-filter">
              <option value="all">All</option>
              <option value="undecided">Undecided</option>
              <option value="accept">Accept</option>
              <option value="tweak">Tweak</option>
              <option value="reject">Reject</option>
            </select>
          </label>
        </div>
      </div>

      <div class="controls-row pitches-actions-row">
        <a class="studio-btn studio-btn--primary" id="btn-pitches-play-combined" href="../?stage=w1-1" target="_blank" rel="noopener">
          PLAYTEST COMBINED PICKS
        </a>
        <button type="button" class="studio-btn" id="btn-pitches-copy-md">COPY MARKDOWN</button>
        <button type="button" class="studio-btn" id="btn-pitches-copy-agent">COPY AGENT PROMPT</button>
        <a class="studio-btn studio-btn--accent" id="btn-pitches-open-issue" href="#" target="_blank" rel="noopener">
          OPEN GITHUB ISSUE
        </a>
        <button type="button" class="studio-btn studio-btn--danger" id="btn-pitches-reset" data-confirm="false">
          RESET DECISIONS
        </button>
        <span class="notebook-status" id="pitches-status" aria-live="polite"></span>
      </div>
    </div>

    <div class="pitches-grid" id="pitches-grid"></div>
  `;

  const batchSel = root.querySelector<HTMLSelectElement>('#pitch-batch-select')!;
  const batchSub = root.querySelector<HTMLElement>('#pitch-batch-sub')!;
  const summaryPill = root.querySelector<HTMLElement>('#pitch-summary-pill')!;
  const catFilters = root.querySelector<HTMLElement>('#pitch-cat-filters')!;
  const scaleSel = root.querySelector<HTMLSelectElement>('#pitch-scale-filter')!;
  const decSel = root.querySelector<HTMLSelectElement>('#pitch-decision-filter')!;
  const playCombinedLink = root.querySelector<HTMLAnchorElement>('#btn-pitches-play-combined')!;
  const copyMdBtn = root.querySelector<HTMLButtonElement>('#btn-pitches-copy-md')!;
  const copyAgentBtn = root.querySelector<HTMLButtonElement>('#btn-pitches-copy-agent')!;
  const openIssueLink = root.querySelector<HTMLAnchorElement>('#btn-pitches-open-issue')!;
  const resetBtn = root.querySelector<HTMLButtonElement>('#btn-pitches-reset')!;
  const statusEl = root.querySelector<HTMLElement>('#pitches-status')!;
  const grid = root.querySelector<HTMLElement>('#pitches-grid')!;

  for (const batch of PITCH_BATCHES) {
    const opt = document.createElement('option');
    opt.value = batch.id;
    opt.textContent = `${batch.title} (${batch.pitchIds.length})`;
    batchSel.appendChild(opt);
  }
  batchSel.value = activeBatchId;
  batchSub.textContent = (PITCH_BATCHES.find((b) => b.id === activeBatchId) ?? PITCH_BATCHES[0]).subtitle;

  // ---- Inline Playtest Sandbox <dialog> ----
  const sandbox = document.createElement('dialog');
  sandbox.id = 'pitch-sandbox-modal';
  sandbox.className = 'pitch-sandbox-modal';
  sandbox.setAttribute('aria-label', 'Visual Pitch Live Playtest Sandbox');
  sandbox.innerHTML = `
    <div class="pitch-sandbox-shell">
      <header class="pitch-sandbox-head">
        <div class="pitch-sandbox-title-row">
          <button type="button" class="studio-btn" id="sb-prev-pitch">&lt; PREV</button>
          <div>
            <h2 id="sb-title">PITCH</h2>
            <p class="studio-subtitle" id="sb-tip"></p>
          </div>
          <button type="button" class="studio-btn" id="sb-next-pitch">NEXT &gt;</button>
        </div>
        <div class="controls-row">
          <button type="button" class="studio-btn" id="sb-reload">RELOAD SCENE</button>
          <a class="studio-btn" id="sb-open-tab" href="../" target="_blank" rel="noopener">OPEN FULL TAB</a>
          <button type="button" class="studio-btn" id="sb-close">CLOSE [ESC]</button>
        </div>
      </header>

      <div class="pitch-sandbox-bar">
        <div class="pitch-sandbox-variants" id="sb-variants" role="group" aria-label="Live variant switcher"></div>
        <div class="pitch-sandbox-alts" id="sb-alts"></div>
        <div class="pitch-sandbox-decisions">
          <button type="button" class="insp-fb-btn insp-fb-approve" id="sb-dec-accept">ACCEPT</button>
          <button type="button" class="insp-fb-btn insp-fb-tweak" id="sb-dec-tweak">TWEAK</button>
          <button type="button" class="insp-fb-btn insp-fb-change" id="sb-dec-reject">REJECT</button>
        </div>
      </div>

      <div class="pitch-sandbox-stage">
        <iframe
          id="sb-iframe"
          title="Live Visual Pitch Playtest Canvas"
          src="about:blank"
          allow="autoplay; fullscreen"
        ></iframe>
      </div>
      <div class="pitch-sandbox-foot">
        <span class="studio-subtitle" id="sb-variant-desc"></span>
        <span class="studio-subtitle">Click inside game to play · Variants hot-swap live with 0ms reload</span>
      </div>
    </div>
  `;
  document.body.appendChild(sandbox);

  const sbPrevBtn = sandbox.querySelector<HTMLButtonElement>('#sb-prev-pitch')!;
  const sbNextBtn = sandbox.querySelector<HTMLButtonElement>('#sb-next-pitch')!;
  const sbTitle = sandbox.querySelector<HTMLElement>('#sb-title')!;
  const sbTip = sandbox.querySelector<HTMLElement>('#sb-tip')!;
  const sbReload = sandbox.querySelector<HTMLButtonElement>('#sb-reload')!;
  const sbOpenTab = sandbox.querySelector<HTMLAnchorElement>('#sb-open-tab')!;
  const sbClose = sandbox.querySelector<HTMLButtonElement>('#sb-close')!;
  const sbVariants = sandbox.querySelector<HTMLElement>('#sb-variants')!;
  const sbAlts = sandbox.querySelector<HTMLElement>('#sb-alts')!;
  const sbDecAccept = sandbox.querySelector<HTMLButtonElement>('#sb-dec-accept')!;
  const sbDecTweak = sandbox.querySelector<HTMLButtonElement>('#sb-dec-tweak')!;
  const sbDecReject = sandbox.querySelector<HTMLButtonElement>('#sb-dec-reject')!;
  const sbIframe = sandbox.querySelector<HTMLIFrameElement>('#sb-iframe')!;
  const sbVariantDesc = sandbox.querySelector<HTMLElement>('#sb-variant-desc')!;

  let sandboxPitch: VisualPitchDef | null = null;
  let sandboxQuery = '';

  const postVariantToIframe = (pitch: VisualPitchDef, variant: string) => {
    const win = sbIframe.contentWindow;
    if (!win) return;
    try {
      const origin = window.location.origin === 'null' ? '*' : window.location.origin;
      win.postMessage(
        {
          type: VISUAL_FLAGS_MESSAGE_TYPE,
          replaceAll: true,
          flags: { [pitch.flagKey]: variant }
        },
        origin
      );
    } catch {
      // Ignore postMessage failure while iframe is still navigating
    }
  };

  const syncSandboxDecisionUi = () => {
    if (!sandboxPitch) return;
    const st = getState(sandboxPitch);
    sbDecAccept.classList.toggle('is-active', st.decision === 'accept');
    sbDecTweak.classList.toggle('is-active', st.decision === 'tweak');
    sbDecReject.classList.toggle('is-active', st.decision === 'reject');
    sbVariants.querySelectorAll<HTMLButtonElement>('.pitch-variant-pill').forEach((btn) => {
      const active = btn.dataset.variant === st.selectedVariant;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    const vDef = sandboxPitch.variants.find((v) => v.id === st.selectedVariant);
    sbVariantDesc.textContent = vDef ? `${vDef.label}: ${vDef.description}` : '';
    sbOpenTab.href = buildPitchLaunchHref(sandboxQuery, sandboxPitch.flagKey, st.selectedVariant, false);
  };

  const loadSandboxIframe = () => {
    if (!sandboxPitch) return;
    const st = getState(sandboxPitch);
    sbIframe.src = buildPitchLaunchHref(sandboxQuery, sandboxPitch.flagKey, st.selectedVariant, true);
  };

  const openSandbox = (pitch: VisualPitchDef, queryOverride?: string) => {
    sandboxPitch = pitch;
    sandboxQuery = queryOverride ?? pitch.launchQuery;
    sbTitle.textContent = `${pitch.id}: ${pitch.title}`;
    sbTip.textContent = pitch.playtestTip;

    sbVariants.innerHTML = '';
    for (const v of pitch.variants) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pitch-variant-pill';
      btn.dataset.variant = v.id;
      btn.textContent = `${v.shortLabel}${v.recommended ? ' ★' : ''}`;
      btn.title = v.description;
      btn.addEventListener('click', () => {
        setState(pitch, { selectedVariant: v.id });
        postVariantToIframe(pitch, v.id);
        sbIframe.focus();
      });
      sbVariants.appendChild(btn);
    }

    sbAlts.innerHTML = '';
    const scenes: Array<{ label: string; query: string }> = [
      { label: 'DEFAULT', query: pitch.launchQuery },
      ...(pitch.altLaunch ?? [])
    ];
    if (scenes.length > 1) {
      for (const sc of scenes) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `chip${sc.query === sandboxQuery ? ' is-active' : ''}`;
        b.textContent = sc.label;
        b.addEventListener('click', () => {
          sandboxQuery = sc.query;
          sbAlts.querySelectorAll('.chip').forEach((el) => el.classList.toggle('is-active', el === b));
          syncSandboxDecisionUi();
          loadSandboxIframe();
        });
        sbAlts.appendChild(b);
      }
    }

    syncSandboxDecisionUi();
    if (!sandbox.open) sandbox.showModal();
    loadSandboxIframe();
  };

  sbIframe.addEventListener('load', () => {
    if (!sandboxPitch || sbIframe.src === 'about:blank') return;
    postVariantToIframe(sandboxPitch, getState(sandboxPitch).selectedVariant);
    sbIframe.focus();
  });

  sbReload.addEventListener('click', () => loadSandboxIframe());
  sbClose.addEventListener('click', () => sandbox.close());
  sandbox.addEventListener('close', () => {
    sbIframe.src = 'about:blank';
    sandboxPitch = null;
    ensureLoop();
  });

  const stepSandbox = (delta: number) => {
    if (!sandboxPitch) return;
    const list = getPitchesForBatch(activeBatchId);
    const idx = list.findIndex((p) => p.id === sandboxPitch!.id);
    const next = list[(idx + delta + list.length) % list.length];
    openSandbox(next);
  };
  sbPrevBtn.addEventListener('click', () => stepSandbox(-1));
  sbNextBtn.addEventListener('click', () => stepSandbox(1));
  sbDecAccept.addEventListener('click', () => {
    if (!sandboxPitch) return;
    const st = getState(sandboxPitch);
    const nextDec: PitchDecision = st.decision === 'accept' ? 'undecided' : 'accept';
    const nextVar = nextDec === 'accept' && st.selectedVariant === 'off' ? getRecommendedVariantId(sandboxPitch) : st.selectedVariant;
    setState(sandboxPitch, { decision: nextDec, selectedVariant: nextVar });
    postVariantToIframe(sandboxPitch, nextVar);
  });
  sbDecTweak.addEventListener('click', () => {
    if (!sandboxPitch) return;
    const st = getState(sandboxPitch);
    setState(sandboxPitch, { decision: st.decision === 'tweak' ? 'undecided' : 'tweak' });
  });
  sbDecReject.addEventListener('click', () => {
    if (!sandboxPitch) return;
    const st = getState(sandboxPitch);
    setState(sandboxPitch, { decision: st.decision === 'reject' ? 'undecided' : 'reject' });
  });

  // ---- Card Runtime Registry for 60fps Previews ----
  interface CardRuntime {
    pitch: VisualPitchDef;
    card: HTMLElement;
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    progressBar: HTMLElement;
    splitMode: boolean;
    splitRatio: number;
    playing: boolean;
    rate: number;
    inView: boolean;
    tSec: number;
    variantDescEl: HTMLElement;
    openTabLink: HTMLAnchorElement;
    decBadge: HTMLElement;
    noteEl: HTMLTextAreaElement;
    acceptBtn: HTMLButtonElement;
    tweakBtn: HTMLButtonElement;
    rejectBtn: HTMLButtonElement;
  }

  const cardMap = new Map<string, CardRuntime>();

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const id = (entry.target as HTMLElement).dataset.pitchId;
        if (!id) continue;
        const rt = cardMap.get(id);
        if (rt) rt.inView = entry.isIntersecting;
      }
      ensureLoop();
    },
    { threshold: 0.05 }
  );

  const syncCardUi = (pitchId: string) => {
    const rt = cardMap.get(pitchId);
    if (!rt) return;
    const st = getState(rt.pitch);
    const vDef = rt.pitch.variants.find((v) => v.id === st.selectedVariant);
    rt.card.dataset.decision = st.decision;
    rt.card.classList.toggle('is-accepted', st.decision === 'accept');
    rt.card.classList.toggle('is-tweak', st.decision === 'tweak');
    rt.card.classList.toggle('is-rejected', st.decision === 'reject');

    rt.card.querySelectorAll<HTMLButtonElement>('.pitch-variant-pill').forEach((btn) => {
      const active = btn.dataset.variant === st.selectedVariant;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    rt.variantDescEl.textContent = vDef ? `${vDef.label}: ${vDef.description}` : '';
    rt.openTabLink.href = buildPitchLaunchHref(rt.pitch.launchQuery, rt.pitch.flagKey, st.selectedVariant, false);

    rt.acceptBtn.classList.toggle('is-active', st.decision === 'accept');
    rt.acceptBtn.setAttribute('aria-pressed', String(st.decision === 'accept'));
    rt.tweakBtn.classList.toggle('is-active', st.decision === 'tweak');
    rt.tweakBtn.setAttribute('aria-pressed', String(st.decision === 'tweak'));
    rt.rejectBtn.classList.toggle('is-active', st.decision === 'reject');
    rt.rejectBtn.setAttribute('aria-pressed', String(st.decision === 'reject'));

    const badgeLabel =
      st.decision === 'accept'
        ? `ACCEPT (${st.selectedVariant})`
        : st.decision === 'tweak'
          ? 'NEEDS TWEAK'
          : st.decision === 'reject'
            ? 'REJECT'
            : 'UNDECIDED';
    rt.decBadge.textContent = badgeLabel;
    rt.decBadge.dataset.decision = st.decision;

    drawCardFrame(rt);
  };

  const drawCardFrame = (rt: CardRuntime) => {
    const st = getState(rt.pitch);
    const vDef = rt.pitch.variants.find((v) => v.id === st.selectedVariant);
    if (rt.splitMode) {
      renderSplitComparison(
        rt.ctx,
        rt.pitch.flagKey,
        st.selectedVariant,
        vDef?.shortLabel ?? st.selectedVariant,
        rt.splitRatio,
        rt.tSec,
        rt.canvas.width,
        rt.canvas.height
      );
    } else {
      renderPitchPreviewFrame(rt.ctx, rt.pitch.flagKey, st.selectedVariant, rt.tSec, rt.canvas.width, rt.canvas.height);
    }
    rt.progressBar.style.width = `${((rt.tSec % LOOP_DURATION_SEC) / LOOP_DURATION_SEC) * 100}%`;
  };

  const applyFilters = () => {
    let visibleCount = 0;
    for (const rt of cardMap.values()) {
      const st = getState(rt.pitch);
      const matchCat = activeCategory === 'all' || rt.pitch.category === activeCategory;
      const matchScale = activeScale === 'all' || rt.pitch.scale === activeScale;
      const matchDec = activeDecisionFilter === 'all' || st.decision === activeDecisionFilter;
      const show = matchCat && matchScale && matchDec;
      rt.card.hidden = !show;
      if (show) visibleCount += 1;
    }
    if (visibleCount === 0) {
      statusEl.textContent = 'No pitches match the active filters.';
    } else if (statusEl.textContent === 'No pitches match the active filters.') {
      statusEl.textContent = '';
    }
  };

  const syncPlayback = (rt: CardRuntime) => {
    const play = rt.card.querySelector<HTMLButtonElement>('.pitch-play-btn')!;
    play.setAttribute('aria-pressed', String(rt.playing));
    play.setAttribute('aria-label', rt.playing ? 'Pause preview' : 'Play preview');
    play.textContent = rt.playing ? 'II' : '▶';
  };

  const syncCategoryChips = (pitches: VisualPitchDef[]) => {
    const counts = new Map<PitchCategory, number>();
    for (const p of pitches) {
      counts.set(p.category, (counts.get(p.category) ?? 0) + 1);
    }
    const chipsHtml = [
      `<button type="button" class="chip${activeCategory === 'all' ? ' is-active' : ''}" data-cat="all" aria-pressed="${activeCategory === 'all'}">All (${pitches.length})</button>`
    ];
    for (const [cat, count] of counts.entries()) {
      const on = activeCategory === cat;
      chipsHtml.push(
        `<button type="button" class="chip${on ? ' is-active' : ''}" data-cat="${cat}" aria-pressed="${on}">${escapeHtml(PITCH_CATEGORY_LABELS[cat])} (${count})</button>`
      );
    }
    catFilters.innerHTML = chipsHtml.join('');
  };

  const syncToolbarSummaryAndExports = () => {
    const batch = PITCH_BATCHES.find((b) => b.id === activeBatchId) ?? PITCH_BATCHES[0];
    const isResolved = batch.status === 'resolved';
    const filterRow = root.querySelector<HTMLElement>('.pitches-filter-row');
    if (filterRow) filterRow.hidden = isResolved;
    playCombinedLink.hidden = isResolved;
    copyMdBtn.hidden = isResolved;
    copyAgentBtn.hidden = isResolved;
    openIssueLink.hidden = isResolved;
    resetBtn.hidden = isResolved;

    if (isResolved) {
      const records = getResolvedForBatch(batch.id);
      const prod = records.filter((r) => r.outcome === 'productized').length;
      const rej = records.filter((r) => r.outcome === 'rejected').length;
      summaryPill.textContent = `ARCHIVED · ${prod} productized · ${rej} rejected`;
      if (tabBadge && !PITCH_BATCHES.some((b) => b.status === 'active')) {
        tabBadge.hidden = true;
      }
      return;
    }

    const data = buildIssueData();
    const reviewed = data.accepted.length + data.tweak.length + data.rejected.length;
    summaryPill.textContent = `${data.accepted.length} accept · ${data.tweak.length} tweak · ${data.rejected.length} reject · ${data.undecided} undecided`;

    if (tabBadge) {
      tabBadge.hidden = reviewed === 0;
      tabBadge.textContent = String(reviewed);
    }

    const fallbackVf = visualFlags.toQueryString();
    const activeQuery = data.combinedQuery || fallbackVf;
    playCombinedLink.href = activeQuery ? `../?stage=w1-1&vfMode=preview&vf=${activeQuery}` : '../?stage=w1-1';
    playCombinedLink.textContent = data.combinedQuery
      ? `PLAYTEST COMBINED (${data.accepted.length + data.tweak.length})`
      : 'PLAYTEST COMBINED PICKS';

    openIssueLink.href = `https://github.com/${GITHUB_REPO_SLUG}/issues/new?title=${encodeURIComponent(data.title)}&body=${encodeURIComponent(data.urlBody)}&labels=${encodeURIComponent('visual-pitch,studio-feedback')}`;
  };

  const renderBatchCards = () => {
    for (const rt of cardMap.values()) observer.unobserve(rt.card);
    cardMap.clear();
    grid.innerHTML = '';

    const batch = PITCH_BATCHES.find((b) => b.id === activeBatchId) ?? PITCH_BATCHES[0];
    if (batch.status === 'resolved') {
      catFilters.innerHTML = '';
      const records = getResolvedForBatch(batch.id);
      for (const r of records) {
        const card = document.createElement('article');
        card.className = `pitch-card pitch-card--archived ${r.outcome === 'productized' ? 'is-accepted' : 'is-rejected'}`;
        card.innerHTML = `
          <header class="pitch-card-head">
            <div class="pitch-card-title">
              <span class="tag tag--v3">${escapeHtml(r.id)}</span>
              <h3>${escapeHtml(r.title)}</h3>
            </div>
            <div class="pitch-card-badges">
              <span class="tag pitch-dec-badge" data-decision="${r.outcome === 'productized' ? 'accept' : 'reject'}">${r.outcome === 'productized' ? 'PRODUCTIZED' : 'REJECTED'}</span>
            </div>
          </header>
          <p class="pitch-tagline"><code>${escapeHtml(r.flagKey)}</code> · Variant: <strong>${escapeHtml(r.variant)}</strong></p>
          <p class="pitch-copy">${escapeHtml(r.note)}</p>
        `;
        grid.appendChild(card);
      }
      syncToolbarSummaryAndExports();
      return;
    }

    const pitches = getPitchesForBatch(activeBatchId);
    if (activeCategory !== 'all' && !pitches.some((p) => p.category === activeCategory)) {
      activeCategory = 'all';
    }
    syncCategoryChips(pitches);
    for (const pitch of pitches) {
      const st = getState(pitch);
      const card = document.createElement('article');
      card.className = 'pitch-card';
      card.dataset.pitchId = pitch.id;
      card.innerHTML = `
        <header class="pitch-card-head">
          <div class="pitch-card-title">
            <span class="tag tag--v3">${escapeHtml(pitch.id)}</span>
            <h3>${escapeHtml(pitch.title)}</h3>
          </div>
          <div class="pitch-card-badges">
            <span class="tag tag--engine">${escapeHtml(PITCH_CATEGORY_LABELS[pitch.category])}</span>
            <span class="tag pitch-scale-badge pitch-scale--${pitch.scale}">SCALE: ${pitch.scale}</span>
            <span class="tag pitch-dec-badge" data-decision="undecided">UNDECIDED</span>
          </div>
        </header>

        <p class="pitch-tagline">${escapeHtml(pitch.tagline)}</p>

        <div class="pitch-preview-wrap">
          <canvas width="320" height="168" aria-label="Animated preview for ${escapeHtml(pitch.title)}"></canvas>
          <div class="pitch-preview-overlay">
            <button type="button" class="pitch-mini-btn pitch-split-btn" aria-pressed="true" title="Toggle Before/After split wipe">SPLIT A/B</button>
            <button type="button" class="pitch-mini-btn pitch-rate" title="Cycle playback speed" aria-label="Cycle playback speed">1×</button>
            <button type="button" class="pitch-mini-btn pitch-step" data-step="-1" aria-label="Previous frame" title="Back one frame">−1F</button>
            <button type="button" class="pitch-mini-btn pitch-step" data-step="1" aria-label="Next frame" title="Advance one frame">+1F</button>
            <button type="button" class="pitch-mini-btn pitch-play-btn" aria-pressed="true" title="Play/Pause preview loop">II</button>
          </div>
          <div class="pitch-loop-track"><div class="pitch-loop-fill"></div></div>
        </div>

        <div class="pitch-variant-row" role="group" aria-label="Choose variant for ${escapeHtml(pitch.title)}"></div>
        <p class="pitch-variant-desc"></p>
        ${
          PITCH_AUDITION_CUES[pitch.flagKey]
            ? `<div class="pitch-audition-row" role="group" aria-label="Audition sound effects for ${escapeHtml(pitch.title)}">
                <span class="pitch-audition-label">LISTEN:</span>
                ${PITCH_AUDITION_CUES[pitch.flagKey]!
                  .map(
                    (cue, i) =>
                      `<button type="button" class="pitch-audition-btn" data-audition-cue="${i}">${escapeHtml(cue.label)}</button>`
                  )
                  .join('')}
                <button type="button" class="pitch-audition-btn pitch-audition-ab" title="Play OFF then selected variant">A/B</button>
              </div>`
            : ''
        }

        <div class="pitch-copy">
          <p><strong>Why:</strong> ${escapeHtml(pitch.problemSolved)}</p>
          <p class="pitch-tip"><strong>Try it:</strong> ${escapeHtml(pitch.playtestTip)}</p>
        </div>

        <div class="pitch-play-row">
          <button type="button" class="studio-btn studio-btn--primary pitch-sandbox-btn">PLAYTEST HERE</button>
          <a class="studio-btn pitch-open-tab" href="../" target="_blank" rel="noopener">OPEN IN TAB</a>
          ${(pitch.altLaunch ?? [])
            .map(
              (alt) =>
                `<button type="button" class="studio-btn pitch-alt-btn" data-alt-query="${escapeHtml(alt.query)}">${escapeHtml(alt.label)}</button>`
            )
            .join('')}
          <code class="pitch-flag-code">?vf=${escapeHtml(pitch.flagKey)}</code>
        </div>

        <div class="insp-fb-bar">
          <div class="insp-fb-btns">
            <button type="button" class="insp-fb-btn insp-fb-approve" aria-pressed="false">ACCEPT</button>
            <button type="button" class="insp-fb-btn insp-fb-tweak" aria-pressed="false">TWEAK</button>
            <button type="button" class="insp-fb-btn insp-fb-change" aria-pressed="false">REJECT</button>
          </div>
          <textarea class="insp-fb-note" rows="2" placeholder="Optional tweak notes for the next agent..." aria-label="Notes for ${escapeHtml(pitch.title)}">${escapeHtml(st.note)}</textarea>
        </div>
      `;

      const canvas = card.querySelector<HTMLCanvasElement>('canvas')!;
      const ctx = canvas.getContext('2d')!;
      const progressBar = card.querySelector<HTMLElement>('.pitch-loop-fill')!;
      const splitBtn = card.querySelector<HTMLButtonElement>('.pitch-split-btn')!;
      const playBtn = card.querySelector<HTMLButtonElement>('.pitch-play-btn')!;
      const varRow = card.querySelector<HTMLElement>('.pitch-variant-row')!;
      const variantDescEl = card.querySelector<HTMLElement>('.pitch-variant-desc')!;
      const openTabLink = card.querySelector<HTMLAnchorElement>('.pitch-open-tab')!;
      const sandboxBtn = card.querySelector<HTMLButtonElement>('.pitch-sandbox-btn')!;
      const decBadge = card.querySelector<HTMLElement>('.pitch-dec-badge')!;
      const acceptBtn = card.querySelector<HTMLButtonElement>('.insp-fb-approve')!;
      const tweakBtn = card.querySelector<HTMLButtonElement>('.insp-fb-tweak')!;
      const rejectBtn = card.querySelector<HTMLButtonElement>('.insp-fb-change')!;
      const noteEl = card.querySelector<HTMLTextAreaElement>('.insp-fb-note')!;

      const rt: CardRuntime = {
        pitch,
        card,
        canvas,
        ctx,
        progressBar,
        splitMode: true,
        splitRatio: 0.5,
        playing: !reducedMotion,
        rate: 1,
        inView: false,
        tSec: 0.65,
        variantDescEl,
        openTabLink,
        decBadge,
        noteEl,
        acceptBtn,
        tweakBtn,
        rejectBtn
      };

      for (const v of pitch.variants) {
        const vb = document.createElement('button');
        vb.type = 'button';
        vb.className = 'pitch-variant-pill';
        vb.dataset.variant = v.id;
        vb.textContent = `${v.shortLabel}${v.recommended ? ' ★' : ''}`;
        vb.title = v.description;
        vb.addEventListener('click', () => {
          setState(pitch, { selectedVariant: v.id });
          visualFlags.set(pitch.flagKey, v.id as never);
          opts.onFlagsChanged?.();
          drawCardFrame(rt);
        });
        varRow.appendChild(vb);
      }

      // Draggable Split Wipe on canvas
      let dragging = false;
      const updateSplitFromPointer = (ev: PointerEvent) => {
        if (!rt.splitMode) return;
        const rect = canvas.getBoundingClientRect();
        if (rect.width <= 0) return;
        rt.splitRatio = Math.max(0.06, Math.min(0.94, (ev.clientX - rect.left) / rect.width));
        drawCardFrame(rt);
      };
      canvas.addEventListener('pointerdown', (ev) => {
        if (!rt.splitMode) return;
        dragging = true;
        canvas.setPointerCapture(ev.pointerId);
        updateSplitFromPointer(ev);
      });
      canvas.addEventListener('pointermove', (ev) => {
        if (dragging) updateSplitFromPointer(ev);
      });
      canvas.addEventListener('pointerup', () => {
        dragging = false;
      });
      canvas.addEventListener('pointercancel', () => {
        dragging = false;
      });

      splitBtn.addEventListener('click', () => {
        rt.splitMode = !rt.splitMode;
        splitBtn.setAttribute('aria-pressed', String(rt.splitMode));
        splitBtn.textContent = rt.splitMode ? 'SPLIT A/B' : 'FULL VIEW';
        drawCardFrame(rt);
      });
      syncPlayback(rt);
      const rateBtn = card.querySelector<HTMLButtonElement>('.pitch-rate')!;
      rateBtn.addEventListener('click', () => {
        rt.rate = rt.rate === 0.25 ? 1 : rt.rate / 2;
        rateBtn.textContent = rt.rate + '×';
        rateBtn.setAttribute('aria-label', 'Cycle playback speed, currently ' + rt.rate + ' times');
      });
      card.querySelectorAll<HTMLButtonElement>('.pitch-step').forEach(button => {
        button.addEventListener('click', () => {
          rt.playing = false;
          const frame = Math.round(rt.tSec * 60) + Number(button.dataset.step);
          rt.tSec = ((frame + LOOP_DURATION_SEC * 60) % (LOOP_DURATION_SEC * 60)) / 60;
          syncPlayback(rt);
          drawCardFrame(rt);
        });
      });
      playBtn.addEventListener('click', () => {
        rt.playing = !rt.playing;
        syncPlayback(rt);
        ensureLoop();
      });
      const cues = PITCH_AUDITION_CUES[pitch.flagKey];
      if (cues) {
        card.querySelectorAll<HTMLButtonElement>('[data-audition-cue]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const cue = cues[Number(btn.dataset.auditionCue)];
            if (cue) auditionSequence(cue.seq, getState(pitch).selectedVariant);
          });
        });
        card.querySelector<HTMLButtonElement>('.pitch-audition-ab')?.addEventListener('click', () => {
          const st = getState(pitch);
          const compareMode = st.selectedVariant === 'off' ? getRecommendedVariantId(pitch) : st.selectedVariant;
          const primaryCue = cues[Math.min(1, cues.length - 1)];
          auditionSequence(primaryCue.seq, 'off', 0);
          auditionSequence(primaryCue.seq, compareMode, 0.55);
        });
      }
      sandboxBtn.addEventListener('click', () => openSandbox(pitch));
      card.querySelectorAll<HTMLButtonElement>('.pitch-alt-btn').forEach((ab) => {
        ab.addEventListener('click', () => openSandbox(pitch, ab.dataset.altQuery));
      });

      acceptBtn.addEventListener('click', () => {
        const cur = getState(pitch);
        const nextDec: PitchDecision = cur.decision === 'accept' ? 'undecided' : 'accept';
        const nextVar = nextDec === 'accept' && cur.selectedVariant === 'off' ? getRecommendedVariantId(pitch) : cur.selectedVariant;
        setState(pitch, { decision: nextDec, selectedVariant: nextVar });
      });
      tweakBtn.addEventListener('click', () => {
        const cur = getState(pitch);
        const nextDec: PitchDecision = cur.decision === 'tweak' ? 'undecided' : 'tweak';
        setState(pitch, { decision: nextDec });
        if (nextDec === 'tweak') noteEl.focus();
      });
      rejectBtn.addEventListener('click', () => {
        const cur = getState(pitch);
        setState(pitch, { decision: cur.decision === 'reject' ? 'undecided' : 'reject' });
      });
      noteEl.addEventListener('input', () => {
        setState(pitch, { note: noteEl.value });
      });

      cardMap.set(pitch.id, rt);
      grid.appendChild(card);
      observer.observe(card);
      syncCardUi(pitch.id);
    }

    syncToolbarSummaryAndExports();
    applyFilters();
  };

  // ---- Animation Loop (paused when tab hidden, doc hidden, or sandbox open) ----
  const tick = (ts: number) => {
    rafId = null;
    if (!tabActive || !docVisible || sandbox.open) return;
    const dtSec = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;

    for (const rt of cardMap.values()) {
      if (rt.card.hidden || !rt.inView) continue;
      if (rt.playing) {
        rt.tSec = (rt.tSec + dtSec * rt.rate) % LOOP_DURATION_SEC;
      }
      drawCardFrame(rt);
    }

    rafId = requestAnimationFrame(tick);
  };

  const ensureLoop = () => {
    if (rafId === null && tabActive && docVisible && !sandbox.open) {
      lastTs = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  };

  // ---- Wire Filters & Actions ----
  batchSel.addEventListener('change', () => {
    activeBatchId = batchSel.value;
    const b = PITCH_BATCHES.find((x) => x.id === activeBatchId) ?? PITCH_BATCHES[0];
    batchSub.textContent = b.subtitle;
    renderBatchCards();
  });

  catFilters.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.chip');
    if (!btn) return;
    activeCategory = (btn.dataset.cat as PitchCategory | 'all') ?? 'all';
    catFilters.querySelectorAll('.chip').forEach((el) => {
      const on = el === btn;
      el.classList.toggle('is-active', on);
      el.setAttribute('aria-pressed', String(on));
    });
    applyFilters();
  });

  scaleSel.addEventListener('change', () => {
    activeScale = scaleSel.value as PitchScale | 'all';
    applyFilters();
  });
  decSel.addEventListener('change', () => {
    activeDecisionFilter = decSel.value as PitchDecision | 'all';
    applyFilters();
  });

  const copyText = async (text: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      statusEl.textContent = msg;
    } catch {
      statusEl.textContent = 'Clipboard blocked — use OPEN GITHUB ISSUE instead.';
    }
  };

  copyMdBtn.addEventListener('click', () => void copyText(buildIssueData().markdown, 'Copied GitHub Issue Markdown!'));
  copyAgentBtn.addEventListener('click', () => void copyText(buildIssueData().agentPrompt, 'Copied Agent Resolution Prompt!'));

  let resetArmed = false;
  let resetTimer: number | null = null;
  resetBtn.addEventListener('click', () => {
    if (!resetArmed) {
      resetArmed = true;
      resetBtn.dataset.confirm = 'true';
      resetBtn.textContent = 'CONFIRM RESET?';
      statusEl.textContent = 'Click again within 4s to clear all pitch decisions.';
      resetTimer = window.setTimeout(() => {
        resetArmed = false;
        resetBtn.dataset.confirm = 'false';
        resetBtn.textContent = 'RESET DECISIONS';
      }, 4000);
      return;
    }
    if (resetTimer !== null) window.clearTimeout(resetTimer);
    resetArmed = false;
    resetBtn.dataset.confirm = 'false';
    resetBtn.textContent = 'RESET DECISIONS';
    for (const key of Object.keys(decisions)) delete decisions[key];
    saveDecisions(decisions);
    for (const rt of cardMap.values()) {
      rt.noteEl.value = '';
      syncCardUi(rt.pitch.id);
    }
    syncToolbarSummaryAndExports();
    applyFilters();
    statusEl.textContent = 'All pitch decisions cleared.';
  });

  opts.subscribeTabChange((id) => {
    tabActive = id === 'tab-pitches';
    if (tabActive) ensureLoop();
  });
  opts.subscribeVisibility(() => {
    docVisible = !document.hidden;
    if (docVisible) ensureLoop();
  });
  opts.subscribeReducedMotion((r) => {
    reducedMotion = r;
    for (const rt of cardMap.values()) {
      rt.playing = !r;
      syncPlayback(rt);
      drawCardFrame(rt);
    }
  });

  renderBatchCards();
}
