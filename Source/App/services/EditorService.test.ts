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
    skills: { strike: skill, a: skill, b: skill },
    effects: { hit: { target: 'enemy', components: [{ component_id: 'DamageEffect', params: {} }] } },
  });
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  const editor = new EditorService();
  editor.initialize(result.value, 13);
  editor.generateTree();
  const level = { ...editor.snapshot().draft, best_of: 5, opponents: [['strike', 'a'], ['strike', 'b']] };
  return { editor, level };
}

describe('level editor', () => {
  it('freezes the validated draft, preserves seed zero and estimates main series', () => {
    const { editor } = setup();
    editor.edit('seed', '0');
    editor.generateTree();
    editor.edit('migration', '25');
    editor.edit('islands', '2');
    editor.edit('generations', '2');
    expect(editor.check().estimate).toBe(118);
    const snapshot = editor.snapshot();
    expect(snapshot.masterSeed).toBe(0);
    expect(snapshot.migrationRate).toBe(0.25);
    expect(snapshot.draft.best_of).toBeUndefined();
    expect(Object.isFrozen(snapshot.draft.nodes[0])).toBe(true);
    editor.edit('gap', '99');
    expect(snapshot.draft.nodes[0].id).toBe('strike');
  });

  it.each<[Field, string]>([
    ['participants', '1'], ['points', '0'], ['best', '2'], ['seed', '4294967296'], ['population', '1'],
    ['migration', '101'], ['islands', '0'], ['generations', ''], ['id', '0'], ['gap', '-2'],
  ])('reports errors on %s and blocks generation', (key, value) => {
    const { editor } = setup();
    editor.edit(key, value);
    expect(editor.check().errors.has(key)).toBe(true);
    expect(() => editor.snapshot()).toThrow();
  });

  it('invalidates previews on edits and requires regeneration after toggling skills', () => {
    const { editor, level } = setup();
    const preview = { type: 'success' as const, seed: 1, level, selected: [] };
    editor.preview = preview;
    editor.edit('gap', '200');
    expect(editor.preview).toBeUndefined();
    editor.preview = preview;
    editor.toggle('a');
    expect(editor.preview).toBeUndefined();
    expect(editor.check().input).toBeUndefined();
    editor.generateTree();
    expect(editor.snapshot().draft.nodes).toHaveLength(2);
    editor.toggle('b');
    expect(editor.check().input).toBeUndefined();
  });

  it('recommends layout values that fit the enabled skill count', () => {
    const { editor } = setup();
    editor.edit('points', '1');
    editor.edit('radius', '160');
    editor.edit('degree', '1');
    editor.recommend();
    expect(editor.check().input).toBeUndefined();
    expect(editor.notice).toBe('Recommended for 3 skills (points 2, gap 168)');
    expect(editor.value('points')).toBe('2');
    expect(editor.value('degree')).toBe('4');
    expect(Number(editor.value('radius'))).toBe(238);
    const check = editor.generateTree();
    expect(check.errors.size).toBe(0);
    expect(check.input).toBeDefined();
  });

  it('retains the graph across bot settings and discards it on layout edits', () => {
    const { editor } = setup();
    const original = editor.tree;
    editor.toggle('strike');
    expect(editor.includes('strike')).toBe(true);
    editor.edit('participants', '6');
    editor.edit('generations', '3');
    expect(editor.snapshot().draft.nodes).toEqual(original?.nodes);
    editor.edit('radius', '300');
    expect(editor.check().input).toBeUndefined();
    expect(editor.generateTree().input).toBeDefined();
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
