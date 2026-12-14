export type ComponentBaseStats = Record<string, number>;
export type ComponentCurrentStats = Record<string, number>;
export type ComponentStatModifier = {
  operation: 'Additive' | 'Multiplicative';
  modifiers: Record<string, number>;
};
export type ComponentRemainingTicks = number;
export type TagModifierApplied = true;
