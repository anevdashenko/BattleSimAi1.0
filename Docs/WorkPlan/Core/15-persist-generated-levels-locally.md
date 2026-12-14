# 15 — Persist generated levels locally

[Previous step](14-build-the-editor-and-playtest-flow.md) · [Plan](README.md) · [Next step](16-verify-the-complete-prototype.md)

Add the local development save path from [core §5](../../core.md). Implement a Vite plugin under tools/ and register it in vite.config.ts with configureServer only. Keep Node filesystem imports outside browser modules. Use relative server-side imports for the shared pure validator if Vite aliases are unavailable during config loading.

1. Accept POST /api/save-level with application/json and a bounded request body. Restrict writes to local development origins and loopback clients. Reject unexpected methods, origins, media types and malformed or oversized bodies before writing. Return structured errors with field paths.
2. Re-read current configs from Assets/configs and validate the complete level on the server. Derive level_X.json exclusively from a positive safe integer ID. Reject unexpected path fields explicitly. Resolve under the fixed Assets/levels directory. Refuse symlink destinations. Require an explicit overwrite action in the editor for an existing ID.
3. Serialize writes in one queue. Re-read the manifest inside the queue. Stage validated JSON in unique temporary files in the same directory. Rename the level first, then replace the sorted deduplicated index for new IDs. Two renames are not a single transaction. If indexing fails, report partial success and support reindexing an identical saved level on retry. Clean temporary files in finally.
4. Return the saved ID and filename. SaveLevelCommand awaits the request using this.wait and signal. Invalidate cached manifest and level after success. Check Vite public asset reload behavior and suppress automatic reloads for editor writes if they discard the draft. Keep failed previews available for retry.

## Acceptance

Use an injected temporary directory for tests. Cover new ID, confirmed replacement, malformed data, concurrent saves and interrupted index update. Reload the menu and open the saved level. Verify preview and production expose no write handler.
