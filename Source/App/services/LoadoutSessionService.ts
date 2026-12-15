import type { Catalog } from '@App/config/content/catalog';
import type { Level } from '@App/config/content/levels';
import type { Immutable } from '@App/config/content/schema';
import { loadoutSystem, projectLoadout } from '@App/ecs/features/loadout/loadoutSystem';
import { createWorld } from '@App/ecs/world';
import { finishTick } from '@App/ecs/tick';

export type LoadoutProjection = Immutable<ReturnType<typeof projectLoadout> & { locked: boolean }>;

export class LoadoutSessionService {
  private readonly world = createWorld();

  constructor(private readonly level: Level, private readonly catalog: Catalog) {
    this.world.add({ ComponentLoadout: [level.root] });
  }

  private get draft() {
    const draft = this.world.with('ComponentLoadout').first;
    if (!draft) throw new Error('Loadout session closed');
    return draft;
  }

  get projection(): LoadoutProjection {
    const draft = this.draft;
    return {
      ...projectLoadout(draft.ComponentLoadout, this.level, this.catalog),
      locked: !!draft.TagLoadoutLocked,
    };
  }

  equip(skillId: string) {
    this.world.addComponent(this.draft, 'RequestEquip', { skillId });
    return this.update();
  }

  unequip(skillId: string) {
    this.world.addComponent(this.draft, 'RequestUnequip', { skillId });
    return this.update();
  }

  lock() {
    this.world.addComponent(this.draft, 'RequestLock', true);
    return this.update();
  }

  lockedInput() {
    const draft = this.draft;
    if (!draft.TagLoadoutLocked) throw new Error('Loadout is not locked');
    return { level: this.level, catalog: this.catalog, playerSkillIds: [...draft.ComponentLoadout] };
  }

  reset() {
    this.world.addComponent(this.draft, 'RequestResetLoadout', true);
    return this.update();
  }

  private update() {
    try {
      return loadoutSystem(this.world, this.level, this.catalog);
    } finally {
      finishTick(this.world);
    }
  }

  dispose() {
    const draft = this.world.with('ComponentLoadout').first;
    if (draft) {
      this.world.addComponent(draft, 'TagDestroyed', true);
      finishTick(this.world);
    }
  }
}
