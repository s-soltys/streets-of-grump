import type Phaser from 'phaser';

/**
 * 4-Frame Calm Portrait Contract (`384x96` = 4x1 of `96x96`):
 *   - `0`: Canonical neutral closed portrait (rest state).
 *   - `1`: Soft half-open mouth (~2px parting; half-lidded eyelid on Ninja Brian).
 *   - `2`: Natural conversational open mouth (~4px parting; full calm blink on Ninja Brian).
 *   - `3`: Dramatic shout / Death Glare / prophecy frame (STRICTLY BANNED during speech!).
 */
export type PortraitFrame = 0 | 1 | 2 | 3;

export const PORTRAIT_ANIM_MAP: Readonly<Record<string, string>> = {
  'portrait-danny': 'portrait-danny-anim',
  'portrait-brian': 'portrait-brian-anim',
  'portrait-arin': 'portrait-arin-anim',
  'portrait-jimothy': 'portrait-jimothy-anim',
  'portrait-boss_sven': 'portrait-boss-sven-anim',
  'portrait-boss_baki': 'portrait-boss-baki-anim',
  'portrait-boss_yujiro': 'portrait-boss-yujiro-anim',
  'portrait-jk': 'portrait-boss-jk-anim',
  'portrait-jk-beast': 'portrait-boss-jk-beast-anim',
  'portrait-corvid_elder': 'portrait-corvid-elder-anim',
  'portrait-anita': 'portrait-boss-anita-anim',
  'portrait-jock': 'portrait-boss-jock-anim',
  'portrait-duke': 'portrait-boss-duke-anim',
  'portrait-guild': 'portrait-boss-guild-anim',
  'portrait-leeroy': 'portrait-boss-leeroy-anim',
  'portrait-uglysonic': 'portrait-boss-uglysonic-anim',
  'portrait-owl': 'portrait-boss-owl-anim',
  'portrait-necromancer': 'portrait-boss-necromancer-anim',
  'portrait-lucia': 'portrait-boss-lucia-anim',
  'portrait-jason': 'portrait-boss-jason-anim',
  'portrait-neverbone': 'portrait-boss-neverbone-anim',
  'portrait-samuraibarry': 'portrait-boss-samuraibarry-anim'
};

const MIN_BEAT_MS = 95;
const BEAT_SPAN_MS = 41; // 95..135ms inclusive
const BRIAN_BLINK_MIN_MS = 5500;
const BRIAN_BLINK_SPAN_MS = 2000; // 5.5..7.5s
const BRIAN_BLINK_TOTAL_MS = 200; // 45ms half -> 110ms closed -> 45ms half -> open

export function resolvePortraitAnimKey(scene: Phaser.Scene, portraitKey: string): string | null {
  const animKey = PORTRAIT_ANIM_MAP[portraitKey] ?? `${portraitKey}-anim`;
  return scene.textures.exists(animKey) ? animKey : null;
}

export function isBlinkOnlyPortrait(portraitKey: string): boolean {
  return portraitKey.includes('brian');
}

function isVowelCode(code: number): boolean {
  const c = code >= 97 && code <= 122 ? code - 32 : code;
  return c === 65 || c === 69 || c === 73 || c === 79 || c === 85 || c === 89; // A E I O U Y
}

function isWordCharCode(code: number): boolean {
  return (
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    (code >= 48 && code <= 57)
  );
}

function isPhrasePunctCode(code: number): boolean {
  // . , ! ? : ; - ( )
  return (
    code === 46 ||
    code === 44 ||
    code === 33 ||
    code === 63 ||
    code === 58 ||
    code === 59 ||
    code === 45 ||
    code === 40 ||
    code === 41
  );
}

function startsWithEllipsis(text: string): boolean {
  let i = 0;
  const len = text.length;
  while (i < len && text.charCodeAt(i) === 32) i += 1;
  return i + 2 < len && text.charCodeAt(i) === 46 && text.charCodeAt(i + 1) === 46 && text.charCodeAt(i + 2) === 46;
}

