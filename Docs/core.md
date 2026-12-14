Here is the updated v1.4 Game Prototype Specification, adding the JavaScript / Web Architecture and the Hybrid Browser + Local Dev-Server Middleware setup for the Level Generator tool.

Game Prototype Specification: ECS Auto-Battler Puzzle (v1.4)


1. Overview

A prototype of a tactical auto-battler game built on a JavaScript/TypeScript Entity Component System (ECS) architecture for the web. The core gameplay loop revolves around purchasing unique skills within a strict coin budget to beat pre-configured AI opponents in a round-robin tournament. Because combat includes RNG (random elements), matches use a Best-of-X (default: Best-of-5) format to reduce variance, and players can inspect detailed battle replays via a dedicated match history browser.

2. File Structure & Data Architecture

All configuration files are stored in JSON format.
• assets/configs/ — General game configurations, including the global Skills Database and global battle limits.
• assets/levels/ — Individual level configurations (one JSON file per level).

2.1. Global Config (assets/configs/game_config.json)

• Default Match Format: best_of count (default: 5, meaning first to 3 round wins).
• Max Battle Duration / Ticks: Maximum simulation time per single round to prevent infinite loops.

2.2. Skills Database (assets/configs/skills.json)

A dictionary mapping a unique skill_id (string) to a Blueprint object.
• Blueprint: Defines an ECS entity as an array of components.
• Component: Consists of a component_id and a dictionary of key-value parameters (e.g., attack damage, crit chance, cooldowns, modifiers).

2.3. Level Configuration (assets/levels/level_X.json)

Each level file defines:
• Participant Count (N): Total number of units in the tournament (e.g., 10).
• Coin Budget: Maximum currency available to each unit for purchasing skills (e.g., 1000 coins).
• Best-of Override (Optional): Level-specific best_of round count (defaults to global config 5).
• Available Skill Pool: A list of unique skill_ids and their specific coin costs for that level.
• Opponent Loadouts: Pre-generated skill templates for the N - 1 AI participants.

3. Core User Flow & UI

1. Main Menu (Level Select):
	• Displays a scrollable grid of square level icons.
	• Each level icon displays its completion state: Completed or Not Completed.
	• Clicking a level triggers a loading transition into the Game Scene.
2. Loadout Setup Dialog (Game Scene):
	• Top-Right: Close button (X) to return to the Main Menu.
	• Left Column (Available Pool): List of unique skills available for the current level and their coin costs. When a skill is picked, it is removed from the left column (like moving an item from a shop/stash into an inventory).
	• Right Column (Equipped Loadout): The player's currently equipped skills (preserving selection order as metadata) and remaining/spent coin budget.
	• Interaction: Clicking skills moves them back and forth between the left and right columns, respecting the coin limit. No duplicate skills allowed.
	• Bottom: Start button to lock in the build and begin the tournament.
3. Simulation Loading Overlay:
	• Displays an animated loading placeholder while the ECS engine rapidly simulates all tournament matches (including all Best-of-X rounds and silent tie-breaker matches) in the background.
4. Quick Match Summary Sequence (Player Main Matches):
	• Plays a fast, high-level animated summary for each of the player's main round-robin pairings sequentially (e.g., 9 quick clashes if N = 10). Silent tie-breaker matches are not shown here.
	• Visuals & Animation: Two unit sprites slide/clash together from left and right, followed by an immediate impact effect and the Best-of-5 series score (e.g., "Victory 3–2" or "Defeat 0–3").
	• Controls: A Skip button allows skipping the entire quick-summary sequence straight to the final leaderboard.
5. Tournament Results Screen:
	• Displays the final leaderboard sorted by tournament points (with tie-breakers already resolved).
	• Win Condition: The level is marked as Completed only if the player finishes in 1st place.
	• Actions:
		• Watch Battles: Opens the Match History Browser Dialog.
		• Retry Level: Returns the player to the Loadout Setup Dialog with their previously selected build pre-loaded, allowing them to tweak skills or immediately press Start again with fresh RNG.
		• Main Menu: Returns to the level grid.
6. Match History Browser & Detailed Replay Player:
	• Match List Window: Displays a scrollable list of all simulated tournament matches, showing the two combatants (Unit A vs Unit B) and the series outcome/score. The player can freely select any match/round they want to inspect.
	• Detailed Replay Player: Clicking an entry launches the visual combat playback for that battle—featuring large unit sprites, animated health bars, floating damage numbers, pop-up/fade-out event text logs, and a Skip button to return to the match list.

4. Gameplay & ECS Simulation Engine


4.1. Units & Tournament Rules

