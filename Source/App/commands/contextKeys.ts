import type { EditorService } from '@App/services/EditorService';
import type { IslandPoolService } from '@App/services/IslandPoolService';
import type { StateRequests } from '@Infrastructure/command';
import type { GameState } from '@App/commands/game/GameStateCommand';
import type { LoadoutSessionService } from '@App/services/LoadoutSessionService';
import type { ProgressService } from '@App/services/ProgressService';
import type { LevelSelectionService } from '@App/services/LevelSelectionService';
import type { ContentService } from '@App/services/ContentService';
import type { TournamentSessionService } from '@App/services/TournamentSessionService';
import type { NavigationService } from '@App/services/navigation';
import type { PauseService } from '@App/services/pauseService';
import type { SceneService } from '@App/services/sceneService';
import { createContextKey } from '@Infrastructure/command';

// Services (put by RootCommand, live for the whole tree)
export const SceneServiceKey = createContextKey<SceneService>('SceneService');
export const NavigationKey = createContextKey<NavigationService>('Navigation');
export const PauseKey = createContextKey<PauseService>('Pause');

export const ContentKey = createContextKey<ContentService>('Content');
export const LevelSelectionKey = createContextKey<LevelSelectionService>('LevelSelection');
export const ProgressKey = createContextKey<ProgressService>('Progress');

// Owned by GameCommand for one visit to Game.
export const TournamentSessionKey = createContextKey<TournamentSessionService>('TournamentSession');
export const LoadoutSessionKey = createContextKey<LoadoutSessionService>('LoadoutSession');
export const GameRequestsKey = createContextKey<StateRequests<GameState>>('GameRequests');

export type EditorState = 'Editing' | 'Tree' | 'Generating' | 'Preview';
export const EditorKey = createContextKey<EditorService>('Editor');
export const EditorRequestsKey = createContextKey<StateRequests<EditorState>>('EditorRequests');
export const IslandPoolKey = createContextKey<IslandPoolService>('IslandPool');
