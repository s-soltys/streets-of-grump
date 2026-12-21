/**
 * Music Lab: audition every soundtrack cue (new pipeline output vs the previous synth render).
 * Plays the shipped MP3 through Web Audio with the manifest loop points, exactly like the game.
 */
import briefsJson from '../../assets-src/music/briefs.json';
import lockJson from '../../assets-src/music/music.lock.json';
import { STUDIO_TRACK_MANIFEST, type StudioTrackMeta } from '../audio/trackManifest';

interface Brief {
  occasion: string;
  chip?: string;
  inspiration?: string;
  genre?: string;
  bpm: number;
  key?: string;
  loop?: boolean;
}

interface LockEntry {
  model: string;
  take: number;
  loopSec: number;
  score: number;
}

/** Earlier shipped soundtracks, served from commit-pinned CDN URLs so they stay comparable after merges. */
const PREVIOUS_VERSIONS: Array<{ label: string; title: string; commit: string }> = [
  { label: 'v2 modern', title: 'Previous Lyria soundtrack (modern hi-fi production)', commit: '38038dc2fa25615eb494a35ea2860f7258968386' },
  { label: 'v1 synth', title: 'Original in-house FM synth render', commit: '2b1c133140605a525d9da479dca39b8ab3141eb5' }
];
const versionUrl = (commit: string, id: string): string =>
  `https://cdn.jsdelivr.net/gh/s-soltys/streets-of-grump@${commit}/public/assets/audio/${id}.mp3`;

const GROUPS: Array<[string, string[]]> = [
  ['Menus', ['title', 'select']],
  ['World 1 - Glasgow', ['glasgow_street', 'glasgow_subway']],
  ['World 2 - Berlin', ['berlin_street', 'berlin_club', 'corvid_sanctuary', 'baki_arena']],
  ['World 3 - Fantasy', ['fantasy_zelda', 'fantasy_airship']],
  ['Race stages', ['rift_highway', 'spire_ascent']],
  ['Bosses', ['boss', 'yujiro_ogre', 'colossus_arena', 'final_boss']],
  ['Story', ['banter_groove', 'cutscene', 'victory_ending']],
  ['Jingles', ['stage_clear', 'game_over']]
];

const briefs = (briefsJson as { tracks: Record<string, Brief> }).tracks;
const lock = lockJson as Record<string, LockEntry>;
const manifest = STUDIO_TRACK_MANIFEST as Readonly<Record<string, StudioTrackMeta>>;

const listEl = document.getElementById('list') as HTMLDivElement;
const nowEl = document.getElementById('now') as HTMLDivElement;
const statsEl = document.getElementById('stats') as HTMLDivElement;

let ctx: AudioContext | null = null;
const decoded = new Map<string, Promise<AudioBuffer>>();
let current: { stop: () => void; row: HTMLElement; button: HTMLButtonElement } | null = null;
let rafId = 0;

