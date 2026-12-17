import { EditorKey, EditorRequestsKey, IslandPoolKey, SceneServiceKey } from '@App/commands/contextKeys';
import { islandDefaults } from '@App/generator/island';
import { editorPanel } from '@App/view/ui/editor';
import { onButtonClick } from '@App/view/ui/textButton';
import { Command, CommandAbortedError } from '@Infrastructure/command';
import { formatDuration, progressLog } from '@Infrastructure/log';

export class GenerateLevelCommand extends Command {
  protected async execute(): Promise<void> {
    const editor = this.context.get(EditorKey);
    const requests = this.context.get(EditorRequestsKey);
    const pool = this.context.get(IslandPoolKey);
    const ui = editorPanel(this.context.get(SceneServiceKey).currentScene!, 'Generating');
    this.addDisposer(ui.destroy);
    const cancel = ui.button(360, 1160, 'Cancel', 448);
    this.addDisposer(onButtonClick(cancel, () => {
      editor.notice = 'Generation cancelled';
      this.abort();
      requests.request('Editing');
    }));
    try {
      const input = editor.snapshot();
      const started = performance.now();
      progressLog('gen', `start — seed ${input.masterSeed}, ${input.islands} island(s), `
        + `${input.generations} generations, population ${input.populationSize ?? islandDefaults.populationSize}, `
        + `migration ${Math.round((input.migrationRate ?? 0) * 100)}%`);
      ui.subtitle.setText('Seed ' + input.masterSeed);
      const labels = Array.from({ length: input.islands }, (_, i) => {
        ui.card(i * 120, 110);
        return ui.text(330, i * 120 + 55, 'Island ' + (i + 1) + '   /   Waiting', 22).setAlign('center');
      });
      ui.area.setContentHeight(labels.length * 120);
      const result = await this.wait(pool.run(input, {
        signal: this.signal,
        onProgress: p => {
          labels[p.islandId].setText([
            `Island ${p.islandId + 1}   /   Generation ${p.generation} of ${input.generations}`,
            `Best ${Math.round(p.bestWinRate * 100)}%   Mean ${Math.round(p.meanWinRate * 100)}%   Unique ${p.distinctCount}`,
          ]);
          progressLog('gen', `island ${p.islandId + 1} generation ${p.generation}/${input.generations}`
            + ` — best ${Math.round(p.bestWinRate * 100)}%  mean ${Math.round(p.meanWinRate * 100)}%`
            + `  unique ${p.distinctCount}  series ${p.seriesPlayed}`
            + `  (${formatDuration(performance.now() - started)} elapsed)`);
        },
      }));
      editor.preview = { ...result, seed: input.masterSeed };
      editor.notice = '';
      progressLog('gen', `done in ${formatDuration(performance.now() - started)} — preview ready`);
      requests.request('Preview');
      return;
    } catch (error) {
      if (error instanceof CommandAbortedError || this.signal.aborted) throw error;
      editor.notice = error instanceof Error ? error.message.slice(0, 84) : 'Generation failed';
      progressLog('gen', `failed: ${editor.notice}`);
    }
    requests.request('Editing');
  }
}
