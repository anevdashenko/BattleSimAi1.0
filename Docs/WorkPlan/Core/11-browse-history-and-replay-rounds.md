# 11 — Browse history and replay rounds

[Previous step](10-present-tournament-results.md) · [Plan](README.md) · [Next step](12-evolve-valid-island-populations.md)

Deliver [core §3.6](../../core.md) from recorded events alone.

1. BrowseHistoryCommand acquires a PauseService holder for its lifetime and disables underlying results input. Build a createScrollArea list of all matches including AI-only pairings and silent playoffs. Show phase, sides, score and outcome. Key rows by match ID because pairs repeat. Expand a row into numbered rounds with outcome, end reason and duration.
2. Keep selected match and scroll position while PlayReplayCommand runs. Disable list input and wheel handling during playback. Restore on normal return. Close the list to resume results. Dispose the pause holder, masks and listeners on every exit.
3. Build a pure replay cursor initialized from the two starting snapshots. For each visual frame advance elapsed playback time by frame delta. Consume every row with timeMs ≤ elapsed in sequence order exactly once. Update displayed HP from hpAfter. Use a separate playback clock so the underlying modal pause does not freeze replay.
4. Render large sprites, tween bar widths toward clamped HP ratios, show floating actual deltas, critical indicators and fading event messages. Cancel obsolete bar tweens before starting new ones. Resolve text from messageKey and stored values. Handle frames crossing multiple hits and terminal rows with no damage.
5. Skip jumps to the terminal row and natural completion ends playback. Either way the command stops auto-closing: it reveals the Close button, keeps the full log scrollable and returns to the same list only after Close. Stop all tweens, destroy transient labels and remove frame subscriptions in disposers. Reopening always resets the cursor without consuming RNG or calling CombatService.

Each replay starts at 2× and offers 1×, 2×, 4× and Skip. Place the player on the left and retain report order for AI pairs. Keep event targets bound to snapshot IDs. Show the terminal outcome for 1.1 seconds, then hold the finished log until the player closes it. Display HP, damage, healing and durations with a single decimal place.

## Acceptance

Feed one fixture through small frames and one oversized frame. Assert identical terminal HP, event count and outcome. Replay an AI playoff, a zero-event-before-timeout round and a double KO. Repeated Skip must preserve list position and leave one active history command. The replay must stay open after Skip and after natural completion until Close is pressed.
