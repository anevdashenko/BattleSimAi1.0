/** Current charge on the unit entity; capacity and regen come from unit stats. */
export type ComponentShield = { current: number };
/** Present while the shield is broken: no regen and no absorption until it elapses. */
export type ComponentShieldRecharge = { elapsedTicks: number; ticks: number };
