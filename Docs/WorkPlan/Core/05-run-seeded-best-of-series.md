# 05 — Run seeded best of series

[Previous step](04-resolve-effects-and-record-rounds.md) · [Plan](README.md) · [Next step](06-rank-round-robin-tournaments.md)

Compose CombatService rounds into a pure runSeries function for [core §4](../../core.md). Keep tournament scoring outside the round loop.

1. Use createRng and hashString from @Infrastructure/random/rng. Obtain an unsigned attempt seed at the browser boundary. Derive a numeric round seed by hashing JSON.stringify([attemptSeed, phase, groupId, pass, orderedPairIds, roundIndex]). Fix pair orientation by stable IDs and use unambiguous fields. Keep the seed with the report. Use separate fork labels for unrelated random decisions. Never use Math.random or frame timing.
2. Maintain ComponentSeriesScore and round count on a series entity in a competition world. A system consumes one completed round result per iteration. Increment only the winning side. A double loss consumes one slot and awards neither side a win. Build a fresh combat world for every slot.
3. Stop immediately at floor(X / 2) + 1 victories or after X rounds. At exhaustion the leader wins even below the threshold (2–1 plus two mutual losses). Equal wins mean double loss (2–2 plus one mutual loss). Use a discriminated outcome of winner with participant ID or doubleLoss. Keep both numeric scores even when they do not imply the outcome.
4. Export SeriesReport with stable match ID, phase, participant IDs, effective best_of, score, outcome and ordered RoundReports. Distinguish compact generator output in the return type. The live game always requests full reports for both AI and player matches.

## Acceptance

Inject scripted round outcomes to verify 3–0 consumes three calls, 3–2 consumes five, X = 1 works, five equal timeouts produce 0–0 and two wins plus three mutual losses terminate. Replay a fixed seed after unrelated calls and deep-compare reports.

## Runtime contract

Call `runSeries({ left, right, catalog, attemptSeed, bestOf: level.best_of })` from `@App/services/SeriesService`. Omitting bestOf uses the global default. The default main phase uses groupId null and pass 0. Supply `match: { phase: 'playoff', groupId, pass }` for playoffs, starting at pass 1. Draw one seed per attempt via `createAttemptSeed(previous)` in the browser.

The match ID serializes the seed, phase, group ID, pass and sorted pair. Round seeds include the zero-based round index. Score sides follow participantIds in ascending string order, independent of input order. The full report includes each round with its derived seed. Set `mode: 'summary'` to retain only match metadata, score, roundsPlayed and outcome.
