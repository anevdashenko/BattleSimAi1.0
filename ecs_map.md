# ECS Map

Инвентарь ECS-компонентов и систем. Обновлять **в том же изменении**, что и ECS-код.

Выбор уровня и сохранённые отметки прохождения относятся к сервисам приложения. Они не влияют на симуляцию турнира.

## Loadout

В отдельном мире на время Game черновик использует `ComponentLoadout` из tournament. Остальные поля описаны в `features/loadout/components.ts`.

| Component | Purpose |
|---|---|
| `TagLoadoutLocked` | Запрещает правки после успешного Start |
| `RequestEquip`, `RequestUnequip` | Изучить соседа за очко или вернуть очко, сохранив связь с strike |
| `RequestLock` | Проверить непустую сборку через validateLoadout и зафиксировать |
| `RequestResetLoadout` | Снять блокировку с сохранением порядка |

`features/loadout/loadoutSystem.ts` обрабатывает один запрос за обновление. `projectLoadout` вычисляет состояния узлов, причины блокировки и остаток очков из графа и ComponentLoadout. Начальная сборка содержит бесплатный неснимаемый strike. `LoadoutSessionService` вызывает `finishTick` и после отказа. При выходе черновик получает `TagDestroyed` перед последним `finishTick`.

Команды показа используют готовый отчёт. Skip и повторный показ не меняют места и очки в ECS.

## Tournament

В `features/tournament/components.ts` описаны данные отдельного мира на одну попытку турнира.

| Component | Purpose |
|---|---|
| `ComponentParticipantId`, `ComponentLoadout` | Стабильный ID и упорядоченная копия сборки |
| `ComponentPoints` | Очки основного этапа |
| `ComponentPlayoffPoints` | Локальные очки текущего тай-брейка |
| `ComponentRank` | Итоговое место с единицы |
| `ComponentSeriesCount` | Число учтённых серий |
| `TagMainComplete` | Закрывает начисление основных очков |
| `EventSeriesCompleted` | Номер серии, этап, пара и исход |

- `scoreSeriesSystem` проверяет номер и этап, однократно начисляет победителю одно очко и снимает событие. Обоюдное поражение не даёт очков. Драйвер завершает обновление через `finishTick`.
- `ranking.ts` формирует пары и группы равных результатов. `resetPlayoffSystem` обнуляет локальный счёт только участников текущей группы. После трёх проходов `drawLots` упорядочивает оставшихся по seed, а `assignRanksSystem` записывает места.

Игровой воркер создаёт все миры внутри симуляции. После обработки каждой серии драйвер сообщает прогресс. За границы воркера передаются только данные.

## Series

Компоненты в `Source/App/ecs/features/series/components.ts` живут на одной сущности серии в отдельном мире.

| Component | Purpose |
|---|---|
| `ComponentPairIds` | ID участников в стабильном порядке слева направо |
| `ComponentBestOf` | Лимит раундов с учётом настроек уровня |
| `ComponentSeriesScore` | Число побед каждой стороны |
| `ComponentRoundsPlayed` | Число завершённых раундов с учётом обоюдных поражений |
| `EventRoundCompleted` | Индекс раунда с нуля и его исход |
| `ComponentSeriesOutcome` | ID победителя либо обоюдное поражение |

`features/series/scoreRoundSystem.ts` проверяет индекс, однократно потребляет событие и обновляет счёт. При большинстве побед серия завершается сразу. На лимите побеждает лидер, при равенстве проигрывают оба. `runSeries` вызывает `finishTick` после каждого обновления серии. Турнирные очки начисляются отдельно.

## Combat round

Описания данных находятся в `Source/App/ecs/features/<feature>/components.ts`. Все ссылки внутри раунда используют `ComponentEntityId.id`.

