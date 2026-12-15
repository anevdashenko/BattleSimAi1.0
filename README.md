# BattleSimBuilder

Тактический автобаттлер на Phaser 3, Vite, TypeScript и miniplex. Выберите уровень, изучите связанные навыки за очки и нажмите Start. Первое место сохраняет прохождение в браузере. В Watch Battles доступны повторы всех раундов.

## Setup

```bash
npm install
```

## Commands

```bash
npm run dev       # Vite dev server → http://localhost:5173
npm run build     # Typecheck + production build → dist/
npm run preview   # Serve the production build
npm test          # Unit tests (vitest)
npm run test:watch
```

Windows: `npm.cmd` при сработавшей execution policy; в PowerShell не использовать `&&`.

## Редактор и уровни

После `npm run dev` откройте [редактор](http://localhost:5173/?dev=1). Задайте Points, выберите навыки ниже в прокручиваемой форме. Для воспроизводимого результата укажите Seed. Generate tree строит схему, View tree открывает текущую. Цифры на узлах показывают минимальное число очков от центра. Generate bots создаёт соперников и открывает предпросмотр. Playtest запускает его без записи прогресса. Save to Project обновляет файлы, Save and Playtest после записи запускает игру. Для замены существующего уровня подтвердите Overwrite. Обновите обычное меню после сохранения. В production редактор и запись отключены.

`Assets/levels/index.json` содержит массив положительных ID. В `Assets/levels/level_1.json` допустим такой формат

```json
{
  "id": 1,
  "participants": 2,
  "points": 1,
  "best_of": 5,
  "root": "strike",
  "nodes": [{"id": "strike", "x": 0, "y": 0}, {"id": "mend", "x": 180, "y": 0}],
  "edges": [["strike", "mend"]],
  "opponents": [["strike", "mend"]]
}
```

ID должен совпадать с именем файла. В participants входит игрок. Каждому сопернику нужна связная сборка с бесплатным strike и максимум points дополнительными навыками. Каждый узел должен быть достижим хотя бы в одной сборке. Нечётный best_of можно опустить, тогда действует значение из Assets/configs/game_config.json.

## Проверка

```bash
npm test -- prototype
npm test
npm run build
```

[Сценарии проверки и замеры](Docs/WorkPlan/Core/16-verify-the-complete-prototype.md). В режиме разработки дерево команд доступно через `__commandTree()` в консоли браузера.

## Structure

```
Source/
  App/                 # Этот проект (зависит только от Infrastructure)
    main.ts            # Phaser config: Boot → Base ↔ Game; startRootCommand
    commands/
      contextKeys.ts   # Ключи контекста: SceneServiceKey, NavigationKey, PauseKey
      index.ts         # Barrel
      app/             # RootCommand, AppStateCommand
      scenes/          # BaseCommand, GameCommand
    services/          # SceneService, NavigationService, PauseService
    config/gameConfig.ts  # Размеры, цвета, FADE_MS, MODAL
    ecs/               # miniplex — сборки, бои, серии и турниры
    view/
      scenes/          # BootScene (шрифт), BaseScene, GameScene (пустые host-сцены)
      ui/              # gameText, textButton, scrollArea, depth
      visual/          # waitForDefaultFont
      sceneTransition.ts
  Infrastructure/      # Переносимый код, без импортов @App
    command/           # Command, CommandContext, StateCommand, StateRequests
    ecs/               # lifecycle, entityId, blueprints, eventCleanup
    fsm/ geometry/ grid/ noise/ phaser/ random/ storage/
```

## Документация

- [`AGENTS.md`](AGENTS.md) — инструкции для агентов
- [`Architecture.md`](Architecture.md) — слои, сцены, сервисы, ECS-конвенции
- [`command_tree_architecture.md`](command_tree_architecture.md) — паттерн дерева команд
- [`code_rules.md`](code_rules.md) — краткие правила кодирования
- [`ecs_map.md`](ecs_map.md) — инвентарь ECS-компонентов/систем
