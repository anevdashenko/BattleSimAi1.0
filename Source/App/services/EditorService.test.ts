import { describe, expect, it, vi } from 'vitest';
import { readCatalog } from '@App/config/content/catalog';
import { EditorService, type Field } from '@App/services/EditorService';
import { ContentService } from '@App/services/ContentService';
import { LevelSelectionService } from '@App/services/LevelSelectionService';
import { ProgressService } from '@App/services/ProgressService';
import { MemoryStorage } from '@Infrastructure/storage/keyValueStorage';

function setup() {
  const skill = { components: [{ component_id: 'StatModifier', params: { modifiers: { BonusDamage: 1 } } }] };
  const result = readCatalog({
    game: { max_ticks: 1, tick_ms: 100, unit: { max_hp: 50, base_stats: { DamageMin: 1, DamageMax: 2 } } },
    skills: { a: skill, b: skill },
    effects: { hit: { target: 'enemy', components: [{ component_id: 'DamageEffect', params: {} }] } },
  });
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  const editor = new EditorService();
  editor.initialize(result.value, 13);
  const level = { ...editor.snapshot().draft, best_of: 5, opponents: [['a'], ['b']] };
  return { editor, level };
}

describe('level editor', () => {
  it('freezes the validated draft, preserves seed zero and estimates main series', () => {
    const { editor } = setup();
    editor.edit('seed', '0');
    editor.edit('migration', '25');
    editor.edit('islands', '2');
    editor.edit('generations', '2');
    expect(editor.check().estimate).toBe(112);
    const snapshot = editor.snapshot();
    expect(snapshot.masterSeed).toBe(0);
    expect(snapshot.migrationRate).toBe(0.25);
    expect(snapshot.draft.best_of).toBeUndefined();
    expect(Object.isFrozen(snapshot.draft.pool[0])).toBe(true);
    editor.edit('cost:a', '99');
    expect(snapshot.draft.pool[0].cost).toBe(40);
  });

  it.each<[Field, string]>([
    ['participants', '1'], ['budget', '1'], ['best', '2'], ['seed', '4294967296'], ['population', '1'],
    ['migration', '101'], ['islands', '0'], ['generations', ''], ['id', '0'], ['cost:a', '-2'],
  ])('reports errors on %s and blocks generation', (key, value) => {
    const { editor } = setup();
    editor.edit(key, value);
    expect(editor.check().errors.has(key)).toBe(true);
    expect(() => editor.snapshot()).toThrow();
  });

  it('invalidates previews on edits and ignores excluded prices', () => {
    const { editor, level } = setup();
    const preview = { type: 'success' as const, seed: 1, level, selected: [] };
    editor.preview = preview;
    editor.edit('cost:a', '');
    expect(editor.preview).toBeUndefined();
    editor.preview = preview;
    editor.toggle('a');
    expect(editor.preview).toBeUndefined();
    expect(editor.snapshot().draft.pool).toHaveLength(1);
    editor.toggle('b');
    expect(editor.check().input).toBeUndefined();
  });

  it('isolates first-place playtest results even when a normal level has the same ID', () => {
    const { editor, level } = setup();
    const storage = new MemoryStorage();
    const write = vi.spyOn(storage, 'setItem');
    const progress = new ProgressService(storage);
    const selection = new LevelSelectionService();
    selection.playtest(level, editor.catalog);
    expect(selection.content(new ContentService()).level).toBe(level);
    selection.recordResult(progress, level.id, 1);
    expect(write).not.toHaveBeenCalled();
    expect(progress.isCompleted(level.id)).toBe(false);
    selection.select(level.id);
    expect(selection.mode).toBe('normal');
    expect(() => selection.content(new ContentService())).toThrow();
    selection.recordResult(progress, level.id, 1);
    expect(progress.isCompleted(level.id)).toBe(true);
  });
});
