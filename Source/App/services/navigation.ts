import { StateRequests } from '@Infrastructure/command';

/** Top-level application states driven by AppStateCommand. */
export type SceneId = 'Base' | 'Game';

/** Navigation requests: any command asks to switch the app state through this service. */
export class NavigationService extends StateRequests<SceneId> {}
