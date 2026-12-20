export type PlayerSlot = 0 | 1;
export type PromptAction = 'attack' | 'jump' | 'special' | 'swap' | 'throw' | 'dodge' | 'assist' | 'pause';
type Action = PromptAction | 'left' | 'right' | 'up' | 'down';
type Bindings = Record<Action, readonly string[]>;

// First entry is the primary key shown in tight spaces (HUD, pickups).
export const SHARED_KEYS: [Bindings, Bindings] = [
  {
    left: ['A'], right: ['D'], up: ['W'], down: ['S'],
    attack: ['F', 'Z'], jump: ['G', 'X'], special: ['H', 'C'], swap: ['Q', 'R', 'TAB'],
    throw: ['T', 'V'], dodge: ['B'], assist: ['E'], pause: ['ENTER']
  },
  {
    left: ['LEFT'], right: ['RIGHT'], up: ['UP'], down: ['DOWN'],
    attack: ['J', 'NUMPAD_ONE', 'FORWARD_SLASH'], jump: ['K', 'NUMPAD_TWO', 'PERIOD'],
    special: ['L', 'NUMPAD_THREE', 'COMMA'], swap: ['U', 'SHIFT', 'NUMPAD_ZERO'],
    throw: ['I', 'M', 'NUMPAD_FOUR'], dodge: ['N', 'NUMPAD_SIX'], assist: ['O', 'NUMPAD_FIVE'],
    pause: ['BACKSPACE']
  }
];

export const SOLO_KEYS: Bindings = {
  left: ['A', 'LEFT'], right: ['D', 'RIGHT'], up: ['W', 'UP'], down: ['S', 'DOWN'],
  attack: ['Z', 'J', 'F'], jump: ['X', 'K', 'G'], special: ['C', 'L', 'H'],
  swap: ['Q', 'U', 'R', 'TAB'], throw: ['V', 'I', 'T'], dodge: ['SHIFT', 'B'],
  assist: ['E'], pause: ['ENTER', 'SPACE']
};

// Shared menus accept the same attack, jump and start alternatives as combat.
export const COOP_MENU_KEYS: Bindings = {
  ...SOLO_KEYS,
  attack: [...SHARED_KEYS[0].attack, ...SHARED_KEYS[1].attack],
  jump: [...SHARED_KEYS[0].jump, ...SHARED_KEYS[1].jump],
  pause: [...SOLO_KEYS.pause, ...SHARED_KEYS[1].pause]
};

export const KEY_NAMES = new Set(['ESC', ...[SOLO_KEYS, ...SHARED_KEYS].flatMap(b => Object.values(b).flat())]);

// Standard Gamepad API layout. B is also an attack on four-button controllers.
export const PAD = {
  back: [8, 'BACK'], attack: [2, 'X/B'], jump: [0, 'A'], special: [3, 'Y'], swap: [4, 'LB'],
  throw: [5, 'RB'], dodge: [7, 'RT'], assist: [6, 'LT'], pause: [9, 'START']
} as const;

export function glyph(action: PromptAction, pad: boolean, slot?: PlayerSlot): string {
  if (pad) return PAD[action][1];
  if (slot !== undefined) return SHARED_KEYS[slot][action][0];
  if (action === 'pause') return 'ESC';
  if (action === 'dodge') return SOLO_KEYS.dodge[0];
  return SOLO_KEYS[action].slice(0, 2).join('/');
}
