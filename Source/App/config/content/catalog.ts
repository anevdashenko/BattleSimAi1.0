import { z } from 'zod';
import { gameSchema, identifier, issue, modifier, positive, read } from './schema';
import type { Immutable, Result } from './schema';

export const files = {
  game: 'configs/game_config.json',
  skills: 'configs/skills.json',
  effects: 'configs/effects.json',
  index: 'levels/index.json',
} as const;

const runtimeKeys = {
  Cooldown: 'ComponentCooldown',
  Effects: 'ComponentEffects',
  StatModifier: 'ComponentStatModifier',
  BleedAttack: 'TagBleedAttack',
  DamageEffect: 'ComponentDamageEffect',
  HealEffect: 'ComponentHealEffect',
} as const;

function uniqueComponents(entries: { component_id: string }[], ctx: z.RefinementCtx) {
  const seen = new Set<string>();
  entries.forEach(({ component_id: id }, i) => {
    if (seen.has(id)) issue(ctx, [i, 'component_id'], 'Duplicate component');
    seen.add(id);
  });
}

const effect = z.object({
  target: z.enum(['self', 'enemy']),
  components: z.array(z.discriminatedUnion('component_id', [
    z.object({ component_id: z.literal('DamageEffect'), params: z.object({}).strict() }).strict(),
    z.object({
      component_id: z.literal('HealEffect'),
      params: z.object({ amount: z.number().finite().positive() }).strict(),
    }).strict(),
  ])).min(1).superRefine(uniqueComponents),
}).strict().superRefine((entry, ctx) => {
  entry.components.forEach(({ component_id }, i) => {
    const target = component_id === 'HealEffect' ? 'self' : 'enemy';
    if (entry.target !== target) issue(ctx, ['components', i], `Expected target ${target}`);
  });
}).transform(entry => ({
  target: entry.target,
  components: entry.components.map(c => ({ key: runtimeKeys[c.component_id], params: c.params })),
}));

const skill = z.object({
  components: z.array(z.discriminatedUnion('component_id', [
    z.object({
      component_id: z.literal('Cooldown'), params: z.object({ ms: positive }).strict(),
    }).strict(),
    z.object({
      component_id: z.literal('Effects'),
      params: z.object({ ids: z.array(identifier).min(1) }).strict(),
    }).strict(),
    z.object({ component_id: z.literal('StatModifier'), params: modifier }).strict(),
    z.object({ component_id: z.literal('BleedAttack'), params: z.object({}).strict() }).strict(),
  ])).min(1).superRefine(uniqueComponents),
}).strict().superRefine(({ components }, ctx) => {
  const keys = new Set(components.map(c => c.component_id));
  if (keys.has('Cooldown') !== keys.has('Effects')) {
    issue(ctx, ['components'], 'Active skills require both Cooldown and Effects');
  }
});

function skillSchema(tickMs: number) {
  return skill.transform(({ components }) => ({
    components: components.map(c => {
      switch (c.component_id) {
        case 'Cooldown':
          return { key: runtimeKeys.Cooldown, params: { ticks: Math.ceil(c.params.ms / tickMs) } };
        case 'Effects':
          return { key: runtimeKeys.Effects, params: c.params };
        case 'StatModifier':
          return { key: runtimeKeys.StatModifier, params: c.params };
        case 'BleedAttack':
          return { key: runtimeKeys.BleedAttack, params: {} };
      }
    }),
  }));
}

export type Catalog = Immutable<{
  game: z.output<typeof gameSchema>;
  skills: Record<string, z.output<ReturnType<typeof skillSchema>>>;
  effects: Record<string, z.output<typeof effect>>;
}>;

export function readCatalog(input: { game: unknown; skills: unknown; effects: unknown }): Result<Catalog> {
  const effects = read(z.record(identifier, effect), input.effects, files.effects);
  if (!effects.ok) return effects;
  const checkRefs = (ids: string[], ctx: z.RefinementCtx, path: (string | number)[]) => {
    ids.forEach((id, i) => {
      if (!Object.hasOwn(effects.value, id)) issue(ctx, [...path, i], `Unknown effect ${id}`);
    });
  };
  const game = read(gameSchema.superRefine(({ unit }, ctx) => {
    checkRefs(unit.effects, ctx, ['unit', 'effects']);
  }), input.game, files.game);
  if (!game.ok) return game;

  const blueprint = skillSchema(game.value.tick_ms).superRefine(({ components }, ctx) => {
    components.forEach((c, i) => {
      if (c.key === runtimeKeys.Effects) checkRefs(c.params.ids, ctx, ['components', i, 'params', 'ids']);
    });
  });
  const skills = read(z.record(identifier, blueprint), input.skills, files.skills);
  if (!skills.ok) return skills;
  return { ok: true, value: { game: game.value, skills: skills.value, effects: effects.value } };
}
