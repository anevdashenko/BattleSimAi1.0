# BattleSimBuilder

Базовый проект **Phaser 3 + Vite + TypeScript + miniplex**: portable-слой `Infrastructure`, единственный root-команды (`RootCommand`), две пустые заготовки сцен `Base` ↔ `Game`.

Игровой процесс и мета-слой (уровни, герои, монеты, прогресс, сохранения, диалоги) в проекте отсутствуют — это пустая база под новую игру.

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

## Structure

```
Source/
  App/                 # Этот проект (зависит только от Infrastructure)
    main.ts            # Phaser config: Boot → Base ↔ Game; startRootCommand
    commands/
      contextKeys.ts   # Ключи контекста: SceneServiceKey, NavigationKey, PauseKey
      index.ts         # Barrel
      app/             # RootCommand, AppStateCommand
      scenes/          # BaseCommand, GameCommand — пустые заготовки
    services/          # SceneService, NavigationService, PauseService
    config/gameConfig.ts  # Размеры, цвета, FADE_MS, MODAL
    ecs/               # Пустой miniplex-мир: world, tick, gameWorld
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
