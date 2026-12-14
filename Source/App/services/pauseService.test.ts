import { PauseService } from '@App/services/pauseService';
import { describe, expect, it } from 'vitest';

describe('PauseService', () => {
  it('is not paused initially', () => {
    expect(new PauseService().isPaused).toBe(false);
  });

  it('is paused while a holder exists', () => {
    const pause = new PauseService();
    const release = pause.acquire('PauseDialog');
    expect(pause.isPaused).toBe(true);
    expect(pause.reasons).toEqual(['PauseDialog']);
    release();
    expect(pause.isPaused).toBe(false);
  });

  it('stays paused until every holder releases', () => {
    const pause = new PauseService();
    const releaseA = pause.acquire('A');
    const releaseB = pause.acquire('B');
    releaseA();
    expect(pause.isPaused).toBe(true);
    expect(pause.reasons).toEqual(['B']);
    releaseB();
    expect(pause.isPaused).toBe(false);
  });

  it('release is idempotent and does not free another holder', () => {
    const pause = new PauseService();
    const releaseA = pause.acquire('A');
    pause.acquire('A');
    releaseA();
    releaseA();
    expect(pause.reasons).toEqual(['A']);
  });
});
