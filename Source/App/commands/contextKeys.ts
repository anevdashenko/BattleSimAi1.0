import type { NavigationService } from '@App/services/navigation';
import type { PauseService } from '@App/services/pauseService';
import type { SceneService } from '@App/services/sceneService';
import { createContextKey } from '@Infrastructure/command';

// Services (put by RootCommand, live for the whole tree)
export const SceneServiceKey = createContextKey<SceneService>('SceneService');
export const NavigationKey = createContextKey<NavigationService>('Navigation');
export const PauseKey = createContextKey<PauseService>('Pause');
