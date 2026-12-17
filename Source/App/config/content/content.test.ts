import { afterEach, describe, expect, it, vi } from 'vitest';
import game from '../../../../Assets/configs/game_config.json';
import skills from '../../../../Assets/configs/skills.json';
import effects from '../../../../Assets/configs/effects.json';
import index from '../../../../Assets/levels/index.json';
import rawLevel from '../../../../Assets/levels/level_1.json';
import { readCatalog } from './catalog';
import { effectiveStats, readDraft, readIndex, readLevel, validateLoadout } from './levels';
import { loadCatalog, loadIndex, loadLevel } from './browser';
import type { Result } from './schema';

function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  return result.value;
}

const data = { game, skills, effects };
const catalog = unwrap(readCatalog(data));
const level = unwrap(readLevel(rawLevel, catalog, 1));

describe('content contracts', () => {
  it('reads the public fixtures and preserves order across independent builds', () => {
    expect(unwrap(readIndex(index))).toContain(level.id);
    const parsed = unwrap(readLevel(level, catalog, 1));
    expect(parsed.opponents).toEqual(level.opponents);
    expect(parsed.best_of).toBe(5);
    expect(unwrap(validateLoadout(['mend', 'strike'], parsed, catalog))).toEqual(['mend', 'strike']);
    expect(unwrap(readLevel({ ...level, best_of: 3 }, catalog, 1)).best_of).toBe(3);
  });

  it('defaults global best_of and rounds cooldowns up', () => {
    const input = { ...game, tick_ms: 300, best_of: undefined };
    const result = unwrap(readCatalog({ ...data, game: input }));
    expect(result.game.best_of).toBe(5);
    expect(result.skills.strike.components[0]).toEqual({ key: 'ComponentCooldown', params: { ticks: 4 } });
  });

  it('distinguishes editor drafts from complete levels', () => {
    const { opponents, ...draft } = level;
    expect(unwrap(readDraft(draft, catalog))).toEqual(draft);
    expect(readLevel(draft, catalog, 1).ok).toBe(false);
    expect(readLevel({ ...draft, opponents: opponents.slice(1) }, catalog, 1).ok).toBe(false);
    expect(readLevel(level, catalog, 2).ok).toBe(false);
  });

  it.each([0, -1, 2, 1.1, Infinity, Number.MAX_SAFE_INTEGER + 2])('rejects best_of %s', best_of => {
    expect(readLevel({ ...level, best_of }, catalog, 1).ok).toBe(false);
    expect(readCatalog({ ...data, game: { ...game, best_of } }).ok).toBe(false);
  });

  it('maps the bleed marker and the shield profile to runtime components', () => {
    expect(catalog.skills.bleed.components).toEqual([{ key: 'TagBleedAttack', params: {} }]);
    expect(catalog.skills.energy_shield.components).toEqual([{
      key: 'ComponentStatModifier',
      params: { operation: 'Additive', modifiers: { ShieldMax: 40, ShieldRegenPerTick: 1, ShieldRechargeTicks: 50 } },
    }]);
    expect(effectiveStats(['energy_shield'], catalog)).toMatchObject({
      success: true, data: { ShieldMax: 40, ShieldRegenPerTick: 1, ShieldRechargeTicks: 50 },
    });
    expect(effectiveStats(['bleed'], catalog)).toMatchObject({ success: true, data: { BleedChance: 1 } });
    const bad = { components: [{ component_id: 'BleedAttack', params: { extra: true } }] };
    expect(readCatalog({ ...data, skills: { bad } }).ok).toBe(false);
  });

  it('ships every passive from the balance tables with the documented totals', () => {
    const tableA = ['iron_will', 'keen_edge', 'mighty', 'sharp_eye', 'executioner',
      'siphon', 'fury', 'rending', 'deep_wound', 'bastion', 'haste'];
    const tableB = ['berserk', 'assassin', 'heavy_hands', 'bloodletter', 'bulwark',
      'vampiric_pact', 'venom', 'juggernaut', 'glass_cannon', 'frenzy'];
    for (const id of [...tableA, ...tableB]) expect(catalog.skills[id], id).toBeDefined();
    expect(effectiveStats(['iron_will'], catalog)).toMatchObject({ success: true, data: { MaxHealth: 115 } });
    expect(effectiveStats(['keen_edge'], catalog)).toMatchObject({ success: true, data: { DamageMin: 9, DamageMax: 14 } });
    expect(effectiveStats(['berserk'], catalog)).toMatchObject({
      success: true, data: { DamageMultiplier: 1.2, BleedPercent: 0.15 },
    });
    expect(effectiveStats(['heavy_hands'], catalog)).toMatchObject({
      success: true, data: { DamageMin: 12, DamageMax: 16, BleedIntervalTicks: 10 },
    });
    const venom = effectiveStats(['venom'], catalog);
    expect(venom.success).toBe(true);
    if (venom.success) {
      expect(venom.data.BleedPercent).toBeCloseTo(0.45);
      expect(venom.data.BleedDurationTicks).toBe(20);
    }
    expect(effectiveStats(['glass_cannon'], catalog)).toMatchObject({
      success: true, data: { BonusDamage: 6, MaxHealth: 75 },
    });
    expect(effectiveStats(['haste'], catalog)).toMatchObject({ success: true, data: { CooldownMultiplier: 0.9 } });
    const assassin = effectiveStats(['assassin'], catalog);
    expect(assassin.success).toBe(true);
    if (assassin.success) {
      expect(assassin.data.CritChance).toBeCloseTo(0.24);
      expect(assassin.data.CritMultiplier).toBeCloseTo(1.125);
    }
  });

  it('rejects invalid manifest and pool entries', () => {
    for (const ids of [[1, 1], [0], [1.5], ['1']]) expect(readIndex(ids).ok).toBe(false);
    for (const entry of [level.nodes[0], { id: 'missing', x: 0, y: 0 }, { id: 'mend', x: 1, y: 2 }]) {
      expect(readLevel({ ...level, nodes: [...level.nodes, entry] }, catalog, 1).ok).toBe(false);
    }
  });

  it.each([
    { picks: [], path: '$.opponents[1]' },
    { picks: ['strike', 'strike'], path: '$.opponents[1][1]' },
    { picks: ['strike', 'unknown'], path: '$.opponents[1][1]' },
    { picks: ['strike', 'mend', 'drain'], path: '$.opponents[1][2]' },
    { picks: [42], path: '$.opponents[1][0]' },
  ])('reports $path for $picks', ({ picks, path }) => {
    expect(validateLoadout(picks, level, catalog).ok).toBe(false);
    const result = readLevel({ ...level, opponents: [['strike'], picks] }, catalog, 1);
    expect(result).toMatchObject({ ok: false, issues: [{ file: 'levels/level_1.json', path }] });
  });

  it('checks effect references on both skills and units', () => {
    expect(readCatalog({ ...data, skills: { strike: skills.strike }, effects: { restore: effects.restore } })).toMatchObject({
      ok: false, issues: [{ file: 'configs/skills.json', path: '$.strike.components[1].params.ids[0]' }],
    });
    const unit = { ...game.unit, effects: ['toString'] };
    expect(readCatalog({ ...data, game: { ...game, unit } }).ok).toBe(false);
  });

  it('rejects unsafe and incomplete blueprints', () => {
    for (const components of [
      ...['TagDestroyed', 'EventActivated', 'ComponentParentId', 'DamageEffect'].map(component_id =>
        [{ component_id, params: {} }]),
      [skills.strike.components[0]], [...skills.strike.components, skills.strike.components[0]],
      [{ component_id: 'StatModifier', params: { modifiers: { DamageMin: Infinity } } }],
    ]) {
      expect(readCatalog({ ...data, skills: { bad: { components } } }).ok).toBe(false);
    }
    const restore = { ...effects.restore, target: 'enemy' };
    expect(readCatalog({ ...data, effects: { ...effects, restore } }).ok).toBe(false);
  });

  it('rejects invalid limits, stat bounds, targets and unknown fields', () => {
    for (const patch of [{ tick_ms: 0 }, { max_ticks: 2.5 }, { extra: true }]) {
      expect(readCatalog({ ...data, game: { ...game, ...patch } }).ok).toBe(false);
    }
    for (const patch of [{ DamageMin: 13 }, { DamageMax: 1.5 }, { CritChance: 1.1 }, { CritMultiplier: 0 }]) {
      const unit = { ...game.unit, base_stats: { ...game.unit.base_stats, ...patch } };
      expect(readCatalog({ ...data, game: { ...game, unit } }).ok).toBe(false);
    }
    expect(readCatalog({ ...data, effects: { hit: { ...effects.hit, target: 'self' } } }).ok).toBe(false);
  });

  it('rounds a fractional maximum down and rejects impossible critical chances', () => {
    const passive = (modifiers: Record<string, number>) => ({
      components: [{ component_id: 'StatModifier', params: { modifiers } }],
    });
    const modified = unwrap(readCatalog({ ...data, skills: {
      strike: passive({ DamageMax: -0.1 }), drain: passive({ CritChance: 1 }),
    } }));
    expect(effectiveStats(['strike'], modified)).toMatchObject({ success: true, data: { DamageMax: 11 } });
    expect(validateLoadout(['strike', 'drain'], level, modified).ok).toBe(false);
  });

  it('applies additions before factors and rejects empty rounded ranges', () => {
    const passive = (DamageMin: number, operation = 'Additive') => ({
      components: [{ component_id: 'StatModifier', params: { operation, modifiers: { DamageMin } } }],
    });
    const modified = unwrap(readCatalog({ ...data, skills: {
      strike: passive(1.2, 'Multiplicative'), mend: passive(1.1), drain: passive(4.1),
    } }));
    expect(effectiveStats(['strike', 'mend'], modified)).toMatchObject({
      success: true, data: { DamageMin: 11 },
    });
    expect(validateLoadout(['strike', 'drain'], level, modified).ok).toBe(false);
  });
});

describe('browser adapter', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('fetches public paths and returns file-specific failures', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(Response.json(index))
      .mockResolvedValueOnce(Response.json(level)).mockResolvedValueOnce(new Response(null, { status: 404 }));
    vi.stubGlobal('fetch', fetch);
    expect(unwrap(await loadIndex())).toEqual(index);
    expect(unwrap(await loadLevel(1, catalog)).id).toBe(1);
    expect(fetch.mock.calls[1][0]).toBe('/levels/level_1.json');
    expect(await loadIndex()).toMatchObject({ ok: false, issues: [{ file: 'levels/index.json' }] });
  });

  it('loads all catalog files and propagates aborts', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json(game))
      .mockResolvedValueOnce(Response.json(skills)).mockResolvedValueOnce(Response.json(effects))
      .mockRejectedValueOnce(new Error('cancelled')));
    expect(unwrap(await loadCatalog())).toEqual(catalog);
    await expect(loadIndex(AbortSignal.abort())).rejects.toThrow('cancelled');
  });
});
