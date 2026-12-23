# Visual ideas behind a switch

How visual ideas become playable variants in **Dev Studio -> VISUAL PITCHES**, how the owner's answers come back, and how they are built or removed.

Batches 01 to 11 are closed and no switch is left in `VISUAL_FLAG_VARIANTS`. The next batch is 12. Start one only when the owner asks for it: a single question is a card in `src/studio/decisions.ts` instead.

Read [`TASTE.md`](TASTE.md) before you design a batch. It lists what was already turned down.

## Core Files

| File | Scope | Role |
| --- | --- | --- |
| `src/systems/VisualFlags.ts` | Runtime + Studio (100% ASCII) | Typed multi-variant flag store (`off` + 2–3 named variants), URL `?vf=` parser/serializer, `?vfMode=preview` isolation, and `postMessage` live-swap bridge. |
| `src/studio/pitchCatalog.ts` | Studio-only | Multi-batch registry (`PITCH_BATCHES`, `VISUAL_PITCHES`) with problem statement, scale (`S`/`M`/`L`), deep links, variants, touched files, and `applyHint`. |
| `src/studio/pitchPreviews.ts` | Studio-only | Looping 60fps HTML5 Canvas previews (`320x168`) using real sprites/roads plus draggable `BEFORE / AFTER` Split Wipe rendering. |
| `src/studio/visualPitches.ts` | Studio-only | Renders the `VISUAL PITCHES` tab, persistent decisions (`streets-of-grump-pitch-decisions-v1`), inline `PLAYTEST HERE` `<dialog>` sandbox, and GitHub Issue / Agent JSON exporter. |

## Strict Constraints

1. **Zero regressions when `'off'`**: Every new flag defaults to `'off'`, keeping baseline gameplay and tests identical until promoted.
2. **ASCII only**: Everything under `src/{scenes,entities,systems,data,config}/` (including `src/systems/VisualFlags.ts`) must remain strictly printable ASCII (`32..126`).
3. **Production & offline isolation**: Never import from `src/studio/` in game runtime code.
4. **Preview isolation**: Studio's inline sandbox passes `?embed=1&vfMode=preview&vf=<key>:<variant>` so previewing one pitch never reads or overwrites the user's saved Studio flags.
5. **Compact GitHub Issue URLs**: `OPEN GITHUB ISSUE` uses a compact table + minified JSON body capped so `encodeURIComponent(urlBody).length <= 3600` (full URL `< 4200` chars) to avoid GitHub HTTP 414 URI-length errors, while `COPY MARKDOWN` and `COPY AGENT PROMPT` keep the full verbose report.

## Resolving a GitHub Issue From a Previous Batch

Issues exported by **OPEN GITHUB ISSUE** (or **COPY AGENT PROMPT**) contain a fenced `json` block:

```json
{
  "schemaVersion": 1,
  "batchId": "batch-12",
  "nextBatchRequested": true,
  "decisions": [
    {
      "id": "P116",
      "flagKey": "exampleFlag",
      "decision": "accept",
      "variant": "variant_b",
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

Then record in [`TASTE.md`](TASTE.md) what a rejection says about the owner's taste, if it is new.

## Adding a batch

1. Add the new keys with their variants to `VISUAL_FLAG_VARIANTS`, `VISUAL_FLAG_BATCHES` and `DEFAULT_VISUAL_FLAGS` (`'off'`) in `src/systems/VisualFlags.ts`.
2. Wire each flag into the scenes, entities and systems it needs. With `'off'` nothing changes, and everything it creates is removed on shutdown.
3. Add a `PitchBatchDef` with `status: 'active'` and its `VisualPitchDef` entries to `src/studio/pitchCatalog.ts`, each with real deep links (`stage=...`, `hero=...`, `weapon=...`, optional `demoHp`, `demoRegen` and `altLaunch`). Pitch numbers go on from the last one in the file.
4. Add a looping preview for each new flag to `src/studio/pitchPreviews.ts`.
5. Look at every variant in the game, then run `npm run verify`.
