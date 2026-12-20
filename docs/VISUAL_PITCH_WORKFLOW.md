# Visual Pitch Workflow (Future-Proof Multi-Batch System)

This guide defines how Streets of Grump pitches visual improvements behind multi-variant feature flags inside **Dev Studio -> VISUAL PITCHES**, exports player decisions as GitHub Issues, and lets future agents cleanly productize choices and generate the next batch (`batch-02`, `batch-03`, ...).

## Core Files

| File | Scope | Role |
| --- | --- | --- |
| `src/systems/VisualFlags.ts` | Runtime + Studio (100% ASCII) | Typed multi-variant flag store (`off` + 2–3 named variants), URL `?vf=` parser/serializer, `?vfMode=preview` isolation, and `postMessage` live-swap bridge. |
| `src/studio/pitchCatalog.ts` | Studio-only | Multi-batch registry (`PITCH_BATCHES`, `VISUAL_PITCHES`) with problem statement, scale (`S`/`M`/`L`), deep links, variants, touched files, and `applyHint`. |
| `src/studio/pitchPreviews.ts` | Studio-only | Looping 60fps HTML5 Canvas previews (`320x168`) using real sprites/roads plus draggable `BEFORE / AFTER` Split Wipe rendering. |
| `src/studio/visualPitches.ts` | Studio-only | Renders the `VISUAL PITCHES` tab, persistent decisions (`streets-of-grump-pitch-decisions-v1`), inline `PLAYTEST HERE` `<dialog>` sandbox, and GitHub Issue / Agent JSON exporter. |

## Strict Constraints

1. **Zero regressions when `'off'`**: Every new flag defaults to `'off'`, keeping baseline gameplay and tests identical until promoted.
2. **Gate 4A ASCII safety**: Everything under `src/{scenes,entities,systems,data,config}/` (including `src/systems/VisualFlags.ts`) must remain strictly printable ASCII (`32..126`).
3. **Production & offline isolation**: Never import from `src/studio/` in game runtime code. Keep `dist-standalone/streets-of-grump.html` under `15.0 MiB`.
4. **Preview isolation**: Studio's inline sandbox passes `?embed=1&vfMode=preview&vf=<key>:<variant>` so previewing one pitch never reads or overwrites the user's saved Studio flags.
5. **Compact GitHub Issue URLs**: `OPEN GITHUB ISSUE` uses a compact table + minified JSON body capped so `encodeURIComponent(urlBody).length <= 3600` (full URL `< 4200` chars) to avoid GitHub HTTP 414 URI-length errors, while `COPY MARKDOWN` and `COPY AGENT PROMPT` keep the full verbose report.

## User Visual Taste & Steering Preferences

- **Avoid UI bloat / information overload:** Skip extra floor alignment guides, charge-lane corridors, portrait borders, or extra floating text clutter over gameplay.
- **Subtle, UI-aligned juice:** Keep squash-and-stretch very subtle and style hit/KO effects with crisp pixel-snapped retro framing (`#05060e`, `#ffcf44`, `#48e0f0`, `#e63946`).
- **Modern-retro bloom:** Prefer scanline-free flat crisp pixels with rich luminous bloom over dark CRT scanlines or barrel curvature.
- **Where to invest next:** Animation craft, background presentation & stage pacing/length, and almost-new visual/gameplay features rather than extra HUD overlays.

## Resolving a GitHub Issue From a Previous Batch

Issues exported by **OPEN GITHUB ISSUE** (or **COPY AGENT PROMPT**) contain a fenced `json` block:

```json
{
  "schemaVersion": 1,
  "batchId": "batch-01",
  "nextBatchRequested": true,
  "decisions": [
    {
      "id": "P01",
      "flagKey": "popupBackdrop",
      "decision": "accept",
      "variant": "shadow_pop",
      "note": "",
      "files": ["src/systems/StagePopups.ts", "src/systems/CombatSystem.ts"]
    }
  ]
}
```

For each entry in `decisions`:

1. **`accept`**:
   - Promote the chosen `variant` to unconditional default behavior in every listed file.
   - Remove the `visualFlags.get('<flagKey>')` branch and delete unused variant branches.
   - Remove `<flagKey>` from `src/systems/VisualFlags.ts` (`VISUAL_FLAG_VARIANTS`, `VISUAL_FLAG_BATCHES`, `DEFAULT_VISUAL_FLAGS`) and mark the pitch `'productized'` (or archive the batch as `'resolved'`).
2. **`tweak`**:
   - Apply the user's `note` adjustments to the chosen `variant`.
   - Either productize it immediately (if notes ask to ship it) or keep it behind the flag for another playtest pass.
3. **`reject`**:
   - Remove the prototype code from every listed file so the baseline `'off'` path remains cleanly.
   - Remove `<flagKey>` from `src/systems/VisualFlags.ts` and mark the pitch `'rejected'`.
4. **`undecided`**:
   - Leave untouched behind its flag (default `'off'`) for the next review pass.

## Adding the Next Batch (`batch-02`, 10–15 New Pitches)

1. Append new multi-variant keys to `VISUAL_FLAG_VARIANTS`, `VISUAL_FLAG_BATCHES` (`'batch-02'`), and `DEFAULT_VISUAL_FLAGS` (`'off'`) in `src/systems/VisualFlags.ts`.
2. Wire each flag cleanly into runtime scenes/entities/systems (100% ASCII, clean shutdown/destroy disposal, zero behavior change when `'off'`).
3. Add a new `PitchBatchDef` (`id: 'batch-02'`, `number: 2`, `status: 'active'`) and 10–15 `VisualPitchDef` entries in `src/studio/pitchCatalog.ts`, each with real deep links (`stage=...`, `hero=...`, `weapon=...`, optional `demoHp`/`demoRegen`, optional `altLaunch`).
4. Add a matching 4-second looping animated preview case for each new flag in `src/studio/pitchPreviews.ts`.
5. Run the full verification suite:
   ```bash
   npm run typecheck && npm test && npm run qa:assets -- --strict && npm run build:standalone && npm run build && npm run test:game
   ```