• Base Unit: All N units start with identical base stats before skills are applied.
• Unique Skill Inventory: Each skill in a level's pool can only be equipped once per unit loadout. Selection order in the loadout array is stored for potential future mechanics, though not currently used as a primary priority driver.
• Tournament Format: Round-robin (every unit faces every other unit).
• Match Format (Best-of-X): Each pairing between two units consists of up to X individual rounds (default: Best-of-5, first to 3 round wins).
• Scoring: +1 tournament point per Best-of-X series won.
• Tie-Breaking Rules: Draws are not permitted on the final leaderboard. If two or more units finish with identical tournament points, the simulation engine automatically runs silent tie-breaker matches (using the same Best-of-X rules) exclusively among the tied units in the background solely to determine their final leaderboard order.

4.2. Headless Combat Service & Seeded RNG

• Shared Core Isolation (src/core/): All ECS logic, combat systems, and the CombatService reside in pure JS/TS modules strictly decoupled from browser/DOM/rendering APIs so the exact same engine runs in gameplay, Web Workers, and tools.
• Seeded RNG & Replayability: Combat uses a deterministic seeded PRNG (e.g., mulberry32) instead of Math.random(). Re-running a level generates fresh random seeds for varied outcomes on retry, while storing the exact event log for deterministic playback.
• Input: Two prepared unit entities along with their associated skill entities (preserving loadout order metadata).
• Execution: Entities are injected into an ECS world with pre-configured combat systems. The simulation runs in a tight while loop passing a fixed deltaTime with no rendering or animations until a combat system flags a round winner or hits the time limit.
• Timeout & Stalemate Penalties:
	• Each round enforces a maximum tick/time limit defined in game_config.json.
	• Unequal HP on Timeout: If the timer expires without a knockout and HP values differ, the unit with the higher remaining HP wins the round.
	• Exact-HP Tie on Timeout (Mutual Loss Penalty): If the timer expires and both units have the exact same remaining HP (e.g., zero-damage/stalemate builds), both units are credited with a loss (0 points awarded to either side), naturally pushing passive/non-lethal builds to the bottom of the leaderboard.
• Output (Series & Round Reports):
	• Series winner ID (or double-loss flag) and final round score (e.g., 3–1, 0–0).
	• Structured tabular Battle Logs for every individual round, containing time-sorted combat events (timestamps, unit IDs, damage dealt, event messages) used by the Detailed Replay Player.

5. Level & AI Loadout Generator Tool (Web + Local Dev-Server Hybrid)

An integrated browser-based editor route (e.g., /editor or ?dev=1) built directly on top of the game's shared src/core/ ECS engine, paired with a lightweight local dev-server endpoint for direct file saving.
• Architecture & Execution:
	• Browser UI: Provides a visual interface for configuring level inputs, monitoring evolution progress/winrates, and immediately playtesting generated levels in the same app.
	• Parallel Web Workers: Runs the Multi-Island Genetic Algorithm inside a pool of Web Workers (1 worker per island) using the exact same CombatService as the live game, keeping the UI responsive.
	• Local Dev-Server Middleware: A lightweight local API route (e.g., POST /api/save-level in Vite/Express dev middleware) receives the generated JSON from the browser and writes it directly into assets/levels/level_X.json on disk.
• Designer Inputs:
	• Target level ID / filename.
	• Number of units (N).
	• Available unique skill pool and their coin prices.
	• Total coin budget per unit.
	• GA parameters (number of islands M, generations count, optional migration rate).
• Generation Process (Multi-Island Model):
	1. Island Initialization: Spawns M isolated populations across Web Workers initialized with different PRNG seeds and valid random loadouts (unique skills only, within coin budget).
	2. Independent Evolution: Each island runs headless ECS round-robin tournaments (using the Best-of-X rule and double-loss stalemate penalties) across generations, evolving its own localized "meta" and distinct build archetypes.
	3. Selection & Archetype Sampling:
		• The overall top-performing loadout across all islands is selected as the primary "boss" opponent.
		• The remaining N - 2 AI slots are populated by sampling the top distinct performers from each island's final generations, ensuring the player faces varied tactical archetypes rather than clones of a single build.
	4. Save & Playtest: Clicking Save to Project sends the JSON payload to the local dev-server middleware to update assets/levels/level_X.json, with a one-click option to launch and test the level immediately.
Спецификация (v1.4) полностью обновлена под JS-стек с гибридным генератором. Если хотите перейти к коду, могу подготовить:
Примеры JSON-схем для game_config.json, skills.json и level_X.jsonШаблон архитектуры папок и код связки Web Worker + Vite Middleware (POST /api/save-level)Реализацию Headless ECS-сервиса и генератора случайных чисел (mulberry32)
Напишите, с какого блока начнем!
