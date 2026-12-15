import { z } from 'zod';

export type Issue = { file: string; path: string; message: string };
export type Result<T> = { ok: true; value: T } | { ok: false; issues: Issue[] };
export type Immutable<T> = { readonly [K in keyof T]: Immutable<T[K]> };

export function read<S extends z.ZodTypeAny>(
  schema: S, input: unknown, file: string,
): Result<Immutable<z.output<S>>> {
  const result = schema.safeParse(input);
  if (result.success) return { ok: true, value: result.data };
  return {
    ok: false,
    issues: result.error.issues.map(({ path, message }) => ({
      file, message,
      path: '$' + path.map(key => typeof key === 'number' ? `[${key}]` : `.${key}`).join(''),
    })),
  };
}

export function issue(ctx: z.RefinementCtx, path: (string | number)[], message: string) {
  ctx.addIssue({ code: 'custom', path, message });
}

export const identifier = z.string().regex(/^[A-Za-z0-9_-]+$/).refine(id => id !== '__proto__');
export const natural = z.number().int().safe().nonnegative();
export const positive = natural.positive();
export const bestOf = positive.refine(n => n % 2 === 1, 'Expected odd best_of');

export const stats = z.object({
  DamageMin: natural,
  DamageMax: natural,
  CritChance: z.number().min(0).max(1).default(0),
  CritMultiplier: z.number().finite().min(1).default(1),
  BonusDamage: z.number().finite().default(0),
  DamageMultiplier: z.number().finite().nonnegative().default(1),
  LifestealPercent: z.number().finite().nonnegative().default(0),
  // Optional in JSON: gameSchema seeds it from unit.max_hp when omitted.
  MaxHealth: positive.optional(),
  BonusHealth: z.number().finite().default(0),
  HealthPercent: z.number().finite().default(0),
  BleedChance: z.number().min(0).max(1).default(1),
  BleedPercent: z.number().finite().nonnegative().default(0.3),
  BleedDurationTicks: natural.default(30),
  BleedIntervalTicks: positive.default(5),
  ShieldMax: z.number().finite().nonnegative().default(0),
  ShieldRegenPerTick: z.number().finite().nonnegative().default(0),
  ShieldRechargeTicks: natural.default(0),
  CooldownMultiplier: z.number().finite().positive().default(1),
}).strict().superRefine((s, ctx) => {
  if (s.DamageMin > s.DamageMax) issue(ctx, ['DamageMax'], 'Empty integer damage range');
});

export const gameSchema = z.object({
  best_of: bestOf.default(5),
  tick_ms: positive,
  max_ticks: positive,
  unit: z.object({
    max_hp: positive,
    base_stats: stats,
    effects: z.array(identifier).default([]),
  }).strict().transform(unit => ({
    ...unit,
    base_stats: { ...unit.base_stats, MaxHealth: unit.base_stats.MaxHealth ?? unit.max_hp },
  })),
}).strict();

export const modifier = z.object({
  operation: z.enum(['Additive', 'Multiplicative']).default('Additive'),
  modifiers: z.record(stats.innerType().keyof(), z.number().finite())
    .refine(values => Object.keys(values).length > 0, 'Expected at least one stat'),
}).strict();
