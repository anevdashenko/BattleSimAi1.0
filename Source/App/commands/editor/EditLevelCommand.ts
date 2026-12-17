import { EditorKey, EditorRequestsKey, SceneServiceKey } from '@App/commands/contextKeys';
import { describeSkill } from '@App/config/content/describeSkill';
import { levelFile } from '@App/config/content/levels';
import { fields, type Field } from '@App/services/EditorService';
import { buildEditor } from '@App/view/ui/editor';
import { onButtonClick, setButtonEnabled } from '@App/view/ui/textButton';
import { Command } from '@Infrastructure/command';

export class EditLevelCommand extends Command {
  protected async execute(): Promise<void> {
    const editor = this.context.get(EditorKey);
    const scene = this.context.get(SceneServiceKey).currentScene!;
    const skills = Object.keys(editor.catalog.skills);
    const ui = buildEditor(scene, Object.entries(fields), skills,
      id => describeSkill(id, editor.catalog));
    this.addDisposer(ui.destroy);
    ui.area.setScrollY(editor.scroll);
    this.addDisposer(() => { editor.scroll = ui.area.scrollY; });
    const inputs = new Map<Field, typeof ui.fields[number]>();
    Object.keys(fields).forEach((key, i) => inputs.set(key as Field, ui.fields[i]));
    let focus: Field | undefined;
    let replace = false;
    const render = () => {
      const { errors, estimate, input, layoutError } = editor.check();
      ui.subtitle.setText(errors.has('id') ? 'Choose a level ID' : levelFile(Number(editor.value('id'))));
      for (const [key, { button, error }] of inputs) {
        const hint = key === 'best' ? 'Auto ' + editor.catalog.game.best_of : key === 'seed' ? 'Random' : '-';
        button.label.setText(editor.value(key) || hint).setScale(1);
        if (button.label.width > 174) button.label.setScale(174 / button.label.width);
        button.bg.setStrokeStyle(3, errors.has(key) ? 0xff8877 : focus === key ? 0xffce65 : 0x5173a1);
        error.setText(errors.get(key) ?? '').setScale(1);
        if (error.width > 204) error.setScale(204 / error.width);
      }
      skills.forEach((id, i) => {
        const { toggle, status } = ui.rows[i];
        const on = editor.includes(id);
        const base = id === 'strike' ? 0x1d4f7c : on ? 0x12665c : 0x263855;
        toggle.bg.setData('baseColor', base).setFillStyle(base);
        status.setText(id === 'strike' ? 'BASE' : on ? 'ON' : 'OFF');
        status.setColor(id === 'strike' ? '#9fd0ff' : on ? '#7dffb2' : '#8fa3c0');
      });
      ui.note.setText(layoutError || editor.notice || (focus ? 'Type digits   /   Tab next   /   Enter done' :
        'Click a value to edit   /   Hover a field or a cube for details'));
      ui.estimate.setText(estimate === undefined ? (errors.size ? 'Check highlighted fields' : 'Generate a tree first') : estimate + ' main series before playoffs');
      setButtonEnabled(ui.generate, !errors.size);
      setButtonEnabled(ui.review, !!input);
    };
    const activate = (key?: Field) => {
      focus = key;
      replace = true;
      if (key) {
        const { y } = inputs.get(key)!;
        ui.area.setScrollY(Math.min(y - 60, Math.max(ui.area.scrollY, y + 60 - ui.area.viewHeight)));
      }
      render();
    };
    for (const [key, field] of inputs) {
      this.addDisposer(onButtonClick(field.button, () => { if (ui.area.isTap()) activate(key); }));
    }
    skills.forEach((id, i) => this.addDisposer(onButtonClick(ui.rows[i].toggle, () => {
      if (!ui.area.isTap()) return;
      editor.toggle(id);
      activate();
    })));
    const keyboard = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === 'Tab') {
        event.preventDefault();
        const keys = [...inputs.keys()].filter(k => inputs.get(k)!.button.bg.input!.enabled);
        const i = focus ? keys.indexOf(focus) : event.shiftKey ? 0 : -1;
        activate(keys[(i + (event.shiftKey ? -1 : 1) + keys.length) % keys.length]);
        return;
      }
      if (!focus) return;
      if (event.key === 'Enter' || event.key === 'Escape') return activate();
      const old = editor.value(focus);
      let value: string;
      if (/^[0-9]$/.test(event.key)) value = (replace ? '' : old) + event.key;
      else if (event.key === 'Backspace') value = old.slice(0, -1);
      else if (event.key === 'Delete') value = '';
      else return;
      event.preventDefault();
      replace = false;
      editor.edit(focus, value.slice(0, 16));
      render();
    };
    window.addEventListener('keydown', keyboard);
    this.addDisposer(() => window.removeEventListener('keydown', keyboard));
    render();
    this.addDisposer(onButtonClick(ui.recommend, () => {
      editor.recommend();
      activate();
    }));
    this.addDisposer(onButtonClick(ui.generate, () => {
      if (editor.generateTree().input) this.context.get(EditorRequestsKey).request('Tree');
      else activate();
    }));
    await this.waitFor<void>(resolve => onButtonClick(ui.review, resolve));
    this.context.get(EditorRequestsKey).request('Tree');
  }
}
