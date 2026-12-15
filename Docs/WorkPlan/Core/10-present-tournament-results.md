# 10 — Present tournament results

[Previous step](09-edit-and-lock-loadouts.md) · [Plan](README.md) · [Next step](11-browse-history-and-replay-rounds.md)

Connect [core §§3.3–3.5](../../core.md) to the nested game states.

1. RunTournamentCommand builds an animated overlay and yields nextFrame before posting the locked build. Draw a new seed with crypto.getRandomValues at each Start, redraw if equal to the prior attempt. Use this.wait on the worker adapter with this.signal. Bind progress and overlay destruction to command lifetime. On expected worker failure offer retry or unlock and return to Setup. Never publish partial standings.
2. On success save the immutable report. Record completion immediately for player rank 1 in normal mode, even if the user skips all presentation. Keep results accessible on storage failure. Request Summary.
3. ShowSummaryCommand selects only player main matches in schedule order. Run PlayClashCommand sequentially using runChild with a shared external AbortController bound to Skip. Each child awaits a view tween completion via waitFor, stops tweens and destroys temporary objects on disposal. Break the entire loop on Skip, including between clashes. Parent cancellation must never request Results.
4. Compose original unit sprites on opposite sides, slide toward center, flash at contact, then reveal Victory, Defeat or Double loss and player-first series score. Provide simple generated Phaser textures if final art is unavailable. Reuse these visuals in replay.
5. ShowResultsCommand renders rank, ID and unchanged main points in report order. Show playoff or draw-of-lots reason for equal points. Watch Battles opens BrowseHistoryCommand (step 11). Retry clears the report, unlocks the draft and requests Setup. Main Menu requests Base.

## Acceptance

Skip before the first impact and during the final clash. Confirm a single leaderboard, no remaining tween callbacks and identical completion state. Retry preserves picks and uses a different seed. Check a player who wins first place by lot.

## Presentation timing

Each clash takes approximately 800 ms including the impact and score reveal. Skip ends all remaining clashes. The player is always on the left. The leaderboard uses main points with the last relevant playoff pass or draw of lots alongside tied entries. Retry clears the report but keeps the prior seed for collision avoidance.
