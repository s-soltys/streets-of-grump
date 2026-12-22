import type { GameSettings } from '../types/game';

export const DEFAULT_SETTINGS: GameSettings = {
  crt: true,
  vdpQuantize: true,
  friendlyFire: false,
  muted: false,
  musicVol: 0.36,
  sfxVol: 0.65,
  difficulty: 'normal',
  calmFx: false
};

export function parseSettings(raw: unknown): GameSettings {
  const values = raw && typeof raw === 'object' ? raw as Partial<GameSettings> : {};
  const volume = (v: unknown, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback;
  return {
    crt: typeof values.crt === 'boolean' ? values.crt : DEFAULT_SETTINGS.crt,
    vdpQuantize: typeof values.vdpQuantize === 'boolean' ? values.vdpQuantize : DEFAULT_SETTINGS.vdpQuantize,
    friendlyFire: typeof values.friendlyFire === 'boolean' ? values.friendlyFire : DEFAULT_SETTINGS.friendlyFire,
    muted: typeof values.muted === 'boolean' ? values.muted : DEFAULT_SETTINGS.muted,
    musicVol: volume(values.musicVol, DEFAULT_SETTINGS.musicVol),
    sfxVol: volume(values.sfxVol, DEFAULT_SETTINGS.sfxVol),
    difficulty: values.difficulty === 'hard' ? 'hard' : 'normal',
    calmFx: typeof values.calmFx === 'boolean' ? values.calmFx : DEFAULT_SETTINGS.calmFx
  };
}
