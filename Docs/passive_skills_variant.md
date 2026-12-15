# Пассивные скиллы-модификаторы статов (вариант)

Пассив — это скилл, состоящий только из компонента `StatModifier` (без `Cooldown` и `Effects`). Он выдаётся юниту навсегда и пересчитывается каждый тик в `recalculateStatsSystem`. Документ — предложение баланса и списка таких скиллов.

## Как это работает сейчас

- Один скилл = одна операция на все свои модификаторы: `Additive` (по умолчанию) или `Multiplicative`. Смешать `+15 HP` и `×1.15 урона` в одном пассиве нельзя — схема (`schema.ts`, `uniqueComponents`) не пропускает второй `StatModifier` в один скилл.
- Ключи модификаторов — только известные статы из `stats` (`schema.ts`). Неизвестный ключ отклоняется на импорте, `calculateStats` бросает `Unknown stat`.
- Порядок применения: сначала сумма всех `Additive`, затем произведение всех `Multiplicative` (см. `Docs/WorkPlan/Core/03-schedule-stats-and-casts.md`).
- `Multiplicative` бесполезен на статах с базой 0: `BonusDamage`, `LifestealPercent`, `ShieldMax`, `ShieldRegenPerTick`, `ShieldRechargeTicks` (0 × 1.5 = 0). Для них только `Additive`.
- `DamageMin` после модификаторов округляется вверх, `DamageMax` вниз — дробные значения бессмысленны.
- `CritChance`, `BleedChance` и остальные статы в тике ограничивает `clampStats` (см. «Доработки»); валидатор сборки работает без клампов и по-прежнему отклоняет сборки, выводящие стат за границы.
- ID скилла = ID узла дерева прокачки (`Docs/WorkPlan/SkillTree.md`), поэтому каждый новый пассив попадает в схемы уровней и в `validateLoadout`.

База для расчётов (`Assets/configs/game_config.json`): HP 100, урон 8–12, крит 15% ×1.5, кровотечение `BleedPercent` 0.3 (30% урона) каждые 5 тиков в течение 30 тиков, щит 0, тик 100 мс, 600 тиков максимум.

## Таблица A — чистые бонусы

Ни одного минуса. Каждый скилл усиливает юнита ровно в одной области.

| ID | Название | operation | modifiers | Итог для базового юнита | Статус |
| --- | --- | --- | --- | --- | --- |
| `iron_will` | Железная воля | Additive | `MaxHealth: +15` | HP 100 → 115 | ✅ |
| `keen_edge` | Острый край | Additive | `DamageMin: +1`, `DamageMax: +2` | урон 8–12 → 9–14 | ✅ |
| `mighty` | Мощь | Additive | `BonusDamage: +2` | каждый удар +2 (10–14) | ✅ |
| `sharp_eye` | Острый взгляд | Additive | `CritChance: +0.05` | шанс крита 15% → 20% | ✅ |
| `executioner` | Палач | Additive | `CritMultiplier: +0.3` | крит ×1.5 → ×1.8 | ✅ |
| `siphon` | Вытягивание | Additive | `LifestealPercent: +0.1` | 10% урона возвращается как лечение | ✅ |
| `fury` | Ярость | Multiplicative | `DamageMultiplier: 1.1` | весь урон ×1.1 (8.8–13.2 до крита) | ✅ |
| `rending` | Раздирание | Additive | `BleedPercent: +0.1` | кровотечение 30% → 40% | ✅ |
| `deep_wound` | Глубокая рана | Additive | `BleedDurationTicks: +10` | кровотечение 30 → 40 тиков | ✅ |
| `bastion` | Бастион | Additive | `ShieldMax: +30`, `ShieldRegenPerTick: +1` | щит до 30, реген 1/тик | ✅ |
| `haste` | Спешка | Multiplicative | `CooldownMultiplier: 0.9` | все умения на 10% быстрее | ✅ |

## Таблица B — бонус и минус

Сильнее базового усиления, но платят чем-то другим. Минус всегда по стату с ненулевой базой, чтобы он реально чувствовался.

