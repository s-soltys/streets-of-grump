# Music Pipeline (v2)

Every soundtrack cue starts as a **brief** and ends as a seamless, loudness-matched MP3 plus a
manifest entry. Three sources are supported per cue:

| `source` | Produced by | Raw input |
| --- | --- | --- |
| `lyria` | `tools/music/generate_lyria.py` -> `tools/music/ingest_music.py` | Google Lyria takes (git-ignored cache) |
| `file`  | `tools/music/ingest_music.py` | A committed file, e.g. a clip downloaded from Google AI Studio |
| `synth` | `tools/render_soundtrack.py` (legacy FM/FluidSynth renderer) | `src/audio/tracks.ts` |

The runtime (`src/audio/fmSynth.ts`) does not care about the source: it streams
`public/assets/audio/<id>.mp3` and loops `loopStartSec -> loopEndSec` from
`src/audio/trackManifest.ts`. The in-code synth (`tracks.ts`) stays as the offline /
standalone fallback.

## Files

```
assets-src/music/briefs.json      # source of truth: occasion, inspiration, genre, bpm, key, prompt, model
assets-src/music/music.lock.json  # what was shipped: take #, raw sha256, loop points, LUFS (commit this)
assets-src/music/takes/<id>/      # raw Lyria takes + sidecar json (git-ignored, regenerable)
assets-src/music/inbox/           # put manually generated clips here for `file` briefs (commit these)
public/assets/audio/<id>.mp3      # shipped cue (commit this)
src/audio/trackManifest.ts        # generated, never hand-edit
music-lab/  src/musicLab/         # Music Lab page: old vs new, seam audition
```

## Creative rules

- **Variety first.** The v1 soundtrack failed because every cue shared one synth palette and a
  116-144 BPM pocket. Each brief must differ from the others in genre, tempo, key and
  instrumentation.
- **Unmistakable inspirations.** Each cue names its `inspiration` act(s) (Pet Shop Boys, NSP,
  TWRP, Roxette, The Prodigy, Simple Minds, Poets of the Fall, Metal Slug...). Lyria prompts must
  describe the act's *signature sound* (e.g. "Fairlight-style orchestra hits, sequenced octave
  bass") rather than name the artist - that is Google's prompting guideline and it also produces
  more faithful results.
- **Instrumental only.** `globalPrompt` forbids vocals/lyrics; reject any take that has them.
- **Early-80s synth-score flavor.** `aestheticPrompt` is appended to every cue: minimalist analog-synth
  film-score traits (hypnotic synth-bass ostinatos, pulsing sequences, ominous synth brass, sparse
  drum machines, cold nocturnal suspense). Give each cue a different trademark of that style
  (odd-meter piano ostinato, marching drum-machine snares, bluesy groove, Eastern synth-rock,
  heartbeat pulse) so the shared flavor does not make the cues sound alike.
- **16-bit era, not modern hi-fi.** Every cue picks a `chip` preset from `chipPresets`:
  `genesis` (Mega Drive YM2612 FM voices, crunchy PCM drums, PSG blips - gritty, punchy) or
  `snes` (Super Nintendo 32 kHz samples, Gaussian-filtered warmth, console echo). The preset adds
  a chip-specific sentence to the prompt **and** a DSP colour stage in ingest (see below). Use the
  chip that suits the inspiration, and mix both across the soundtrack for variety.

## Everyday commands

```bash
# 1. Preview the exact prompts (free)
python3 tools/music/generate_lyria.py --dry-run --tracks boss

# 2. Generate takes (needs GEMINI_API_KEY, see "API keys" below)
GEMINI_API_KEY="$(pbpaste)" python3 tools/music/generate_lyria.py --tracks boss --takes 3

# 3. Score takes, then ingest (auto-picks the best loop, or pin one)
python3 tools/music/ingest_music.py --list --tracks boss
python3 tools/music/ingest_music.py --tracks boss            # keeps lock-file pin if present
python3 tools/music/ingest_music.py --tracks boss --take 3   # pin a specific take
python3 tools/music/ingest_music.py --tracks boss --reselect # forget the pin, auto-pick

# 4. Gate + listen
npm run qa:audio
npm run dev   # then open http://localhost:5173/music-lab/
```

