# 01 — Define configuration contracts

[Plan](README.md) · [Next step](02-build-isolated-combat-worlds.md)

Turn [core §2](../../core.md) and [battle design §2](../../battle_system.md) into one validated input format for the game, workers and editor.

1. Place pure readers under `Source/App/config/content/`. Accept `unknown`, return normalized readonly DTOs or a list of {file, path, message} issues. Keep Phaser settings in the existing gameConfig.ts. Treat `Assets/` as the public root. Fetch via import.meta.env.BASE_URL in a separate browser adapter.
2. Define configs/game_config.json with best_of (default 5), max_ticks, tick_ms and shared unit defaults (max_hp, base_stats, optional effects). Require positive safe integer limits and odd positive best_of. Resolve level.best_of ?? global.best_of once. Store cooldowns as positive milliseconds and convert to ticks with ceil(ms / tick_ms).
3. Use ID dictionaries in configs/skills.json and proposed configs/effects.json. Example skill entry and referenced effect

```json
{
  "strike": {"components": [
    {"component_id":"Cooldown","params":{"ms":1000}},
    {"component_id":"Effects","params":{"ids":["hit"]}}
  ]}
}
```
```json
{"hit":{"target":"enemy","components":[{"component_id":"DamageEffect","params":{}}]}}
```

4. Validate allowed components by blueprint type, required fields, finite numbers, references and duplicate component keys. Map IDs through an explicit registry to runtime component names. Reject runtime-only IDs, events and lifecycle tags. Support self-targeted HealEffect with amount and passive modifier definitions alongside active skills.
5. Define levels/index.json as a proposed ordered list of positive numeric IDs. Derive levels/level_1.json from ID 1. Example level

```json
{"id":1,"participants":2,"budget":100,"pool":[{"skill_id":"strike","cost":100}],"opponents":[["strike"]]}
```

Require N ≥ 2, exactly N−1 opponent arrays, unique pool IDs and nonnegative safe integer costs and budget. Share validateLoadout across imports, UI and generator. Reject unknown, repeated or unaffordable picks per unit. Preserve array order. Require at least one skill per submitted build. Use passive-only builds for stalemate tests. Separate editor draft validation from full validation before opponents exist.

## Acceptance

Load a small fixture in Node. Test missing references, invalid override, duplicate picks, exact budget and a malformed second opponent. Report the failing array index. Confirm the same skill can appear on both sides.

## Confirmed combat stats

Replace BaseDamage with paired integer DamageMin and DamageMax (0 ≤ min ≤ max). Add CritChance in [0,1] and CritMultiplier ≥ 1. Proposed neutral defaults are 0 and 1. Use a nonzero chance and multiplier above 1 in the playable fixture. Validate base values and check effective bounds after modifier application. For fractional modified endpoints use ceil(min) and floor(max), reporting an invalid empty range.

## Implemented format

See [game defaults](../../../Assets/configs/game_config.json), [skills](../../../Assets/configs/skills.json), [effects](../../../Assets/configs/effects.json) and [level 1](../../../Assets/levels/level_1.json). IDs use letters, digits, underscores and hyphens. The sample values are initial test data.

- Active skills pair Cooldown and Effects. Passive StatModifier accepts a nonempty modifiers dictionary over known stats and an optional operation of Additive (default) or Multiplicative. A skill may combine both capabilities.
- DamageEffect targets enemy. HealEffect targets self and requires a positive amount. The normalized catalog uses component descriptors with key and params. Cooldown params store ticks.
- An editor draft omits opponents. A complete level includes exactly N−1 nonempty builds. Draft editing may transiently leave the selection empty. Validate submitted builds before starting, saving or evaluating them.
- Use readCatalog, readIndex, readDraft and readLevel for in-memory inputs. The browser adapters loadCatalog, loadIndex and loadLevel accept an optional AbortSignal. Errors identify the file and path, for example $.opponents[1][0].
