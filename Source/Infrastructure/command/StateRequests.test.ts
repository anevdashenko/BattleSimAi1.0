import { StateRequests } from '@Infrastructure/command/StateCommand';
import { transitionFromTable, type TransitionTable } from '@Infrastructure/fsm/stateMachine';
import { describe, expect, it } from 'vitest';

describe('StateRequests', () => {
  it('take returns the last request once', () => {
    const requests = new StateRequests<'A' | 'B'>();
    expect(requests.take()).toBeNull();
    requests.request('A');
    requests.request('B');
    expect(requests.take()).toBe('B');
    expect(requests.take()).toBeNull();
  });
});

describe('transitionFromTable', () => {
  it('returns the target state or null for an unknown event', () => {
    const table: TransitionTable<'Idle' | 'Run', 'start' | 'stop'> = {
      Idle: { start: 'Run' },
      Run: { stop: 'Idle' },
    };
    expect(transitionFromTable(table, 'Idle', 'start')).toBe('Run');
    expect(transitionFromTable(table, 'Idle', 'stop')).toBeNull();
  });
});