| Feature | Components | Purpose |
|---|---|---|
| vitals | `ComponentHealth`, `ComponentMaxHealth` | Текущие и максимальные HP юнита |
| stats | `ComponentBaseStats`, `ComponentCurrentStats` | Независимые словари юнита до и после пересчёта |
| stats | `ComponentRemainingTicks` | Число оставшихся применений временного модификатора. Отсутствует у постоянных |
| skills | `ComponentHealthBelow`, `ComponentElapsedTime`, `ComponentDamageTakenThreshold` | Одно условие формы — доля HP, тик раунда или суммарная потеря HP |
| skills | `ComponentDamageTaken` | Потери HP юнита от ударов и кровотечения после щита, без вычета лечения |
| skills | `ComponentOnTrigger`, `TagTriggered`, `EventFormTriggered` | Список ID модификаторов, отметка до конца раунда и сигнал на один тик |
| skills | `EventActivated` | Однотиковый сигнал готовности навыка |
| bleed | `TagBleedAttack`, `TagDamageOverTime`, `ComponentDamageOverTime` | Владение скиллом кровотечения, признак DoT-удара и живой экземпляр периодического урона |
| shield | `ComponentShield`, `ComponentShieldRecharge` | Текущий заряд щита на юните и окно перезарядки после пробития |
| effects | `ComponentConfirmedDamage` | Бросок, признак крита и расчётный урон до ограничения по HP |
| effects | `TagLifesteal` | Лечение, созданное вампиризмом |
| stats | `TagModifierApplied` | Применение модификатора уже зарегистрировано |
| round | `ComponentNextEventSequence` | Общий порядковый номер события для всех фаз раунда |
| round | `ComponentRoundOutcome` | Победитель или обоюдное поражение и причина |
| round | `EventDamageApplied`, `EventCombat` | События отдельных ударов (`damage`), периодического урона (`dot`), поглощения щитом (`shield`), активаций, лечения, модификаторов и завершения. Типы в `round/events.ts` |
| effects | `ComponentSequence` | Числовой порядок эффекта внутри раунда |
| stats | `ComponentStatModifier` | Отдельная сущность с операцией и величинами изменений |
| skills | `ComponentParentId`, `ComponentSkillId`, `ComponentSelectionIndex` | Владелец, ключ каталога и позиция в сборке с нуля |
| skills | `ComponentCooldown` | elapsedTicks и ticks у активных навыков |
| effects | `ComponentEffects` | Упорядоченные ID эффектов навыка или юнита |
| effects | `ComponentSourceId`, `ComponentTargetId`, `ComponentOriginSkillId` | Источник и цель эффекта, ссылка на экземпляр навыка для эффекта или модификатора |
| effects | `ComponentDamageEffect`, `ComponentHealEffect` | Данные урона и лечения из шаблона |
| round | `ComponentParticipantId` | ID участника турнира на юните |
| round | `ComponentTick`, `ComponentTickLimit`, `ComponentSeed`, `ComponentNextSequence` | Тик, лимит, seed и локальный счётчик эффектов на сущности clock |

В `features/round/` функция `prepareUnit` проверяет и замораживает оплаченную сборку. `initializeRound` создаёт новый мир, часы, двух юнитов, снимки для повтора и навыки. `createCombatBlueprints` создаёт экземпляры навыков, отдельные пассивные модификаторы и эффекты. Пассивные бонусы начнут действовать при пересчёте статов на первом тике.

### Системы раунда

- `stats/recalculateStatsSystem` группирует модификаторы по цели и сортирует по ID. Общая с валидатором функция `calculateStats` применяет прибавки перед множителями и округляет границы урона внутрь; результат в тике проходит через `clampStats` (шансы 0..1, полы неотрицательных статов, `BleedIntervalTicks` ≥ 1, `CritMultiplier` ≥ 1, `MaxHealth` ≥ 1, `CooldownMultiplier` ≥ 0.1, `DamageMin ≤ DamageMax`) — валидатор сборки клампов не применяет, чтобы невозможные сборки оставались отклонёнными. Последнее применение помечает временный модификатор `TagDestroyed`.
- `vitals/maxHealthSystem` каждый тик пересчитывает потолок HP по формуле `(MaxHealth + BonusHealth) × (1 + HealthPercent)` (минимум 1) и пишет в `ComponentMaxHealth`. Рост добавляет дельту к `ComponentHealth` (юнит добирает новый запас), падение клампит текущее HP вниз. Стат `MaxHealth` в `base_stats` опционален: `gameSchema` подставляет `unit.max_hp`, пока тот не задан явно.
- `skills/cooldownSystem` обновляет таймеры, обнуляет готовые и выставляет `EventActivated`. Лимит кулдауна считается каждый тик как `max(1, ceil(ticks × CooldownMultiplier))` из текущих статов владельца (`ComponentParentId`); базовые `ComponentCooldown.ticks` не меняются.
- `shield/shieldSystem` создаёт `ComponentShield` из стата `ShieldMax`, регенерирует до лимита, пока не висит `ComponentShieldRecharge`, и двигает таймер перезарядки до снятия компонента.
- `bleed/bleedSystem` продвигает живые `ComponentDamageOverTime` и каждые `BleedIntervalTicks` спавнит DoT-удар с предзаписанным `ComponentConfirmedDamage` (без броска RNG) и `TagDamageOverTime`; по истечении `BleedDurationTicks` экземпляр получает `TagDestroyed`.
- `effects/instantiateEffectsSystem` сортирует активации по ID участника и навыка, создаёт эффекты навыка и затем юнита с сохранением повторов, снимает сигнал. Цель определяется правилом self или enemy.

