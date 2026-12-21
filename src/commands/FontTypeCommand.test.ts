/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Schema } from '@tiptap/pm/model';
import { EditorState, NodeSelection, TextSelection } from '@tiptap/pm/state';
import { FontTypeCommand } from './FontTypeCommand';
import { FontTypeMarkSpec } from '../licit/specs/fontTypeMarkSpec';
import { MARK_FONT_TYPE } from './MarkNames';

function createSchema(includeFontMark = true) {
  return new Schema({
    nodes: {
      doc: { content: 'paragraph+' },
      paragraph: {
        content: 'inline*',
        group: 'block',
        parseDOM: [{ tag: 'p' }],
        toDOM: () => ['p', 0],
      },
      image: {
        inline: true,
        group: 'inline',
        atom: true,
        selectable: true,
        toDOM: () => ['img'],
        parseDOM: [{ tag: 'img' }],
      },
      text: { inline: true, group: 'inline' },
    },
    marks: includeFontMark ? { [MARK_FONT_TYPE]: FontTypeMarkSpec } : {},
  });
}

function createState(selection?: 'cursor' | 'range' | 'atom') {
  const schema = createSchema();
  const text = schema.text('hello');
  const paragraph =
    selection === 'atom'
      ? schema.nodes.paragraph.create(null, schema.nodes.image.create())
      : schema.nodes.paragraph.create(null, text);
  const doc = schema.nodes.doc.create(null, paragraph);
  let pmSelection = TextSelection.create(doc, 1);
  if (selection === 'range') {
    pmSelection = TextSelection.create(doc, 1, 6);
  } else if (selection === 'atom') {
    pmSelection = NodeSelection.create(doc, 1);
  }
  return EditorState.create({ schema, doc, selection: pmSelection });
}

describe('FontTypeCommand', () => {
  it('creates a font-preview label only when a font name is supplied', () => {
    const named = new FontTypeCommand('Georgia');
    const unnamed = new FontTypeCommand('');

    expect(named._label?.textContent).toBe('Georgia');
    expect(named._label?.style.fontFamily).toBe('Georgia');
    expect(unnamed._label).toBeNull();
  });

  it('renders the active font label and returns null without state', () => {
    const command = new FontTypeCommand('Georgia');
    const state = createState('cursor');

    expect(command.renderLabel()).toBeNull();
    expect(command.renderLabel(state)).toBe('Arial');
  });

  it('is disabled when the schema has no font-type mark', () => {
    const schema = createSchema(false);
    const state = EditorState.create({ schema });
    const command = new FontTypeCommand('Georgia');

    expect(command.isEnabled(state)).toBe(false);
    expect(command.execute(state, vi.fn())).toBe(false);
  });

  it('is disabled for a selected atomic leaf node', () => {
    const command = new FontTypeCommand('Georgia');

    expect(command.isEnabled(createState('atom'))).toBe(false);
  });

  it('is enabled for normal text selections and cursor positions', () => {
    const command = new FontTypeCommand('Georgia');

    expect(command.isEnabled(createState('cursor'))).toBe(true);
    expect(command.isEnabled(createState('range'))).toBe(true);
  });

  it('stores the font mark at an empty cursor and dispatches the transaction', () => {
    const command = new FontTypeCommand('Georgia');
    const state = createState('cursor');
    const dispatch = vi.fn();

    expect(command.execute(state, dispatch)).toBe(true);
    expect(dispatch).toHaveBeenCalledTimes(1);
    const tr = dispatch.mock.calls[0][0];
    expect(tr.storedMarks?.some((mark) => mark.type.name === MARK_FONT_TYPE)).toBe(
      true
    );
  });

  it('applies the font mark across a non-empty selection without requiring dispatch', () => {
    const command = new FontTypeCommand('Georgia');
    const state = createState('range');
    const dispatch = vi.fn();

    expect(command.execute(state, dispatch)).toBe(true);
    const tr = dispatch.mock.calls[0][0];
    expect(tr.doc.rangeHasMark(1, 6, state.schema.marks[MARK_FONT_TYPE])).toBe(
      true
    );

    expect(command.execute(state)).toBe(true);
  });

  it('returns false when applying the command makes no change', () => {
    const command = new FontTypeCommand('');
    const state = createState('range');
    const dispatch = vi.fn();

    expect(command.execute(state, dispatch)).toBe(false);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('executes custom style paths using the requested range', () => {
    const command = new FontTypeCommand('Georgia');
    const state = createState('range');

    for (const execute of [
      command.executeCustom,
      command.executeCustomStyleForTable,
    ]) {
      const tr = execute(state, state.tr, 1, 6);
      expect(tr.selection.from).toBe(1);
      expect(tr.selection.to).toBe(6);
    }
  });

  it('implements the remaining UICommand contract', async () => {
    const command = new FontTypeCommand('Georgia');
    const state = createState('cursor');

    await expect(command.waitForUserInput(state)).resolves.toBeUndefined();
    expect(command.executeWithUserInput(state)).toBe(false);
    expect(command.cancel()).toBeNull();
  });

  it('reports active only for the matching font name', () => {
    const command = new FontTypeCommand('Arial');
    const inactive = new FontTypeCommand('Georgia');
    const unnamed = new FontTypeCommand('');
    const state = createState('cursor');

    expect(command.isActive(state)).toBe(true);
    expect(inactive.isActive(state)).toBe(false);
    expect(command.isActive()).toBe(false);
    expect(unnamed.isActive(state)).toBe(false);
  });
});
