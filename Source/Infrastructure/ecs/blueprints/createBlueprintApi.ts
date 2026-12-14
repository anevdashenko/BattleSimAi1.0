import type { World } from 'miniplex';

type BlueprintDef = {
  components: Array<Record<string, unknown>>;
};

export type BlueprintApiOptions = {
  getBlueprint: (id: string) => BlueprintDef | undefined;
  knownComponentKeys: ReadonlySet<string>;
};

export type BlueprintApi<TEntity extends object> = {
  buildComponents: (
    blueprintId: string,
    overrides?: Partial<TEntity>,
  ) => Record<string, unknown>;
  spawnFromBlueprint: (
    world: World<TEntity>,
    blueprintId: string,
    overrides?: Partial<TEntity>,
  ) => TEntity;
  applyBlueprint: (
    world: World<TEntity>,
    entity: TEntity,
    blueprintId: string,
    overrides?: Partial<TEntity>,
  ) => void;
};

/**
 * Data-driven blueprint spawn/apply. Host app supplies schema whitelist + loader.
 */
export function createBlueprintApi<TEntity extends object>(
  options: BlueprintApiOptions,
): BlueprintApi<TEntity> {
  const { getBlueprint, knownComponentKeys } = options;

  const assertKnownComponent = (name: string): void => {
    if (!knownComponentKeys.has(name)) {
      throw new Error(`Blueprint references unknown component "${name}"`);
    }
  };

  const buildComponents = (
    blueprintId: string,
    overrides?: Partial<TEntity>,
  ): Record<string, unknown> => {
    const def = getBlueprint(blueprintId);
    if (!def) {
      throw new Error(`Unknown blueprint id "${blueprintId}"`);
    }

    const bag: Record<string, unknown> = {};

    for (const entry of def.components) {
      const keys = Object.keys(entry);
      if (keys.length !== 1) {
        throw new Error(
          `Blueprint "${blueprintId}" component entry must have exactly one key, got ${keys.length}`,
        );
      }
      const name = keys[0]!;
      assertKnownComponent(name);
      bag[name] = entry[name];
    }

    if (overrides) {
      for (const [name, value] of Object.entries(overrides)) {
        if (value === undefined) {
          continue;
        }
        assertKnownComponent(name);
        bag[name] = value;
      }
    }

    return bag;
  };

  return {
    buildComponents,
    spawnFromBlueprint(world, blueprintId, overrides) {
      return world.add(buildComponents(blueprintId, overrides) as TEntity);
    },
    applyBlueprint(world, entity, blueprintId, overrides) {
      const bag = buildComponents(blueprintId, overrides);
      for (const [name, value] of Object.entries(bag)) {
        const key = name as keyof TEntity & string;
        if ((entity as Record<string, unknown>)[key] !== undefined) {
          world.removeComponent(entity, key);
        }
        world.addComponent(entity, key, value as never);
      }
    },
  };
}
