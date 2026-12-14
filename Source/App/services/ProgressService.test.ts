import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryStorage } from '@Infrastructure/storage/keyValueStorage';
import { PROGRESS_KEY, ProgressService } from '@App/services/ProgressService';

afterEach(() => vi.unstubAllGlobals());

describe('level progress', () => {
  it('only adds first places, retains victories after defeat and reloads them', () => {
    const store = new MemoryStorage();
    const progress = new ProgressService(store);
    progress.recordResult(2, 2);
    expect(store.getItem(PROGRESS_KEY)).toBeNull();
    progress.recordResult(2, 1);
    progress.recordResult(2, 1);
    progress.recordResult(2, 3);
    const reloaded = new ProgressService(store);
    expect(reloaded.isCompleted(2)).toBe(true);
    expect(reloaded.isCompleted(1)).toBe(false);
    expect(JSON.parse(store.getItem(PROGRESS_KEY)!)).toEqual({ version: 1, completed: [2] });
  });

  it('merges previously saved victories and filters invalid IDs', () => {
    const store = new MemoryStorage();
    const progress = new ProgressService(store);
    store.setItem(PROGRESS_KEY, JSON.stringify({ version: 1, completed: [2, 2, 0, -3, 1.5, '7', null] }));
    progress.recordResult(1, 1);
    expect(JSON.parse(store.getItem(PROGRESS_KEY)!)).toEqual({ version: 1, completed: [1, 2] });
  });

  it.each(['{', 'null', '{"version":2,"completed":[7]}', '{"version":1,"completed":3}'])(
    'keeps corrupt or newer save intact: %s', raw => {
      const store = new MemoryStorage();
      store.setItem(PROGRESS_KEY, raw);
      const progress = new ProgressService(store);
      progress.recordResult(1, 1);
      expect(progress.isCompleted(1)).toBe(true);
      expect(progress.storageIssue).toBe('invalid');
      expect(store.getItem(PROGRESS_KEY)).toBe(raw);
    });

  it('never writes after a failed read, even when storage breaks after launch', () => {
    const store = new MemoryStorage();
    const progress = new ProgressService(store);
    vi.spyOn(store, 'getItem').mockImplementation(() => { throw new Error('denied'); });
    const write = vi.spyOn(store, 'setItem');
    progress.recordResult(1, 1);
    progress.recordResult(2, 1);
    expect(write).not.toHaveBeenCalled();
    expect(progress.storageIssue).toBe('read');
    expect(progress.isCompleted(1)).toBe(true);
  });

  it('preserves old and new victories in memory after a quota failure', () => {
    const store = new MemoryStorage();
    const progress = new ProgressService(store);
    progress.recordResult(1, 1);
    vi.spyOn(store, 'setItem').mockImplementation(() => { throw new Error('full'); });
    progress.recordResult(2, 1);
    expect(progress.storageIssue).toBe('write');
    expect(progress.isCompleted(1) && progress.isCompleted(2)).toBe(true);
    expect(new ProgressService(store).isCompleted(2)).toBe(false);
  });

  it('falls back when the browser denies storage access', () => {
    vi.stubGlobal('window', { get localStorage() { throw new Error('denied'); } });
    const service = ProgressService.browser();
    service.recordResult(3, 1);
    expect(service.storageIssue).toBe('read');
    expect(service.isCompleted(3)).toBe(true);
  });
});
