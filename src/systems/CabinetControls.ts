import type Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { GAME_VERSION_LABEL } from '../config/display';
import { wireCabinetPause } from './CabinetPause';
import { SHARED_KEYS, type PromptAction } from './Controls';
import { onControlsChange, playerGlyph } from './GamepadToast';
import { playerDevices } from './PlayerDevices';
import { settingsStore } from './SettingsStore';
import { visualFlags } from './VisualFlags';

export function wireCabinetControls(game: Phaser.Game, studioEnabled: boolean): () => void {
  const controller = new AbortController();
  const { signal } = controller;
  const embedded = new URLSearchParams(window.location.search).get('embed') === '1';
  if (embedded) {
    document.documentElement.classList.add('sog-embedded');
  }
  const crt = document.getElementById('btn-scanlines')!;
  const vdp = document.getElementById('btn-vdp')!;
  const audio = document.getElementById('btn-mute')!;
  const viewport = document.getElementById('screen-viewport')!;
  const world = document.getElementById('cabinet-world-label')!;
  const help = document.querySelector<HTMLDialogElement>('#controls-dialog')!;
  world.textContent = GAME_VERSION_LABEL;

  function focusGame(): void {
    const canvas = game.canvas;
    if (!canvas || help.open) return;
    canvas.tabIndex = 0;
    canvas.focus({ preventScroll: true });
  }
  wireCabinetPause(game, focusGame, signal);

  // The bars can wrap when the stage name or device prompts change, even
  // without a window resize. Refresh immediately, including while paused.
  const layout = new ResizeObserver(() => {
    if (game.canvas && game.scale.getParentBounds()) game.scale.refresh();
  });
  layout.observe(document.getElementById('game-container')!);

  let retryAudio = false;
  function syncUi(): void {
    const s = settingsStore.get();
    const classic = s.vdpQuantize;
    crt.setAttribute('aria-pressed', String(s.crt));
    crt.textContent = s.crt ? 'BLOOM: ON' : 'BLOOM: OFF';
    document.getElementById('crt-overlay')?.classList.toggle('is-off', !s.crt);
    viewport.classList.toggle('bloom-off', !s.crt);
    viewport.setAttribute('data-vf-active', visualFlags.toQueryString());
    vdp.setAttribute('aria-pressed', String(classic));
    vdp.textContent = classic ? '9-BIT: ON' : '9-BIT: OFF';
    audio.setAttribute('aria-pressed', String(!s.muted));
    audio.textContent = s.muted ? 'AUDIO: OFF' : retryAudio ? 'AUDIO: RETRY' : 'AUDIO: ON';
    document.querySelectorAll<HTMLElement>('[data-super-cost]').forEach(el => {
      el.textContent = 'Star meter';
    });
    document.querySelectorAll<HTMLElement>('[data-assist]').forEach(el => { el.hidden = false; });
    document.querySelectorAll<HTMLElement>('[data-player-keys]').forEach(el => {
      const slot = el.dataset.playerKeys === '1' ? 0 : 1;
      const pad = playerDevices.pad(slot);
      // Outside co-op this still shows the keys the two players will get.
      const key = (action: PromptAction) => playerDevices.coop ? playerGlyph(action, slot) : SHARED_KEYS[slot][action][0];
      const move = pad ? 'Pad' : slot === 0 ? 'WASD' : 'Arrows';
      const lines = [
        `${move} / ${key('attack')} Hit / ${key('jump')} Jump / ${key('special')} Special`,
        `${key('dodge')} Roll / ${key('assist')} Assist`,
        `${key('throw')} Throw / ${key('swap')} Swap / ${key('pause')} Pause`
      ];
      el.querySelectorAll('dd').forEach((value, i) => { value.textContent = lines[i]; });
    });
  }

  const unsubscribe = [settingsStore.subscribe(syncUi), visualFlags.subscribe(syncUi), onControlsChange(syncUi)];
  syncUi();
  let audioTimer = 0;
  function unlock(): void {
    fmSynth.unlock();
    window.clearTimeout(audioTimer);
    audioTimer = window.setTimeout(() => {
      if (game.isPaused) return;
      retryAudio = !fmSynth.audioReady;
      syncUi();
    }, 500);
  }

  crt.addEventListener('click', () => settingsStore.update({ crt: !settingsStore.get().crt }), { signal });
  vdp.addEventListener('click', () => settingsStore.update({ vdpQuantize: !settingsStore.get().vdpQuantize }), { signal });
  audio.addEventListener('click', () => {
    unlock();
    settingsStore.update({ muted: !retryAudio && !settingsStore.get().muted });
  }, { signal });
  document.getElementById('btn-fullscreen')?.addEventListener('click', () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void viewport.requestFullscreen?.();
  }, { signal });
  document.addEventListener('fullscreenchange', focusGame, { signal });
  document.querySelector('.cabinet-actions')?.addEventListener('click', e => {
    if (e.target instanceof HTMLButtonElement && e.target.id !== 'btn-controls') focusGame();
  }, { signal });
  viewport.addEventListener('pointerdown', focusGame, { signal });
  window.addEventListener('pointerdown', unlock, { once: true, signal });
  window.addEventListener('keydown', unlock, { once: true, capture: true, signal });
  window.addEventListener('sog:stage-change', e => {
    world.textContent = (e as CustomEvent<string>).detail || GAME_VERSION_LABEL;
  }, { signal });

  if (!studioEnabled || '__SOG_INLINE_ASSETS__' in window) document.getElementById('btn-studio')?.remove();
  if (!('commandForElement' in HTMLButtonElement.prototype)) {
    document.getElementById('btn-controls')?.addEventListener('click', () => help.showModal(), { signal });
  }
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e: PointerEvent) => {
      const r = help.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    help.addEventListener('pointerdown', e => { pressedOutside = outside(e); }, { signal });
    help.addEventListener('pointerup', e => { if (pressedOutside && outside(e)) help.close(); }, { signal });
  }
  return () => {
    controller.abort();
    layout.disconnect();
    window.clearTimeout(audioTimer);
    for (const off of unsubscribe) off();
  };
}