function audioCtx(): AudioContext {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function newUrl(meta: StudioTrackMeta): string {
  return new URL(meta.src.replace(/^\.\//, ''), new URL('../', window.location.href)).href;
}

function loadBuffer(meta: StudioTrackMeta): Promise<AudioBuffer> {
  let job = decoded.get(meta.id);
  if (!job) {
    job = fetch(newUrl(meta))
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.arrayBuffer();
      })
      .then((buf) => audioCtx().decodeAudioData(buf));
    decoded.set(meta.id, job);
  }
  return job;
}

function stopCurrent(): void {
  if (current) {
    current.stop();
    current.row.classList.remove('playing');
    current.button.classList.remove('on');
    (current.row.querySelector('.progress i') as HTMLElement).style.width = '0';
    current = null;
  }
  cancelAnimationFrame(rafId);
  nowEl.textContent = 'Nothing playing';
}

function trackProgress(row: HTMLElement, pos: () => number): void {
  const bar = row.querySelector('.progress i') as HTMLElement;
  const tick = (): void => {
    bar.style.width = `${Math.min(100, pos() * 100).toFixed(2)}%`;
    rafId = requestAnimationFrame(tick);
  };
  rafId = requestAnimationFrame(tick);
}

async function playNew(meta: StudioTrackMeta, row: HTMLElement, button: HTMLButtonElement, seam: boolean, label: string): Promise<void> {
  stopCurrent();
  nowEl.innerHTML = `Loading <b>${label}</b>...`;
  const ac = audioCtx();
  let buf: AudioBuffer;
  try {
    buf = await loadBuffer(meta);
  } catch (err) {
    nowEl.textContent = `Could not load ${meta.src}: ${String(err)}`;
    return;
  }
  const src = ac.createBufferSource();
  src.buffer = buf;
  src.connect(ac.destination);
  const loopStart = meta.loopStartSec;
  const loopLen = meta.loopEndSec - meta.loopStartSec;
  let offset = meta.loop ? loopStart : 0;
  if (meta.loop) {
    src.loop = true;
    src.loopStart = loopStart;
    src.loopEnd = meta.loopEndSec;
    if (seam) offset = Math.max(loopStart, meta.loopEndSec - 4);
  }
  const t0 = ac.currentTime;
  src.start(0, offset);
  src.onended = () => {
    if (current?.row === row) stopCurrent();
  };
  row.classList.add('playing');
  button.classList.add('on');
  current = { stop: () => { try { src.stop(); } catch { /* already stopped */ } }, row, button };
  nowEl.innerHTML = `<b>${label}</b> - ${seam ? 'seam check (wraps in 4 s)' : meta.loop ? `seamless loop, ${loopLen.toFixed(1)} s` : 'jingle'}`;
  trackProgress(row, () => {
    const el = ac.currentTime - t0 + (offset - loopStart);
    return meta.loop ? (el % loopLen) / loopLen : el / buf.duration;
  });
}

function playLegacy(id: string, commit: string, row: HTMLElement, button: HTMLButtonElement, label: string): void {
  stopCurrent();
  const audio = new Audio(versionUrl(commit, id));
  audio.loop = briefs[id]?.loop !== false;
  void audio.play().catch((err) => {
    nowEl.textContent = `Could not play legacy track: ${String(err)}`;
  });
  row.classList.add('playing');
  button.classList.add('on');
  current = { stop: () => audio.pause(), row, button };
  nowEl.innerHTML = `<b>${label}</b>`;
  trackProgress(row, () => (audio.duration ? audio.currentTime / audio.duration : 0));
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

function render(): void {
  let totalBytes = 0;
  let aiCount = 0;
  for (const [groupName, ids] of GROUPS) {
    listEl.append(el('div', 'group', groupName));
    for (const id of ids) {
      const meta = manifest[id];
      const brief = briefs[id];
      if (!meta || !brief) continue;
      totalBytes += meta.bytes;
      if (meta.source !== 'synth') aiCount += 1;
      const row = el('section', 'cue');
      const info = el('div');
      const title = el('div', 'title', brief.genre ?? id);
      title.append(el('span', 'occ', brief.occasion));
      info.append(title);
      const pills = el('div', 'meta');
      if (brief.inspiration) pills.append(el('span', 'pill insp', `inspired by ${brief.inspiration}`));
      if (brief.chip) pills.append(el('span', 'pill', brief.chip === 'snes' ? 'SNES-style samples' : 'Genesis-style FM'));
      pills.append(el('span', 'pill', `${meta.bpm} BPM${brief.key ? ` - ${brief.key}` : ''}`));
      pills.append(el('span', 'pill', meta.loop ? `${(meta.loopEndSec - meta.loopStartSec).toFixed(1)} s loop` : `${meta.durationSec.toFixed(1)} s jingle`));
      const lk = lock[id];
      pills.append(el('span', 'pill', meta.source === 'synth' ? 'synth' : lk ? `${lk.model} - take ${lk.take}` : meta.source));
      info.append(pills);

      const controls = el('div', 'controls');
      const label = `${brief.occasion}`;
      const bNew = el('button', 'new', 'New') as HTMLButtonElement;
      bNew.type = 'button';
      bNew.onclick = () => void playNew(meta, row, bNew, false, `${label} (new)`);
      controls.append(bNew);
      if (meta.loop) {
        const bSeam = el('button', '', 'Seam') as HTMLButtonElement;
        bSeam.type = 'button';
        bSeam.title = 'Start 4 s before the loop wraps';
        bSeam.onclick = () => void playNew(meta, row, bSeam, true, `${label} (seam)`);
        controls.append(bSeam);
      }
      for (const v of PREVIOUS_VERSIONS) {
        const bOld = el('button', '', v.label) as HTMLButtonElement;
        bOld.type = 'button';
        bOld.title = v.title;
        bOld.onclick = () => playLegacy(id, v.commit, row, bOld, `${label} (${v.label})`);
        controls.append(bOld);
      }

      const progress = el('div', 'progress');
      progress.append(el('i'));
      row.append(info, controls, progress);
      listEl.append(row);
    }
  }
  statsEl.textContent = `${aiCount}/${Object.keys(manifest).length} new cues - ${(totalBytes / 1048576).toFixed(1)} MiB`;
}

(document.getElementById('stop') as HTMLButtonElement).onclick = stopCurrent;
render();
