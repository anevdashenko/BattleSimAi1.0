import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CommandContext, startRootCommand } from '@Infrastructure/command';
import { SceneServiceKey, TournamentSessionKey } from '@App/commands/contextKeys';
import { PlayReplayCommand } from '@App/commands/game/PlayReplayCommand';
import type { ReplayRound } from '@App/services/ReplayCursor';
import type { SceneService } from '@App/services/sceneService';
import type { TournamentSessionService } from '@App/services/TournamentSessionService';

// The replay view and its buttons are replaced by plain event targets.
const ui = vi.hoisted(() => ({
  skip: new EventTarget(),
  close: new EventTarget(),
  speeds: [1, 2, 4].map(rate => ({ rate, button: new EventTarget() })),
  clock: { setText: vi.fn() },
  status: { setText: vi.fn() },
  log: vi.fn(),
  change: vi.fn(),
  logSize: 6,
  review: vi.fn(),
  finish: vi.fn((_seek: (progress: number) => void) => vi.fn()),
  destroy: vi.fn(),
}));

vi.mock('@App/view/ui/replay', () => ({ buildReplay: () => ui }));

vi.mock('@App/view/ui/textButton', () => ({
  onButtonClick(button: EventTarget, listener: () => void) {
    button.addEventListener('click', listener);
    return () => button.removeEventListener('click', listener);
  },
  setButtonSelected: vi.fn(),
}));

const baseStats = {
  DamageMin: 5, DamageMax: 5, CritChance: 1, CritMultiplier: 3,
  BonusDamage: 0, DamageMultiplier: 1, LifestealPercent: 0,
  MaxHealth: 10, BonusHealth: 0, HealthPercent: 0,
  BleedChance: 1, BleedPercent: 0.3, BleedDurationTicks: 30, BleedIntervalTicks: 5,
  ShieldMax: 0, ShieldRegenPerTick: 0, ShieldRechargeTicks: 0, CooldownMultiplier: 1,
};
const unit = { hp: 10, maxHp: 10, baseStats, skillIds: ['strike'], effects: [] };
const round: ReplayRound = {
  initialUnits: [
    { ...unit, id: 'left', participantId: 'ai-1' },
    { ...unit, id: 'right', participantId: 'player' },
  ],
  seed: 1, ticks: 2, outcome: { kind: 'doubleLoss', reason: 'doubleKO' },
  reason: 'doubleKO', finalHp: { left: 0, right: 0 },
  rows: [
    { tick: 1, timeMs: 100, sequence: 0, kind: 'cast', sourceId: 'left', skillId: 'left:skill:strike', messageKey: 'cast' },
    { sequence: 1, tick: 2, timeMs: 200, kind: 'end', messageKey: 'doubleKO' },
  ],
};

function setup() {
  const context = new CommandContext();
  context.put(SceneServiceKey, { currentScene: {} } as unknown as SceneService);
  context.put(TournamentSessionKey, { completed: { playerId: 'player' } } as unknown as TournamentSessionService);
  const result = startRootCommand(new PlayReplayCommand(round, 1), context);
  let settled = false;
  void result.then(() => { settled = true; });
  return { result, isSettled: () => settled };
}

beforeEach(() => {
  // Node has no browser frame loop; the playback clock advances on timers instead.
  vi.stubGlobal('requestAnimationFrame', (callback: (time: number) => void) =>
    setTimeout(() => callback(performance.now()), 0) as unknown as number);
  vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('replay lifetime', () => {
  it('stays open after Skip until the player presses Close', async () => {
    const { result, isSettled } = setup();
    await new Promise(resolve => setTimeout(resolve, 5));
    ui.skip.dispatchEvent(new Event('click'));
    await vi.waitFor(() => expect(ui.finish).toHaveBeenCalledTimes(1));
    const seek = ui.finish.mock.calls[0][0];
    seek(0);
    expect(ui.status.setText).toHaveBeenLastCalledWith('');
    expect(ui.review).toHaveBeenLastCalledWith(expect.anything(), { left: 10, right: 10 }, []);
    seek(0.5);
    expect(ui.clock.setText).toHaveBeenLastCalledWith('0.1s  /  0.2s');
    expect(ui.review).toHaveBeenLastCalledWith(expect.anything(), { left: 10, right: 10 }, [expect.objectContaining({ text: 'ai-1 casts strike' })]);
    seek(1);
    expect(ui.status.setText).toHaveBeenLastCalledWith('Double KO  /  Both lost');
    expect(ui.destroy).not.toHaveBeenCalled();
    expect(isSettled()).toBe(false);

    ui.close.dispatchEvent(new Event('click'));
    expect((await result).ok).toBe(true);
    expect(ui.destroy).toHaveBeenCalledTimes(1);
  });

  it('waits for the terminal row and then waits for Close instead of closing itself', async () => {
    const { result, isSettled } = setup();
    await vi.waitFor(() => expect(ui.finish).toHaveBeenCalledTimes(1), { timeout: 4000 });
    expect(ui.status.setText).toHaveBeenCalledWith('Double KO  /  Both lost');
    expect(isSettled()).toBe(false);

    ui.close.dispatchEvent(new Event('click'));
    expect((await result).ok).toBe(true);
    expect(ui.destroy).toHaveBeenCalledTimes(1);
  });
});