/**
 * Shared zero-allocation portrait speech & blink envelope controller.
 *
 * Drives smooth 3-state vowel/syllable-aware mouth animation (`0 -> 1 -> 2 -> 1 -> 0`)
 * with max 1-step frame transitions per `95–135ms` beat, calm `160–250ms` phrase holds,
 * serene upper-eyelid blinking exclusively on Ninja Brian, and zero `f3` speech strobing.
 */
export class PortraitTalkController {
  private currentFrame: PortraitFrame = 0;
  private isBrian = false;
  private isSilentLine = false;
  private postLineHoldFrame: 0 | 3 = 0;

  private beatMs = 0;
  private pauseHoldMs = 0;
  private sameFrameBeats = 0;
  private beatSeq = 0;
  private lastScannedCharIdx = -1;

  private blinkCountdownMs = 6000;
  private blinkElapsedMs = -1;

  private timedElapsedMs = 0;
  private timedSpeakMs = 900;

  public startLine(portraitKey: string, text: string, postLineHoldFrame: 0 | 3 = 0): void {
    this.currentFrame = 0;
    this.isBrian = isBlinkOnlyPortrait(portraitKey);
    this.isSilentLine = startsWithEllipsis(text);
    this.postLineHoldFrame = this.isBrian || this.isSilentLine ? 0 : postLineHoldFrame;

    this.beatMs = 45;
    this.pauseHoldMs = 0;
    this.sameFrameBeats = 0;
    this.beatSeq = 0;
    this.lastScannedCharIdx = -1;

    this.blinkElapsedMs = -1;
    if (this.blinkCountdownMs <= 400 || this.blinkCountdownMs > BRIAN_BLINK_MIN_MS + BRIAN_BLINK_SPAN_MS) {
      this.blinkCountdownMs = BRIAN_BLINK_MIN_MS + Math.floor(Math.random() * BRIAN_BLINK_SPAN_MS);
    }

    this.timedElapsedMs = 0;
    this.timedSpeakMs = Math.max(680, Math.min(1550, text.length * 34));
  }

  public getFrame(): PortraitFrame {
    return this.currentFrame;
  }

  /** True when a speaking (non-Brian) character currently has an open mouth/beak (`f1` or `f2`). */
  public isMouthOpen(): boolean {
    return !this.isBrian && (this.currentFrame === 1 || this.currentFrame === 2);
  }

  /** Smoothly drives BanterOverlay's fixed-text speech burst without per-frame allocations. */
  public updateTimed(dtMs: number, text: string): PortraitFrame {
    this.timedElapsedMs += dtMs;
    if (this.timedElapsedMs < this.timedSpeakMs && text.length > 0) {
      const ratio = this.timedElapsedMs / Math.max(1, this.timedSpeakMs);
      const virtualCharCount = Math.min(text.length, Math.max(1, Math.ceil(ratio * text.length)));
      return this.update(dtMs, text, virtualCharCount, false);
    }
    return this.update(dtMs, text, text.length, true);
  }

