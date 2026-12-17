import { describe, expect, it, vi } from 'vitest';
import { formatDuration, progressLog } from '@Infrastructure/log';

describe('progress log', () => {
  it('stays silent under tests so npm test output stays readable', () => {
    const spy = vi.spyOn(console, 'log');
    progressLog('scope', 'message');
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('formats elapsed time', () => {
    expect(formatDuration(840)).toBe('840ms');
    expect(formatDuration(12_400)).toBe('12.4s');
    expect(formatDuration(185_000)).toBe('3m 05s');
  });
});
