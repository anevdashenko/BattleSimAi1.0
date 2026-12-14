import { files, readCatalog, type Catalog } from './catalog';
import { levelFile, readIndex, readLevel } from './levels';
import type { Result } from './schema';

async function fetchJson(file: string, signal?: AbortSignal): Promise<Result<unknown>> {
  try {
    const response = await fetch(import.meta.env.BASE_URL + file, { signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return { ok: true, value: await response.json() };
  } catch (error) {
    if (signal?.aborted) throw error;
    return { ok: false, issues: [{ file, path: '$', message: String(error) }] };
  }
}

export async function loadCatalog(signal?: AbortSignal) {
  const [game, skills, effects] = await Promise.all([
    fetchJson(files.game, signal),
    fetchJson(files.skills, signal),
    fetchJson(files.effects, signal),
  ]);
  if (!game.ok) return game;
  if (!skills.ok) return skills;
  if (!effects.ok) return effects;
  return readCatalog({ game: game.value, skills: skills.value, effects: effects.value });
}

export async function loadIndex(signal?: AbortSignal) {
  const result = await fetchJson(files.index, signal);
  return result.ok ? readIndex(result.value) : result;
}

export async function loadLevel(id: number, catalog: Catalog, signal?: AbortSignal) {
  if (!Number.isSafeInteger(id) || id < 1) {
    return { ok: false as const, issues: [{ file: files.index, path: '$', message: 'Invalid level ID' }] };
  }
  const result = await fetchJson(levelFile(id), signal);
  return result.ok ? readLevel(result.value, catalog, id) : result;
}