  public update(dtMs: number, text: string, charCount: number, lineDone: boolean): PortraitFrame {
    if (this.isBrian) {
      return this.updateBrianBlink(dtMs);
    }

    if (this.isSilentLine) {
      return this.stepTowardRest(dtMs, 0);
    }

    if (lineDone) {
      return this.stepTowardRest(dtMs, this.postLineHoldFrame);
    }

    // Active speaking envelope (STRICTLY frames 0, 1, 2 — NEVER f3!)
    const len = text.length;
    const idx = len > 0 ? Math.max(0, Math.min(len - 1, charCount - 1)) : -1;
    const chCode = idx >= 0 ? text.charCodeAt(idx) : 32;

    if (idx !== this.lastScannedCharIdx && idx >= 0) {
      // Detect phrase punctuation / ellipses / double-dash pauses freshly crossed by typewriter
      const scanStart = Math.max(0, this.lastScannedCharIdx + 1);
      for (let i = scanStart; i <= idx; i++) {
        const c = text.charCodeAt(i);
        if (c === 46 || c === 33 || c === 63) {
          // Sentence end or ellipsis: calm 220..250ms closed-mouth hold
          this.pauseHoldMs = Math.max(this.pauseHoldMs, 235);
        } else if (c === 44 || c === 58 || c === 59 || c === 45) {
          // Clause pause (comma, colon, semicolon, dash): calm 175..205ms hold
          this.pauseHoldMs = Math.max(this.pauseHoldMs, 190);
        }
      }
      this.lastScannedCharIdx = idx;
    }

    if (this.pauseHoldMs > 0) {
      this.pauseHoldMs = Math.max(0, this.pauseHoldMs - dtMs);
    }

    let target: 0 | 1 | 2 = 0;
    if (this.pauseHoldMs > 0 || chCode === 32 || isPhrasePunctCode(chCode)) {
      target = 0;
    } else if (isVowelCode(chCode)) {
      target = 2;
    } else if (isWordCharCode(chCode)) {
      // Look 1 char ahead in the same syllable: if immediately preceding a vowel, open softly to 1
      target = 1;
    }

    this.beatMs -= dtMs;
    if (this.beatMs <= 0) {
      const nextBeat = MIN_BEAT_MS + ((this.beatSeq * 17 + (chCode & 31)) % BEAT_SPAN_MS);
      this.beatSeq += 1;
      this.beatMs = nextBeat;

      // Clamp any defensive stray state to speaking range [0..2]
      let cur: 0 | 1 | 2 = this.currentFrame === 3 ? 0 : this.currentFrame;

      if (cur < target) {
        cur = (cur + 1) as 0 | 1 | 2;
        this.sameFrameBeats = 0;
      } else if (cur > target) {
        cur = (cur - 1) as 0 | 1 | 2;
        this.sameFrameBeats = 0;
      } else {
        this.sameFrameBeats += 1;
        // Gently articulate repeated vowels/consonants without ever jumping >1 step
        if (cur === 2 && this.sameFrameBeats >= 2) {
          cur = 1;
          this.sameFrameBeats = 0;
        } else if (cur === 1 && target === 1 && this.sameFrameBeats >= 3) {
          cur = 2;
          this.sameFrameBeats = 0;
        }
      }

      // When closing onto f0 at a space between words, hold closed briefly (~160ms) for clean phrasing
      if (cur === 0 && target === 0 && chCode === 32 && this.pauseHoldMs <= 0) {
        this.pauseHoldMs = 160;
      }

      this.currentFrame = cur;
    }

    return this.currentFrame;
  }

  private stepTowardRest(dtMs: number, finalRest: 0 | 3): PortraitFrame {
    if (this.currentFrame === finalRest) {
      return this.currentFrame;
    }

    // Never snap 2 -> 0 or 2 -> 3 instantaneously; step down smoothly 2 -> 1 -> 0 first!
    if (this.currentFrame === 2 || this.currentFrame === 1) {
      this.beatMs -= dtMs;
      if (this.beatMs <= 0) {
        this.currentFrame = (this.currentFrame - 1) as 0 | 1;
        this.beatMs = MIN_BEAT_MS;
      }
      return this.currentFrame;
    }

    // At 0 and awaiting calm non-strobing post-line hold (e.g. Elder Corvid final prophecy f3)
    if (this.currentFrame === 0 && finalRest === 3) {
      this.currentFrame = 3;
      return this.currentFrame;
    }

    this.currentFrame = finalRest;
    return this.currentFrame;
  }

  private updateBrianBlink(dtMs: number): PortraitFrame {
    if (this.blinkElapsedMs >= 0) {
      this.blinkElapsedMs += dtMs;
      if (this.blinkElapsedMs < 45) {
        this.currentFrame = 1;
      } else if (this.blinkElapsedMs < 155) {
        this.currentFrame = 2;
      } else if (this.blinkElapsedMs < BRIAN_BLINK_TOTAL_MS) {
        this.currentFrame = 1;
      } else {
        this.blinkElapsedMs = -1;
        this.currentFrame = 0;
        this.blinkCountdownMs = BRIAN_BLINK_MIN_MS + Math.floor(Math.random() * BRIAN_BLINK_SPAN_MS);
      }
      return this.currentFrame;
    }

    this.currentFrame = 0;
    this.blinkCountdownMs -= dtMs;
    if (this.blinkCountdownMs <= 0) {
      this.blinkElapsedMs = 0;
      this.currentFrame = 1;
    }
    return this.currentFrame;
  }
}
