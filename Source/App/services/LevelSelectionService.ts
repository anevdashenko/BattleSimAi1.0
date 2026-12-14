export class LevelSelectionService {
  private selected?: number;

  select(id: number): void {
    this.selected = id;
  }

  get levelId(): number {
    if (this.selected === undefined) throw new Error('No level selected');
    return this.selected;
  }
}
