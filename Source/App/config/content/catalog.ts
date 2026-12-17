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
  HealthBelow: 'ComponentHealthBelow',
  ElapsedTime: 'ComponentElapsedTime',
  DamageTakenThreshold: 'ComponentDamageTakenThreshold',
  OnTrigger: 'ComponentOnTrigger',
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
    z.object({ component_id: z.literal('StatModifier'), params: modifier }).strict(),
    z.object({ component_id: z.literal('DamageEffect'), params: z.object({}).strict() }).strict(),
    z.object({
      component_id: z.literal('HealEffect'),
      params: z.object({ amount: z.number().finite().positive() }).strict(),
    }).strict(),
  ])).min(1).superRefine(uniqueComponents),
}).strict().superRefine((entry, ctx) => {
  if (entry.components.length > 1) issue(ctx, ['components'], 'Expected one effect payload');
  entry.components.forEach(({ component_id }, i) => {
    const target = component_id === 'DamageEffect' ? 'enemy' : 'self';
    if (entry.target !== target) issue(ctx, ['components', i], `Expected target ${target}`);
  });
}).transform(entry => ({
  target: entry.target,
  components: entry.components.map(c => ({ key: runtimeKeys[c.component_id], params: c.params })),
}));

const skill = z.object({
  components: z.array(z.discriminatedUnion('component_id', [
    z.object({
      component_id: z.literal('HealthBelow'), params: z.object({ ratio: z.number().gt(0).lt(1) }).strict(),
    }).strict(),
    z.object({
      component_id: z.literal('ElapsedTime'), params: z.object({ ms: positive }).strict(),
    }).strict(),
    z.object({
      component_id: z.literal('DamageTakenThreshold'), params: z.object({ amount: positive }).strict(),
    }).strict(),
    z.object({
      component_id: z.literal('OnTrigger'),
      params: z.object({ ids: z.array(identifier).min(1).refine(ids => new Set(ids).size === ids.length, 'Duplicate template') }).strict(),
    }).strict(),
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
  const conditions = Number(keys.has('HealthBelow')) + Number(keys.has('ElapsedTime')) + Number(keys.has('DamageTakenThreshold'));
  if (conditions !== Number(keys.has('OnTrigger')) || (conditions && components.length !== 2)) {
    issue(ctx, ['components'], 'A form requires one condition and OnTrigger only');
  }
  if (keys.has('Cooldown') !== keys.has('Effects')) {
    issue(ctx, ['components'], 'Active skills require both Cooldown and Effects');
  }
});

function skillSchema(tickMs: number) {
  return skill.transform(({ components }) => ({
    components: components.map(c => {
      switch (c.component_id) {
        case 'ElapsedTime':
          return { key: runtimeKeys.ElapsedTime, params: { ticks: Math.ceil(c.params.ms / tickMs) } };
        case 'HealthBelow':
          return { key: runtimeKeys.HealthBelow, params: c.params };
        case 'DamageTakenThreshold':
          return { key: runtimeKeys.DamageTakenThreshold, params: c.params };
        case 'OnTrigger':
          return { key: runtimeKeys.OnTrigger, params: c.params };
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
  const checkRefs = (ids: string[], ctx: z.RefinementCtx, path: (string | number)[], form = false) => {
    ids.forEach((id, i) => {
      if (!Object.hasOwn(effects.value, id)) issue(ctx, [...path, i], `Unknown effect ${id}`);
      else if ((effects.value[id].components[0].key === runtimeKeys.StatModifier) !== form) {
        issue(ctx, [...path, i], form ? 'Expected a stat modifier' : 'Cannot cast a form modifier');
      }
    });
  };
  const game = read(gameSchema.superRefine(({ unit }, ctx) => {
    checkRefs(unit.effects, ctx, ['unit', 'effects']);
  }), input.game, files.game);
  if (!game.ok) return game;

  const blueprint = skillSchema(game.value.tick_ms).superRefine(({ components }, ctx) => {
    components.forEach((c, i) => {
      if (c.key === runtimeKeys.OnTrigger) checkRefs(c.params.ids, ctx, ['components', i, 'params', 'ids'], true);
      if (c.key === runtimeKeys.Effects) checkRefs(c.params.ids, ctx, ['components', i, 'params', 'ids']);
    });
  });
  const skills = read(z.record(identifier, blueprint), input.skills, files.skills);
  if (!skills.ok) return skills;
  return { ok: true, value: { game: game.value, skills: skills.value, effects: effects.value } };
}
