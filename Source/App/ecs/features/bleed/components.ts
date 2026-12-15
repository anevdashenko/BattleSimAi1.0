/** Unit carries the bleed skill; only its attacks may create bleed instances. */
export type TagBleedAttack = true;
/** Damage instance spawned by a periodic tick; never triggers attacks or lifesteal. */
export type TagDamageOverTime = true;
/** A living bleed instance: deals `amount` every `intervalTicks` until `remainingTicks` runs out. */
export type ComponentDamageOverTime = {
  amount: number;
  intervalTicks: number;
  remainingTicks: number;
  nextTickTicks: number;
};
