---
name: decision-card
description: Put a question of taste in front of the owner as a card in Dev Studio, or build the answers that came back. Use when several solutions are reasonable and the difference is taste, and when the owner pastes answers from DECISIONS.
---

# Decision card

## Is it a card?

- A bug or a clear improvement: build it, no card.
- Answered in `docs/TASTE.md` or `story/STORY_ARC.md`: do that.
- Everything else that players see, hear or feel and where people could disagree: a card. How hard a fight is belongs here too.
- You would leave it as it is? Still a card, with that as the recommendation. An answer in chat gets lost.

## Write one

Add an entry to `DECISIONS` in `src/studio/decisions.ts`. The types there say what belongs in it.

- `now`: how it is today, with a number or a scene, so that nobody has to look it up.
- Two or three options, and exactly one is `recommended`. "Leave it" is a fair option.
- `why`: the reason for the recommendation in one sentence.
- `tryIt`: an address that opens the game at the right place. Test it with `npm run shot -- "<address>"`.
- Short words, no jargon. The site is public, so nothing private.

Look at it with `npm run dev` under `/studio/?tab=decisions`.

## Build an answer

1. Build what was chosen, with its tests.
2. Delete the card.
3. If the answer says something about the owner's taste in general, add it to `docs/TASTE.md`.
4. Report which cards are built and which are still open.
