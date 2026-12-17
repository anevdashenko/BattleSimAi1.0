import type {
  TagLoadoutLocked,
  RequestEquip,
  RequestUnequip,
  RequestLock,
  RequestResetLoadout,
} from '@App/ecs/features/loadout/components';
import type {
  ComponentLoadout,
  ComponentPoints,
  ComponentPlayoffPoints,
  ComponentRank,
  ComponentSeriesCount,
  TagMainComplete,
  EventSeriesCompleted,
} from '@App/ecs/features/tournament/components';
import type {
  ComponentPairIds,
  ComponentBestOf,
  ComponentSeriesScore,
  ComponentRoundsPlayed,
  ComponentSeriesOutcome,
  EventRoundCompleted,
} from '@App/ecs/features/series/components';
import type { EventCombat, EventDamageApplied } from '@App/ecs/features/round/events';
import type { TagDestroyed } from '@Infrastructure/ecs/lifecycle/components';
import { World } from 'miniplex';
import type {
  ComponentHealth,
  ComponentMaxHealth,
} from '@App/ecs/features/vitals/components';
import type {
  ComponentBaseStats,
  ComponentCurrentStats,
  ComponentStatModifier,
  ComponentRemainingTicks,
  TagModifierApplied,
} from '@App/ecs/features/stats/components';
import type {
  ComponentHealthBelow,
  ComponentElapsedTime,
  ComponentDamageTakenThreshold,
  ComponentOnTrigger,
  ComponentDamageTaken,
  TagTriggered,
  EventFormTriggered,
  ComponentParentId,
  ComponentSkillId,
  ComponentSelectionIndex,
  ComponentCooldown,
  EventActivated,
} from '@App/ecs/features/skills/components';
import type {
  ComponentEffects,
  ComponentSourceId,
  ComponentTargetId,
  ComponentOriginSkillId,
  ComponentSequence,
  ComponentConfirmedDamage,
  TagLifesteal,
  ComponentDamageEffect,
  ComponentHealEffect,
} from '@App/ecs/features/effects/components';
import type {
  TagBleedAttack,
  TagDamageOverTime,
  ComponentDamageOverTime,
} from '@App/ecs/features/bleed/components';
import type {
  ComponentShield,
  ComponentShieldRecharge,
} from '@App/ecs/features/shield/components';
import type {
  ComponentParticipantId,
  ComponentTick,
  ComponentTickLimit,
  ComponentSeed,
  ComponentNextSequence,
  ComponentNextEventSequence,
  ComponentRoundOutcome,
} from '@App/ecs/features/round/components';

export type ComponentEntityId = { id: string };

export type Entity = {
  TagDestroyed?: TagDestroyed;
  ComponentEntityId?: ComponentEntityId;

  ComponentHealth?: ComponentHealth;
  ComponentMaxHealth?: ComponentMaxHealth;

  ComponentBaseStats?: ComponentBaseStats;
  ComponentCurrentStats?: ComponentCurrentStats;
  ComponentStatModifier?: ComponentStatModifier;
  ComponentRemainingTicks?: ComponentRemainingTicks;
  TagModifierApplied?: TagModifierApplied;

  ComponentHealthBelow?: ComponentHealthBelow;
  ComponentElapsedTime?: ComponentElapsedTime;
  ComponentDamageTakenThreshold?: ComponentDamageTakenThreshold;
  ComponentOnTrigger?: ComponentOnTrigger;
  ComponentDamageTaken?: ComponentDamageTaken;
  TagTriggered?: TagTriggered;
  EventFormTriggered?: EventFormTriggered;
  ComponentParentId?: ComponentParentId;
  ComponentSkillId?: ComponentSkillId;
  ComponentSelectionIndex?: ComponentSelectionIndex;
  ComponentCooldown?: ComponentCooldown;
  EventActivated?: EventActivated;
  EventCombat?: EventCombat;
  EventDamageApplied?: EventDamageApplied;

  ComponentEffects?: ComponentEffects;
  ComponentSourceId?: ComponentSourceId;
  ComponentTargetId?: ComponentTargetId;
  ComponentOriginSkillId?: ComponentOriginSkillId;
  ComponentSequence?: ComponentSequence;
  ComponentConfirmedDamage?: ComponentConfirmedDamage;
  TagLifesteal?: TagLifesteal;
  ComponentDamageEffect?: ComponentDamageEffect;
  ComponentHealEffect?: ComponentHealEffect;

  TagBleedAttack?: TagBleedAttack;
  TagDamageOverTime?: TagDamageOverTime;
  ComponentDamageOverTime?: ComponentDamageOverTime;
  ComponentShield?: ComponentShield;
  ComponentShieldRecharge?: ComponentShieldRecharge;

  ComponentParticipantId?: ComponentParticipantId;
  ComponentTick?: ComponentTick;
  ComponentTickLimit?: ComponentTickLimit;
  ComponentSeed?: ComponentSeed;
  ComponentNextSequence?: ComponentNextSequence;
  ComponentNextEventSequence?: ComponentNextEventSequence;
  ComponentRoundOutcome?: ComponentRoundOutcome;

  ComponentPairIds?: ComponentPairIds;
  ComponentBestOf?: ComponentBestOf;
  ComponentSeriesScore?: ComponentSeriesScore;
  ComponentRoundsPlayed?: ComponentRoundsPlayed;
  ComponentSeriesOutcome?: ComponentSeriesOutcome;

  ComponentLoadout?: ComponentLoadout;
  TagLoadoutLocked?: TagLoadoutLocked;
  RequestEquip?: RequestEquip;
  RequestUnequip?: RequestUnequip;
  RequestLock?: RequestLock;
  RequestResetLoadout?: RequestResetLoadout;
  ComponentPoints?: ComponentPoints;
  ComponentPlayoffPoints?: ComponentPlayoffPoints;
  ComponentRank?: ComponentRank;
  ComponentSeriesCount?: ComponentSeriesCount;
  TagMainComplete?: TagMainComplete;
  EventSeriesCompleted?: EventSeriesCompleted;
  EventRoundCompleted?: EventRoundCompleted;
};

export type GameWorld = World<Entity>;

export function createWorld(): GameWorld {
  return new World<Entity>();
}