Cost reference (Dec 2026): `lyria-4` = $0.10 per request (60 s WAV, 48 kHz),
`lyria-3-clip-preview` = 30 s MP3 clips. A full 21-cue x 2-take regeneration is roughly $3-4.

### Using a clip made by hand in Google AI Studio

1. Download the clip into `assets-src/music/inbox/<id>.wav` (or `.mp3`).
2. In `briefs.json` set that cue's `"source": "file"` and `"file": "assets-src/music/inbox/<id>.wav"`.
3. `python3 tools/music/ingest_music.py --tracks <id>` and commit the inbox file, MP3, manifest and lock.

## What ingest does

0. **Take filter + 16-bit colour** - only takes whose recorded prompt equals the brief's current
   prompt are considered (editing a brief retires its old takes; `--any-prompt` overrides). Each
   take then goes through the cue's chip DSP (`chipPresets.<chip>.dsp`, overridable per cue with a
   `dsp` object): narrower stereo `width`, soft-saturation `drive`, gentle `lowpassHz` roll-off,
   resampling to the chip's `sampleRateHz` with an undithered `bits` DAC, and a `zohMix` blend of
   zero-order-hold upsampling for Genesis-style PCM aliasing grit.
1. **Loop search** - log-band spectral self-similarity over 1.5 s before / 3 s after every candidate
   seam pair; window length limited to `minLoopSec..maxLoopSec`, ignoring the first/last second.
2. **Seam alignment** - waveform cross-correlation (+-23 ms) so the wrap is phase-aligned, then the
   whole window is slid (both ends equally) onto the nearest transient so codec noise at the wrap is
   masked by an attack; a 60 ms constant-gain crossfade folds the tail into the pre-loop audio.
3. **Mastering** - BS.1770 integrated loudness to `loudnessLufs` (-14), cyclic look-ahead limiter
   (the loop is limited as a ring, so there is no gain jump at the seam), re-encoded until the
   decoded MP3's true peak is <= `truePeakDb`.
4. **Packaging** - 200 ms cyclic pre/post-roll (`loopStartSec = 0.2`), 128 kbps / 44.1 kHz MP3 with an
   "AI-generated music (Google Lyria ...)" comment tag (provenance; Lyria audio also carries
   Google's inaudible SynthID watermark).
5. Jingles (`"loop": false`) are trimmed at the first natural decay after ~60% of `targetSec`, or
   faded at the quietest point near it.

## QA gates (`npm run qa:audio`)

Per-source gates in `tools/qa_audio_audit.py`:

- All cues: LUFS -14 +-1.2, true peak <= -0.8 dBTP, 0 clips, total <= 13 MiB, <= 768 KiB per cue.
- `synth` cues keep the original warm-mix spectral gates and the absolute -42 dB seam gate.
- `lyria` / `file` cues: centroid 300-4500 Hz (dark drone stings allowed), 2.5-6.5 kHz <= 22%, harsh/body <= 0 dB, and a
  **relative seam gate** - the wrap's click energy must not exceed the 95th percentile of the
  track's own sample-to-sample roughness, and the pre-roll must match the loop tail to < -6 dB.

## API keys (never commit them)

- Keys are read only from `GEMINI_API_KEY` in the environment of the one command that needs it.
  Do not put them in `.env` files inside the repo, in `briefs.json`, in shell history
  (`GEMINI_API_KEY=AIza... cmd` is recorded - use `"$(pbpaste)"` or a password manager CLI such as
  `"$(op read op://Private/Gemini/credential)"`), or in chat messages.
- When working with Claude Code in T3, the agent asks for the key in a private secret card; the
  value is stored outside the repo and injected only into the generation command.
- CI never generates music, so no key is needed in GitHub Actions. If that ever changes, store it as
  a repository secret (`gh secret set GEMINI_API_KEY`) and reference `${{ secrets.GEMINI_API_KEY }}`.
- Restrict the key to the Generative Language API in Google Cloud console and rotate it after a
  generation session if it was shared.
