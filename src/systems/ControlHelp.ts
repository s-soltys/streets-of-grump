import { gamepadToast, playerGlyph } from './GamepadToast';
import { playerDevices } from './PlayerDevices';
import type { PlayerSlot, PromptAction } from './Controls';

export function controlHelp() {
  const pad = gamepadToast.isConnected();
  const coop = playerDevices.coop;
  const pair = (label: (slot: PlayerSlot) => string) => `P1 ${label(0)}     P2 ${label(1)}`;
  const binding = (action: PromptAction, hint = '') =>
    coop ? pair(i => playerGlyph(action, i)) : playerGlyph(action, 0) + hint;
  const rows: [string, string][] = [
    ['MOVE / SPRINT', coop ? pair(i => playerDevices.pad(i) ? 'STICK' : i === 0 ? 'WASD' : 'ARROWS')
      : pad ? 'D-PAD / STICK (2X FWD: SPRINT)' : 'WASD / ARROWS (2X FWD: SPRINT)'],
    ['HIT / SHOOT / PICK', binding('attack', ' (HOLD FOR AUTO-FIRE)')],
    ['JUMP / VAULT', binding('jump', ' (VAULT LIGHTNING IN W3-R)')],
    ['SPECIAL / SUPER', binding('special', ' TAP (1 PIP) / HOLD (SUPER)')],
    ['DODGE ROLL', binding('dodge', ' OR 2X UP/DOWN')],
    ['TAG ASSIST', binding('assist', ' (SUMMON PARTNER)')],
    ['THROW / BACK-HIT', binding('throw', ' OR HIT+JUMP')],
    ['SWAP / PAUSE', coop ? pair(i => playerGlyph('swap', i) + '/' + playerGlyph('pause', i))
      : binding('swap') + ' SWAP   ' + binding('pause') + ' PAUSE']
  ];
  return {
    header: coop ? pair(i => playerDevices.label(i)) : pad ? '[GAMEPAD / GAMEPI]' : '[KEYBOARD]',
    rows,
    special: '3-PIP STAR GAUGE: TAP SPECIAL (1 PIP) OR HOLD AT MAX FOR SUPER!',
    hint: coop ? 'DOWN? HIT TO REJOIN. START PAUSES FOR BOTH.' : '2P CO-OP: P1 WASD+F/G/H   P2 ARROWS+J/K/L'
  };
}
