import { runTournament } from '@App/services/TournamentService';
import { expect, it } from 'vitest';
import game from '../../../Assets/configs/game_config.json';
import skills from '../../../Assets/configs/skills.json';
import effects from '../../../Assets/configs/effects.json';
import level from '../../../Assets/levels/level_14.json';
import { readCatalog } from '@App/config/content/catalog';
import { readLevel } from '@App/config/content/levels';
import { describeSkill } from '@App/config/content/describeSkill';
import { runRound } from '@App/services/CombatService';
import { ReplayCursor } from '@App/services/ReplayCursor';

function battle(left: string[], right = ['strike'], ticks = 110, damage = 10) {
  const base_stats = { ...game.unit.base_stats, DamageMin: damage, DamageMax: damage, CritChance: 0 };
  const parsed = readCatalog({ skills, effects, game: { ...game, max_ticks: ticks, unit: { ...game.unit, base_stats } } });
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
  const input = { catalog: parsed.value, seed: 14, left: { participantId: 'player', skillIds: left },
    right: { participantId: 'bot', skillIds: right } };
  const full = runRound(input);
  expect(runRound({ ...input, mode: 'summary' })).toEqual({ ...full, rows: [] });
  return full;
}

it('loads the playable tree and describes each form', () => {
  const catalog = readCatalog({ game, skills, effects });
  if (!catalog.ok) throw new Error(JSON.stringify(catalog.issues));
  expect(readLevel(level, catalog.value, 14).ok).toBe(true);
  for (const id of ['second_heart', 'last_stand', 'hardening', 'awakening', 'battle_rhythm']) {
    expect(describeSkill(id, catalog.value)).toContain('Once per round');
  }
  expect(describeSkill('hardening', catalog.value)).toContain('+12');
  expect(describeSkill('hardening', catalog.value)).toContain('+2');
});

it('rejects invalid triggers and separates casts from modifier templates', () => {
  const [condition, trigger] = skills.last_stand.components;
  const on = (...ids: string[]) => ({ component_id: 'OnTrigger', params: { ids } });
  for (const components of [[condition], [trigger], [condition, skills.awakening.components[0], trigger],
    [condition, on('hit')], [condition, on('missing')], [condition, on('power_150', 'power_150')],
    [{ ...condition, params: { ratio: 1 } }, trigger],
    [skills.strike.components[0], { component_id: 'Effects', params: { ids: ['power_150'] } }]]) {
    expect(readCatalog({ game, effects, skills: { bad: { components } } }).ok).toBe(false);
  }
});

it('applies both forms once on the next tick and rewinds both health values', () => {
  const round = battle(['strike', 'hardening', 'second_heart']);
  expect(round.rows.filter(r => r.kind === 'form').map(r => [r.tick, r.skillId]))
    .toEqual([[60, 'hardening'], [60, 'second_heart']]);
  expect(round.rows.find(r => r.tick === 70 && r.kind === 'damage' && r.sourceId === 'left'))
    .toMatchObject({ amount: 12 });
  const cursor = new ReplayCursor(round);
  cursor.seek(6100, 6);
  expect([cursor.hp.left, cursor.maxHp.left]).toEqual([72, 132]);
  cursor.seek(6000, 6);
  expect([cursor.hp.left, cursor.maxHp.left]).toEqual([40, 100]);
});

it('counts HP losses across heals, ignores shield absorption and counts bleeding', () => {
  const first = (left: string[], right = ['strike']) =>
    battle(['hardening', ...left], right).rows.find(r => r.kind === 'form')?.tick;
  expect(first(['mend'])).toBe(60);
  expect(first(['energy_shield'])).toBeUndefined();
  expect(first([], ['strike', 'bleed'])!).toBeLessThan(60);
});

it('checks pre-heal health, excludes deaths and does not apply terminal bonuses', () => {
  const healed = battle(['mend', 'second_heart'], ['strike'], 50, 15);
  expect(healed.rows.filter(r => r.tick === 50).map(r => r.kind))
    .toEqual(['cast', 'cast', 'damage', 'form', 'heal', 'end']);
  expect(healed.finalHp.left).toBe(49);
  expect(battle(['second_heart'], ['strike'], 10, 100).rows.some(r => r.kind === 'form')).toBe(false);
});

it('shortens the next strike and stacks both damage multipliers', () => {
  const fast = battle(['strike', 'battle_rhythm'], [], 69);
  expect(fast.rows.find(r => r.kind === 'form')?.tick).toBe(60);
  expect(fast.rows.filter(r => r.kind === 'cast').at(-1)?.tick).toBe(68);
  const stack = battle(['strike', 'last_stand', 'awakening'], ['strike', 'iron_will'], 110, 8);
  expect(stack.rows.filter(r => r.kind === 'form').map(r => r.tick)).toEqual([90, 100]);
  expect(stack.rows.find(r => r.kind === 'damage' && r.sourceId === 'left' && r.tick === 110))
    .toMatchObject({ amount: 18 });
});

it('resets forms between rounds and keeps seeded tournament standings identical', () => {
  const catalog = readCatalog({ game, skills, effects });
  if (!catalog.ok) throw new Error(JSON.stringify(catalog.issues));
  const parsed = readLevel(level, catalog.value, 14);
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
  const input = { catalog: catalog.value, level: parsed.value, attemptSeed: 14,
    playerSkillIds: ['strike', 'battle_rhythm', 'second_heart'] };
  const full = runTournament(input);
  const compact = runTournament({ ...input, mode: 'summary' });
  expect(compact.standings).toEqual(full.standings);
  const rounds = full.matches.flatMap(m => m.rounds);
  const forms = rounds.flatMap(r => r.rows.filter(row => row.kind === 'form'));
  expect(new Set(forms.map(row => row.skillId))).toEqual(new Set([
    'last_stand', 'second_heart', 'battle_rhythm', 'hardening', 'awakening',
  ]));
  for (const round of rounds) {
    for (const unit of round.initialUnits) {
      if (!unit.skillIds.includes('battle_rhythm')) continue;
      expect(round.rows.filter(r => r.kind === 'form' && r.sourceId === unit.id && r.skillId === 'battle_rhythm'))
        .toMatchObject([{ tick: 60 }]);
    }
  }
});