- `skills/formSystems.ts` — `checkFormsSystem` проверяет живых после урона до лечения. `activateFormsSystem` создаёт модификаторы владельца по ID из effects.json в порядке владельца и выбора. Пересчёт со следующего тика. Строка `form` сообщает о срабатывании, `capacity` из maxHealthSystem хранит оба значения HP.
- `effects/resolveEffects.ts` содержит `calculateDamageSystem` (бросок и крит; DoT с предзаписанным уроном пропускается), `applyDamageSystem` (поглощение щитом со строкой `shield`, списание HP, ветка `dot` без вампиризма, триггер кровотечения по `TagBleedAttack` через `rng.chance(BleedChance)` — только от обычного урона, и создание лечения от расчётного урона) и `healingSystem` (лечение выживших до максимума HP).
- `round/roundOutcomeSystem` проверяет KO перед лимитом тиков. При равенстве HP на лимите или двойном KO оба проигрывают.
- `round/events.ts` содержит `collectEventsSystem`. События копируются по порядку до удаления сущностей, включая помеченные `TagDestroyed`. В режиме summary копирование пропускается.

## Feature: lifecycle (Infrastructure)

| Component | File | Meaning |
|---|---|---|
| `TagDestroyed` | `Source/Infrastructure/ecs/lifecycle/components.ts` | Маркер удаления (`true`); единственный способ despawn. |

| System | File | Meaning |
|---|---|---|
| `destroySystem` | `Source/Infrastructure/ecs/lifecycle/destroySystem.ts` (re-export: `Source/App/ecs/features/lifecycle/destroySystem.ts`) | Удаляет сущности с `TagDestroyed`; запускается **последним** в tick. |
| `eventCleanupSystem` | `Source/Infrastructure/ecs/eventCleanup/createEventCleanupSystem.ts` | Фабрика: убирает `Event*`/`Request*`-ключи из `GAME_EVENT_KEYS` каждый тик; опционально помечает пустые оболочки `TagDestroyed`. |

## Blueprint input

`Source/App/config/content/catalog.ts` maps JSON component IDs to runtime keys. Skill and effect templates use separate namespaces. Runtime references are assigned during spawn.

## World

- `Source/App/ecs/world.ts` — `Entity` (поля компонентов, включая `TagDestroyed` и `ComponentEntityId`), `GameWorld = World<Entity>`, `createWorld()`.
- `Source/App/ecs/gameWorld.ts` — общий мир на время жизни приложения.
- `Source/App/ecs/tick.ts` — `GAME_EVENT_KEYS` (`EventActivated`, `EventDamageApplied`, `EventCombat`, `EventRoundCompleted`, `EventSeriesCompleted`, `RequestEquip`, `RequestUnequip`, `RequestLock`, `RequestResetLoadout`), `eventCleanup(world)`, `finishTick(world)` (event cleanup → `destroySystem` last).

## Tick pipeline

```
stepCombat → scheduleCombat (clock → stats → cooldown → shield → bleed → effects) → calculate damage → apply damage → checkFormsSystem → activateFormsSystem → heal → outcome → optional event collection → finishTick (event cleanup → destroySystem LAST)
```

Правила: `TagDestroyed` только через `destroySystem`; никаких ad-hoc `world.remove`; `Event*`/`Request*` — однотиковые сигналы внутри ECS, не команды; ECS-системы не стартуют команды.

Project persistence serializes validated level data only. Editor metrics and ECS worlds stay out of JSON.

Playtest uses the normal loadout, tournament and round worlds. The editor draft and preview stay outside simulation. LevelSelectionService suppresses playtest completion writes.

Island evaluation uses the existing tournament and combat worlds in summary mode. Fitness reads ComponentPoints through standings. Playoff points affect ordering only. The shared boss comparison reuses the same summary tournament in worker zero. Migration operates on ordered skill IDs between tournaments.

ReplayCursor reads initialUnits and ordered BattleRow snapshots after the tournament. Playback and timeline seeking use recorded hpAfter values and run no ECS systems.

The v1 prototype fixture exercises the complete tick pipeline, including expiration before cleanup and terminal replay collection.
