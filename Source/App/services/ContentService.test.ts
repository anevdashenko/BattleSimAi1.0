import { afterEach, expect, it, vi } from 'vitest';
import game from '../../../Assets/configs/game_config.json';
import skills from '../../../Assets/configs/skills.json';
import effects from '../../../Assets/configs/effects.json';
import ids from '../../../Assets/levels/index.json';
import { readCatalog } from '@App/config/content/catalog';
import { genomeKey } from '@App/generator/population';
import { builds, readLevel } from '@App/config/content/levels';
import { ContentService } from '@App/services/ContentService';

const levels = import.meta.glob('../../../Assets/levels/level_*.json', { eager: true, import: 'default' });

afterEach(() => vi.unstubAllGlobals());

it('validates every shipped level against the catalog and manifest', () => {
  const catalog = readCatalog({ game, skills, effects });
  if (!catalog.ok) throw new Error(JSON.stringify(catalog.issues));
  for (const id of ids) {
    const raw = levels[`../../../Assets/levels/level_${id}.json`];
    const result = readLevel(raw, catalog.value, id);
    if (!result.ok) throw new Error(JSON.stringify(result.issues));
    const level = result.value;
    const legal = builds(level, catalog.value);
    const firstPass = level.opponents.slice(0, legal.length);
    expect(new Set(firstPass.map(genomeKey)).size).toBe(firstPass.length);
    expect(firstPass.map(ids => ids.length)).toEqual(
      legal.map(ids => ids.length).sort((a, b) => b - a).slice(0, firstPass.length));
    for (const [i, opponent] of level.opponents.entries()) {
      expect(genomeKey(opponent)).toBe(genomeKey(firstPass[i % firstPass.length]));
    }
  }
});

it('keeps an invalid selection out of the cache and allows retry', async () => {
  const service = new ContentService();
  const signal = new AbortController().signal;
  const fetch = vi.fn();
  for (const data of [{}, levels['../../../Assets/levels/level_1.json']]) {
    for (const item of [game, skills, effects, data]) fetch.mockResolvedValueOnce(Response.json(item));
  }
  vi.stubGlobal('fetch', fetch);
  expect((await service.load(1, signal)).ok).toBe(false);
  expect(() => service.get(1)).toThrow();
  expect((await service.load(1, signal)).ok).toBe(true);
  expect(service.get(1).level.id).toBe(1);
  expect(() => service.get(2)).toThrow();
});
