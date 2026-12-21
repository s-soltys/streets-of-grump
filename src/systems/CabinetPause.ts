import type Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { PAD, SHARED_KEYS } from './Controls';
import { connectedPads, padBusy, playerDevices } from './PlayerDevices';

// MOVES, feedback and controller recovery can overlap. Pause the whole game once so
// scene timers, HUD, hitstop and an existing PauseScene all retain their state.
export function wireCabinetPause(game: Phaser.Game, focusGame: () => void, signal: AbortSignal): void {
  // MOVES and the feedback panel. The feedback one may not exist.
  const dialogs = [...document.querySelectorAll<HTMLDialogElement>('#controls-dialog, #feedback-dialog')];
  const dialogOpen = () => dialogs.some(d => d.open);
  const notice = document.getElementById('controller-notice')!;
  const heldKeys = new Set<string>();
  const heldStarts = new Set<number>();
  let suspended = false;
  let ownsPause = false;
  let frame = 0;

  function hold(): void {
    if (suspended) return;
    suspended = true;
    ownsPause = !game.isPaused;
    if (ownsPause) game.pause();
    if (!dialogOpen()) focusGame();
    game.events.emit('sog:reset-input');
    fmSynth.setCabinetSuspended(true);
    for (const pad of connectedPads()) {
      if (pad?.buttons[PAD.pause[0]]?.pressed) heldStarts.add(pad.index);
    }
    frame = requestAnimationFrame(checkRelease);
  }

  function checkRelease(): void {
    const pads = connectedPads();
    playerDevices.check(pads);
    const slot = playerDevices.waiting;
    let busy = false;
    for (const pad of pads) {
      if (!pad?.connected) continue;
      const start = pad.buttons[PAD.pause[0]]?.pressed;
      if (!start) heldStarts.delete(pad.index);
      if (start && !heldStarts.has(pad.index)) {
        heldStarts.add(pad.index);
        if (!dialogOpen() && slot !== undefined) playerDevices.restore(slot, pad);
      }
      if ((!playerDevices.coop || playerDevices.owner(pad) !== undefined) && padBusy(pad)) busy = true;
    }

    const waiting = playerDevices.waiting;
    if (dialogOpen() || waiting !== undefined || busy || heldKeys.size) {
      notice.hidden = dialogOpen();
      const message = waiting === undefined
        ? 'Release controls to resume'
        : `P${waiting + 1} controller disconnected. Press Start on a free pad or ${SHARED_KEYS[waiting].attack[0]} for keyboard.`;
      if (notice.textContent !== message) notice.textContent = message;
      frame = requestAnimationFrame(checkRelease);
      return;
    }
    notice.hidden = true;
    suspended = false;
    heldStarts.clear();
    game.events.emit('sog:reset-input');
    if (ownsPause) game.resume();
    fmSynth.setCabinetSuspended(false);
    focusGame();
  }

  function checkDevices(disconnected?: Gamepad): void {
    if (!playerDevices.coop) return;
    playerDevices.check(connectedPads(), disconnected);
    if (playerDevices.waiting !== undefined) hold();
  }

  const checkFrame = () => checkDevices();
  game.events.on('poststep', checkFrame);
  window.addEventListener('gamepaddisconnected', e => checkDevices(e.gamepad), { signal });
  const observer = new MutationObserver(() => { if (dialogOpen()) hold(); });
  for (const dialog of dialogs) {
    observer.observe(dialog, { attributes: true, attributeFilter: ['open'] });
    dialog.addEventListener('close', focusGame, { signal });
  }

  window.addEventListener('keydown', e => {
    const target = e.target instanceof Element ? e.target : null;
    const interactive = target?.closest('button, a, input, select, textarea, dialog');
    if (dialogOpen() || suspended || interactive) {
      // Preserve native button activation, dialog traversal and Escape.
      e.stopImmediatePropagation();
      if (suspended && !dialogOpen() && !interactive && !e.repeat) {
        const slot = playerDevices.waiting;
        if (slot !== undefined && e.key.toUpperCase() === SHARED_KEYS[slot].attack[0]) {
          playerDevices.restore(slot);
        }
      }
    }
    if (!e.metaKey && !e.ctrlKey && !e.altKey) heldKeys.add(e.code);
  }, { capture: true, signal });
  window.addEventListener('keyup', e => heldKeys.delete(e.code), { capture: true, signal });
  window.addEventListener('blur', () => heldKeys.clear(), { signal });
  signal.addEventListener('abort', () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    game.events.off('poststep', checkFrame);
    notice.hidden = true;
    if (suspended) fmSynth.setCabinetSuspended(false);
    if (suspended && ownsPause) game.resume();
  });
}
