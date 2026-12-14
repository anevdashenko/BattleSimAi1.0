Here is a detailed technical design document for your ECS auto-battler combat system, structured and translated into English based on your notes.

Combat System Design Document (ECS Auto-Battler)


1. Core Architecture Overview

• Paradigm: Entity-Component-System (ECS).
• Execution Mode: Real-time, cooldown-driven (JRPG / Pokémon-style auto-battler).
• Spatial Representation: Abstracted / Non-spatial. There is no 2D/3D movement or positioning; two opposing Unit entities and their attached Skill entities simply coexist within the ECS world.

2. Entities & Hierarchy


2.1. Unit Entity

Represents a combatant in the battle. Holds only core state and attribute data:
• Health / Vitals: Current and maximum HP.
• BaseStats Component: Dictionary (Dictionary<string, float>) containing baseline attribute values (e.g., BaseDamage, BonusDamage, DamageMultiplier, LifestealPercent).
• CurrentStats Component: Dictionary (Dictionary<string, float>) storing the dynamically calculated stats for the current frame.
• Effects Component (Optional): List of effect IDs (List<string>) granted natively by the unit (e.g., passive traits, equipment, or innate modifiers).

2.2. Skill Entity

Skills are standalone entities linked to a Unit via a Parent-Child relationship:
• ParentID Component: Stores the Entity ID of the owning Unit. To query all skills belonging to a unit, systems filter Skill entities where Skill.ParentID == Unit.ID.
• Cooldown Component: Tracks CurrentTime (starts at 0.0f by default) and MaxCooldown (e.g., 3.0f seconds).
• Activation Tag/Component: Added dynamically when CurrentTime >= MaxCooldown to trigger skill execution.
• Effects Component: List of effect IDs (List<string>) triggered when this skill activates.

2.3. StatModifier Entity

Temporary or permanent buffs/debuffs are represented as separate entities in the ECS world:
• TargetID Component: The Entity ID of the Unit (or Skill) receiving the modification.
• StatModifier Component:
	• Modifiers: Dictionary (Dictionary<string, float>) of stat keys and values.
	• OperationType: Enum (Additive [default] or Multiplicative).

2.4. Effect Instance Entity (Transient Event Entity)

Spawned dynamically from a Blueprint Library whenever a skill activates or a reactive trigger occurs:
• SourceID Component: Entity ID of the Unit that initiated the effect.
• TargetID Component: Entity ID of the target Unit (self or opponent, depending on effect rules).
• Payload Components: Specific data components loaded from the blueprint (e.g., DamageEffect, HealEffect, LifestealTrigger).

3. Core Systems & Frame Pipeline


3.1. Stat Recalculation System

Runs at the start of every frame/tick (prioritizing architectural simplicity over micro-optimization):
1. Reset: Wipes CurrentStats on all entities and copies values from BaseStats.
2. Gather: Queries all active StatModifier entities in the ECS world where StatModifier.TargetID == Entity.ID.
3. Apply: Iterates through matching modifiers and applies Additive values first, followed by Multiplicative values, into CurrentStats.
• Lifecycle Note: Removing a StatModifier entity from the world automatically reverts its bonus on the very next frame.

3.2. Cooldown & Skill Activation System

1. Increments Cooldown.CurrentTime by DeltaTime for all Skill entities.
2. When CurrentTime >= MaxCooldown:
	• Resets CurrentTime to 0.
	• Attaches an Activation component to the Skill entity.

3.3. Blueprint & Effect Instantiation System

Processes any Skill entity with an active Activation component:
1. Collect Effect IDs:
	• Reads the List<string> from the Skill's Effects component.
	• Looks up the parent Unit via ParentID and appends any effect IDs from the Unit's own Effects component. (This allows global unit traits—such as "all skills also deal damage"—to automatically inject effects into every skill cast, including heals).
2. Instantiate from Blueprints:
	• Fetches the static template for each Effect ID from the Blueprint Library.
	• Spawns a new transient Effect Entity in the ECS world.
3. Bind Context: Attaches SourceID (the parent Unit) and TargetID (resolved by the effect's targeting rule, e.g., Self or Enemy) to the newly spawned Effect Entity, then removes the Activation component from the Skill.

4. MVP Mechanics & Effect Flows


4.1. Plain Damage (Damage Effect)

• Relevant Unit Stats:
	• BaseDamage (Base flat damage)
	• BonusDamage (Default: 0.0f)
	• DamageMultiplier (Default: 1.0f)
• Calculation Formula:
\(\text{FinalDamage}=(\text{BaseDamage}+\text{BonusDamage})\times \text{DamageMultiplier}\)
• Execution Flow:
	1. Damage Calculation System: Reads Damage effect entities, fetches SourceID's CurrentStats, computes FinalDamage, and attaches a ConfirmedDamage component to the effect entity.
	2. Damage Application System: Subtracts ConfirmedDamage from TargetID's current HP, triggers reactive listeners (such as Lifesteal), and destroys the transient effect entity.

4.2. Self-Heal (Heal Effect)

• Targeting Rule: Self (TargetID = SourceID).
• Execution Flow:
	1. Skill reaches MaxCooldown and spawns a Heal effect entity targeting the owning Unit.
	2. Healing System: Reads the heal amount (from the blueprint and/or Unit stats), adds it to TargetID's current HP (clamped to Max HP), and destroys the transient entity.

4.3. Lifesteal (Reactive Mechanic)

• Relevant Unit Stats: LifestealPercent (e.g., 0.2f for 20%).
• Execution Flow:
	1. Trigger: When the Damage Application System processes a ConfirmedDamage entity, it checks SourceID.
	2. Validation: Checks if the SourceID unit possesses an active Lifesteal skill/trait (or LifestealPercent > 0).
	3. Spawn Heal Request: Generates a new transient Effect Entity with a Heal component targeting SourceID:
\(\text{HealAmount}=\text{ConfirmedDamage}\times \text{LifestealPercent}\)
	4. The standard Healing System picks up this entity and restores the HP.

5. Summary of Data Flow (Tick Cycle)

1. Recalculate Stats: Wipe CurrentStats → copy BaseStats → apply active StatModifier entities.
2. Tick Cooldowns: Advance skill timers → flag ready skills with Activation.
3. Resolve Skills: Merge Skill + Unit effect lists → spawn Effect Entities from Blueprints.
4. Calculate Effects: Compute ConfirmedDamage and Heal values using SourceID stats.
5. Apply & React: Modify Unit HP → spawn reactive effects (e.g., Lifesteal) → clean up processed effect entities.
Would you like me to expand this into concrete code structures/schemas (e.g., C# structs/classes or JSON blueprint examples) or add target resolution rules and combat end conditions?
