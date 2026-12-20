import { featureFlags } from './FeatureFlags';
import { gamepadToast, playerGlyph } from './GamepadToast';
import { playerDevices } from './PlayerDevices';
import type { PlayerSlot, PromptAction } from './Controls';

export function controlHelp() {
  const meter = featureFlags.isEnabled('superMeterMode');
  const assist = featureFlags.isEnabled('teamAssist');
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
    ['SPECIAL / TURBO', binding('special', meter ? ' (STAR METER / RACE TURBO)' : ' (HP COST / RACE TURBO)')],
    ['DODGE ROLL', binding('dodge', ' OR 2X UP/DOWN')],
    ['TAG ASSIST', assist ? binding('assist', ' (SUMMON PARTNER)') : 'OFF'],
    ['THROW / BACK-HIT', binding('throw', ' OR HIT+JUMP')],
    ['SWAP / PAUSE', coop ? pair(i => playerGlyph('swap', i) + '/' + playerGlyph('pause', i))
      : binding('swap') + ' SWAP   ' + binding('pause') + ' PAUSE']
  ];
  return {
    header: coop ? pair(i => playerDevices.label(i)) : pad ? '[GAMEPAD / GAMEPI]' : '[KEYBOARD]',
    rows,
    special: meter ? 'STAR METER: COMBOS CHARGE SPECIALS WITH ZERO HP COST!' : 'CLASSIC: SPECIALS COST HP',
    hint: coop ? 'DOWN? HIT TO REJOIN. START PAUSES FOR BOTH.' : '2P CO-OP: P1 WASD+F/G/H   P2 ARROWS+J/K/L'
  };
}
