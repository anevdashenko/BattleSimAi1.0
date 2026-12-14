import { ContentKey, LevelSelectionKey, NavigationKey, ProgressKey, SceneServiceKey } from '@App/commands/contextKeys';
import { levelGrid } from '@App/commands/levels/levelGrid';
import { buildLevelMenu, grid } from '@App/view/ui/levelMenu';
import { onButtonClick } from '@App/view/ui/textButton';
import { Command } from '@Infrastructure/command';

export class SelectLevelCommand extends Command {
  protected async execute(): Promise<void> {
    const content = this.context.get(ContentKey);
    const progress = this.context.get(ProgressKey);
    const scene = this.context.get(SceneServiceKey).currentScene!;
    const menu = buildLevelMenu(scene, progress.storageIssue ? 'Progress saved for this session only' : '');
    this.addDisposer(() => menu.destroy());

    let index = await this.wait(content.loadIndex(this.signal));
    while (!index.ok || !index.value.length) {
      menu.status(index.ok ? 'No levels available' : 'Could not load the level list', true);
      await this.waitFor<void>(resolve => onButtonClick(menu.retry, resolve));
      menu.status('Loading levels...');
      index = await this.wait(content.loadIndex(this.signal));
    }
    const ids = index.value;
    const layout = levelGrid(ids.length, grid.width, grid.side, grid.gap);
    let completed = 0;
    ids.forEach((id, i) => {
      const { x, y } = layout.position(i);
      const done = progress.isCompleted(id);
      if (done) completed++;
      menu.tile(id, x, y, done);
    });
    menu.area.setContentHeight(layout.height);
    menu.progress.setText(`${completed} / ${ids.length} COMPLETED`);
    menu.status(layout.height > grid.height ? 'Scroll for more levels' : '');

    let retryId: number | undefined;
    for (;;) {
      const id = await this.waitFor<number>(resolve => {
        const off = [...menu.buttons].map(([value, button]) => onButtonClick(button, () => {
          if (menu.isTap()) resolve(value);
        }));
        if (retryId !== undefined) off.push(onButtonClick(menu.retry, () => resolve(retryId!)));
        return () => off.forEach(unsubscribe => unsubscribe());
      });
      menu.status(`Loading level ${id}...`);
      const result = await this.wait(content.load(id, this.signal));
      if (!result.ok) {
        retryId = id;
        menu.status(`Could not load level ${id}`, true);
        continue;
      }
      this.context.get(LevelSelectionKey).select(id);
      this.context.get(NavigationKey).request('Game');
      await this.waitFor<never>(() => () => {});
    }
  }
}