| ID | Название | operation | modifiers | Бонус | Минус | Статус |
| --- | --- | --- | --- | --- | --- | --- |
| `berserk` | Берсерк | Multiplicative | `DamageMultiplier: 1.2`, `BleedPercent: 0.5` | +20% урона | кровотечение 30% → 15% | ✅ |
| `assassin` | Ассасин | Multiplicative | `CritChance: 1.6`, `CritMultiplier: 0.75` | крит 15% → 24% | крит ×1.5 → ×1.13 | ✅ |
| `heavy_hands` | Тяжёлые руки | Multiplicative | `DamageMin: 1.4`, `DamageMax: 1.4`, `BleedIntervalTicks: 2` | урон 11–17 | кровотечение каждые 10 тиков вместо 5 | ✅ |
| `bloodletter` | Кровопускатель | Additive | `BleedPercent: +0.2`, `DamageMin: −2`, `DamageMax: −2` | кровотечение 30% → 50% | урон 8–12 → 6–10 | ✅ |
| `bulwark` | Балуард | Additive | `ShieldMax: +50`, `DamageMin: −3`, `DamageMax: −3` | щит до 50 | урон 8–12 → 5–9 | ✅ |
| `vampiric_pact` | Вампирский договор | Additive | `LifestealPercent: +0.2`, `CritMultiplier: −0.3` | лечение 20% урона | крит ×1.5 → ×1.2 | ✅ |
| `venom` | Яд | Additive | `BleedPercent: +0.15`, `BleedDurationTicks: −10` | кровотечение 30% → 45% | длительность 30 → 20 тиков | ✅ |
| `juggernaut` | Громила | Additive | `MaxHealth: +30`, `DamageMin: −3`, `DamageMax: −3` | HP 100 → 130 | урон 8–12 → 5–9 | ✅ |
| `glass_cannon` | Стеклянная пушка | Additive | `BonusDamage: +6`, `MaxHealth: −25` | каждый удар +6 | HP 100 → 75 | ✅ |
| `frenzy` | Неистовство | Multiplicative | `CooldownMultiplier: 0.85`, `DamageMultiplier: 0.9` | умения на 15% быстрее | −10% урона | ✅ |

## Пример JSON

`Assets/configs/skills.json`:

```json
"berserk": {
  "components": [
    {
      "component_id": "StatModifier",
      "params": {
        "operation": "Multiplicative",
        "modifiers": { "DamageMultiplier": 1.2, "BleedPercent": 0.5 }
      }
    }
  ]
}
```

## Доработки движка для ⚠ строк

1. **`MaxHealth` как стата.** Готово: `MaxHealth` (плюс `BonusHealth` и `HealthPercent`) есть в `stats`, дефолтах `calculateStats` и `game_config.json`; `gameSchema` подставляет `unit.max_hp`, если стата не задана. `maxHealthSystem` в тик-пайплайне пишет потолок в `ComponentMaxHealth` по формуле `(MaxHealth + BonusHealth) × (1 + HealthPercent)`. **Принятая политика текущего HP — «дельта вверх»**: при росте максимума текущее HP увеличивается на разницу (юнит добирает новый запас), при падении клампится вниз. Это отличается от предлагавшегося в первоначальной редакции варианта «растёт только максимум» — решение зафиксировано при реализации.
2. **`CooldownMultiplier` как стата (скорость атаки).** Готово: стата в схеме/дефолтах/конфиге; `cooldownSystem` каждый тик берёт множитель из текущих статов владельца и сравнивает `elapsedTicks` с `max(1, ceil(baseTicks × CooldownMultiplier))`. Базовые тики в `ComponentCooldown.ticks` не мутируются.
3. **Клампы в `calculateStats`.** Готово: функция `clampStats` применяется в `recalculateStatsSystem` — `CritChance`/`BleedChance` → 0..1, неотрицательные полы для диапазона урона/щитов/кровотечения, `BleedIntervalTicks` ≥ 1, `CritMultiplier` ≥ 1, `MaxHealth` ≥ 1, `CooldownMultiplier` ≥ 0.1, `DamageMin ≤ DamageMax`. В валидатор сборки (`effectiveStats`) клампы не входят, чтобы невозможные сборки оставались отклонёнными.
4. **Смешанная операция (опционально).** Не требуется: таблицы A и B укладываются в одну операцию на скилл.

Все 21 пассив из таблиц A и B добавлены в `Assets/configs/skills.json` и доступны в пуле редактора. Схемы 12 уровней и наборы оппонентов пока не пересобирались — это отдельная задача (этап 6 `Docs/WorkPlan/SkillTree.md`): новые ID ещё не являются узлами деревьев, а проверка баланса на 600-тиковых боях не выполнялась.

## Замечания по балансу

- Таблица A — «кирпичик» билда: берётся, чтобы усилить уже работающую стратегию. Таблица B — «выбор стиля»: меняет способ бить, а не только силу.
- Сумма любых пассивов складывается, поэтому экстремальные комбинации (например, `fury` + `berserk` = ×1.44 урона) надо проверять на600-тиковых боях — см. таблицу прогонов в `Docs/WorkPlan/SkillTree.md`.
- После добавления пассивов в каталог нужно перегенерировать деревья уровней (`SkillTree.md`, этап 6): ID пассивов становятся ID узлов, а доступность считает `validateLoadout`.
