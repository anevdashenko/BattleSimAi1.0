import { afterEach, describe, expect, it, vi } from 'vitest';
import { CommandContext, StateRequests, startRootCommand } from '@Infrastructure/command';
import { GameRequestsKey, TournamentSessionKey } from '@App/commands/contextKeys';
import { RootCommand } from '@App/commands/app/RootCommand';
import type { GameState } from '@App/commands/game/GameStateCommand';
import type Phaser from 'phaser';
import type { TournamentSessionService } from '@App/services/TournamentSessionService';

// Exercise the real root and summary subtree without starting Phaser or the scene loop.
vi.mock('@App/services/sceneService', () => ({ SceneService: class { currentScene = {}; } }));
vi.mock('@App/commands/app/AppStateCommand', async () => ({
  AppStateCommand: (await import('@App/commands/game/ShowSummaryCommand')).ShowSummaryCommand,
}));

const ui = vi.hoisted(() => ({
  skip: new EventTarget(), stop: vi.fn(), destroy: vi.fn(), complete: [] as (() => void)[],
}));
vi.mock('@App/view/ui/textButton', () => ({
  onButtonClick(button: EventTarget, listener: () => void) {
    button.addEventListener('click', listener);
    return () => button.removeEventListener('click', listener);
  },
}));
vi.mock('@App/view/ui/clash', () => ({
  buildSummary: () => ({ skip: ui.skip, count: { setText: vi.fn() }, destroy: vi.fn() }),
  buildClash: () => ({
    animate(done: () => void) { ui.complete.push(done); return ui.stop; },
    destroy: ui.destroy,
  }),
}));

function setup() {
  const context = new CommandContext();
  const requests = new StateRequests<GameState>();
  const request = vi.spyOn(requests, 'request');
  const matches = ['ai-1', 'ai-2'].map(id => ({
    phase: 'main', participantIds: [id, 'player'], score: { left: 0, right: 3 },
    outcome: { kind: 'winner', winnerId: 'player' },
  }));
  context.put(GameRequestsKey, requests);
  context.put(TournamentSessionKey, { completed: { playerId: 'player', matches } } as unknown as TournamentSessionService);
  const command = new RootCommand({} as Phaser.Game);
  const result = startRootCommand(command, context);
  return { command, result, request };
}

afterEach(() => {
  ui.complete.length = 0;
  vi.clearAllMocks();
});

describe('summary lifetime', () => {
  it.each([1, 2])('skips during clash %i and ignores late tween callbacks', async clash => {
    const { result, request } = setup();
    if (clash === 2) {
      ui.complete[0]();
      await vi.waitFor(() => expect(ui.complete).toHaveLength(2));
    }
    ui.skip.dispatchEvent(new Event('click'));
    expect((await result).ok).toBe(true);
    ui.complete[clash - 1]();
    expect(ui.stop).toHaveBeenCalledTimes(clash);
    expect(ui.destroy).toHaveBeenCalledTimes(clash);
    expect(request).toHaveBeenCalledExactlyOnceWith('Results');
  });

  it('only requests results after the last natural completion', async () => {
    const { result, request } = setup();
    ui.complete[0]();
    await vi.waitFor(() => expect(ui.complete).toHaveLength(2));
    expect(request).not.toHaveBeenCalled();
    ui.complete[1]();
    expect((await result).ok).toBe(true);
    expect(request).toHaveBeenCalledExactlyOnceWith('Results');
  });

  it('cancels the current clash without requesting results when leaving Game', async () => {
    const { command, result, request } = setup();
    command.abort();
    expect(await result).toEqual({ ok: false, reason: 'aborted' });
    ui.complete[0]();
    expect(ui.stop).toHaveBeenCalledOnce();
    expect(request).not.toHaveBeenCalled();
  });
});
