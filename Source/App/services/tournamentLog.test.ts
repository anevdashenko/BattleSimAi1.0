import { describe, expect, it } from 'vitest';
import { tournamentLog } from '@App/services/tournamentLog';

function collector() {
  const lines: string[] = [];
  return { lines, log: (scope: string, ...args: unknown[]) => lines.push(`${scope}: ${args.join(' ')}`) };
}

describe('tournament log', () => {
  it('logs main matches at a bounded rate and every playoff pass', () => {
    const { lines, log } = collector();
    const report = tournamentLog('island 1 gen 1/5', log);
    for (let completed = 1; completed <= 28; completed++) report({ phase: 'main', completed, total: 28 });
    expect(lines).toEqual([
      'island 1 gen 1/5: main 5/28 matches',
      'island 1 gen 1/5: main 10/28 matches',
      'island 1 gen 1/5: main 15/28 matches',
      'island 1 gen 1/5: main 20/28 matches',
      'island 1 gen 1/5: main 25/28 matches',
      'island 1 gen 1/5: main 28/28 matches',
    ]);
    report({ phase: 'playoff', completed: 4, pass: 2 });
    expect(lines.at(-1)).toBe('island 1 gen 1/5: playoff pass 2 — 4 extra matches');
  });

  it('caps playoff noise: a line per pass plus every 20th match', () => {
    const { lines, log } = collector();
    const report = tournamentLog('boss comparison', log);
    for (let completed = 1; completed <= 65; completed++) {
      report({ phase: 'playoff', completed, pass: completed <= 30 ? 1 : 2 });
    }
    expect(lines).toEqual([
      'boss comparison: playoff pass 1 — 1 extra matches',
      'boss comparison: playoff pass 1 — 20 extra matches',
      'boss comparison: playoff pass 2 — 31 extra matches',
      'boss comparison: playoff pass 2 — 50 extra matches',
    ]);
  });

  it('caps a huge comparison at about a dozen lines', () => {
    const { lines, log } = collector();
    const report = tournamentLog('boss comparison', log);
    for (let completed = 1; completed <= 780; completed++) report({ phase: 'main', completed, total: 780 });
    expect(lines).toHaveLength(12);
    expect(lines.at(-1)).toBe('boss comparison: main 780/780 matches');
  });
});
