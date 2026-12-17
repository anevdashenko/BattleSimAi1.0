import type { TournamentProgress } from '@App/services/TournamentService';
import { progressLog, type ProgressLogger } from '@Infrastructure/log';

/**
 * Bounded tournament log: one line every ~total/12 main matches (never rarer than
 * every 5th), one per playoff pass and every 20th playoff match, so a single
 * generation never looks frozen and a big boss comparison never floods the console.
 */
export function tournamentLog(scope: string, log: ProgressLogger = progressLog) {
  let pass = 0;
  let sincePass = 0;
  return (progress: TournamentProgress): void => {
    if (progress.phase === 'main') {
      const step = Math.max(5, Math.ceil(progress.total / 12));
      if (progress.completed % step !== 0 && progress.completed !== progress.total) return;
      log(scope, `main ${progress.completed}/${progress.total} matches`);
      return;
    }
    const changed = progress.pass !== pass;
    if (changed) {
      pass = progress.pass;
      sincePass = 0;
    }
    sincePass++;
    if (!changed && sincePass % 20 !== 0) return;
    log(scope, `playoff pass ${progress.pass} — ${progress.completed} extra matches`);
  };
}
