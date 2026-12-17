для управления состоянием используй паттерн стейт машина
разделяй визуальную часть и логическую модель.
для юнитов и модели используй компонентный подход для будущей расширяемости
для игровой логики используй подход ECS например библиотеку miniplex
для логики как сохранение состояния — используй сервисы

вся логика, навигация и обработка UI — через дерево async-команд от единственного root-команды (см. command_tree_architecture.md); команды общаются только через `CommandContext` и сервисы; ECS — симуляция, которую драйвят команды; Phaser только во View

ИГРОВОЙ ДВИЖОК Phaser

Конфигурации из JSON проверяй через `Source/App/config/content/`. Для готовых сборок используй общий `validateLoadout`.

Каждый раунд создавай через `initializeRound` с локальными ID сущностей и отдельным миром. Для проверки сборок и тика используй общую функцию `calculateStats`. В бою `stepCombat` собирает события до очистки и сам вызывает `finishTick`.

Для серии используй `runSeries` с общим seed попытки. Счёт раундов ведёт `scoreRoundSystem`.

В турнире храни основные очки и очки тай-брейка отдельно. При разделении группы сохраняй глубину прохода.

В игровом интерфейсе запускай турнир через `TournamentSessionKey` с сигналом команды. При повторе очищай отчёт через `clear()`.

Выбор уровня и прогресс доступны через сервисы корневой команды. Победа сохраняется через `ProgressService.recordResult`.

Состав сборки хранится в ECS. Бесплатный strike всегда выбран. Остаток очков и доступность узлов вычисляются из графа уровня и выбранных ID. При возврате очка сохраняй связь всех выбранных узлов с центром.

Записывай результат турнира до показа анимаций. Skip отменяет только показ, а Retry сохраняет порядок навыков.

## Тесты и документация

- vitest для чистой логики + ECS-систем + command helpers; `*.test.ts`; tested modules **no Phaser**.
- `StateRequests`, `PauseService`, `TagDestroyed`, `Event*`, `Request*`, `destroySystem`.
- `npm run build`, `npm test`; `__commandTree`.
- `TagDestroyed`; `Event*`; `Request*`; `destroySystem`; **no `world.remove`** (ad-hoc); event cleanup + `destroySystem` last; **no swallow `CommandAbortedError`**.
- **Default font for ALL labels:** `RoundsBlack` (`Assets/fonts/RoundsBlack.ttf`, `BootScene` `load.font('RoundsBlack','fonts/RoundsBlack.ttf','truetype')`, `FONT_FAMILY`, `gameTextStyle`, `GAME_TEXT_THEME`); `scene.add.text` только через `addGameText`; `waitForDefaultFont` перед `startRootCommand` + `SceneService.show`.
- Для генератора используй отдельные потоки RNG для выборки, размножения и турниров. Сравнивай сборки по отсортированной копии ID навыков. Объединяй финалистов в порядке ID островов независимо от очередности ответов воркеров.

- Редактор доступен в DEV при `?dev=1`. При изменении черновика сбрасывай предпросмотр. Playtest не записывает прогресс.

- Сохранение уровней доступно на локальном dev-сервере. Подтверждай замену существующего ID и повторно проверяй уровень на сервере.

- **Update `ecs_map.md` same change** every component/system; `Architecture.md`; `command_tree_architecture.md`; `code_rules.md`; `AGENTS.md`.
- no servers left running; Windows `npm.cmd`; PowerShell no `&&`.
- `noUnusedLocals`, `noUnusedParameters`, strict.

- Для повтора используй ReplayCursor и сохранённые hpAfter. После окончания или Skip синхронизируй статичный лог и HP с ползунком времени. При возврате сохраняй раскрытый matchId и прокрутку.

При изменении формата отчёта сверяй порядок событий и исходы до обновления контрольных значений в prototype.test.ts.

Условия второй формы проверяй в ECS после урона до лечения. Повтор читает активации и изменения максимума HP из журнала.
