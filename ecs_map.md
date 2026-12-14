# ECS Map

Инвентарь ECS-компонентов и систем. Обновлять **в том же изменении**, что и ECS-код.

Сейчас мир пустой (база под новую игру): компоненты и системы добавляются в `Source/App/ecs/features/<feature>/`.

## Feature: lifecycle (Infrastructure)

| Component | File | Meaning |
|---|---|---|
| `TagDestroyed` | `Source/Infrastructure/ecs/lifecycle/components.ts` | Маркер удаления (`true`); единственный способ despawn. |

| System | File | Meaning |
|---|---|---|
| `destroySystem` | `Source/Infrastructure/ecs/lifecycle/destroySystem.ts` (re-export: `Source/App/ecs/features/lifecycle/destroySystem.ts`) | Удаляет сущности с `TagDestroyed`; запускается **последним** в tick. |
| `eventCleanupSystem` | `Source/Infrastructure/ecs/eventCleanup/createEventCleanupSystem.ts` | Фабрика: убирает `Event*`/`Request*`-ключи из `GAME_EVENT_KEYS` каждый тик; опционально помечает пустые оболочки `TagDestroyed`. |

## World

- `Source/App/ecs/world.ts` — `Entity` (минимальная схема: `TagDestroyed`, `ComponentEntityId`), `GameWorld = World<Entity>`, `createWorld()`.
- `Source/App/ecs/gameWorld.ts` — общий мир на время жизни приложения.
- `Source/App/ecs/tick.ts` — `GAME_EVENT_KEYS` (пока пуст), `eventCleanup(world)`, `finishTick(world)` (event cleanup → `destroySystem` last).

## Tick pipeline

```
feature systems → event consumers → eventCleanup(GAME_EVENT_KEYS) → destroySystem (LAST)
```

Правила: `TagDestroyed` только через `destroySystem`; никаких ad-hoc `world.remove`; `Event*`/`Request*` — однотиковые сигналы внутри ECS, не команды; ECS-системы не стартуют команды.
