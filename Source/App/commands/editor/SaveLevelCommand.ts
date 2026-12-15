import { ContentKey, EditorKey } from '@App/commands/contextKeys';
import { saveLevel } from '@App/config/content/browser';
import { Command, CommandAbortedError } from '@Infrastructure/command';

type Outcome = { type: 'saved'; filename: string } | { type: 'conflict' } | { type: 'error'; message: string };

export class SaveLevelCommand extends Command<Outcome> {
  constructor(private readonly overwrite: boolean) { super(); }

  protected async execute(): Promise<Outcome> {
    const level = this.context.get(EditorKey).preview!.level;
    try {
      const result = await this.wait(saveLevel(level, this.overwrite, this.signal));
      if (result.type === 'saved') this.context.get(ContentKey).invalidate();
      return result;
    } catch (error) {
      if (this.signal.aborted || error instanceof CommandAbortedError) throw error;
      return { type: 'error', message: error instanceof Error ? error.message : 'Save failed' };
    }
  }
}
