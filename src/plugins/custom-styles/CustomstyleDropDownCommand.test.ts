/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Schema } from '@tiptap/pm/model';
import { EditorState, TextSelection } from '@tiptap/pm/state';
import { CustomstyleDropDownCommand } from './CustomstyleDropDownCommand';
import { CustomstylePlugin } from './index';

function makeTableEditorState(): EditorState {
  const schema = new Schema({
    nodes: {
      doc: { content: 'table+' },
      table: { content: 'table_row+', group: 'block' },
      table_row: { content: 'table_cell+' },
      table_cell: { content: 'paragraph+' },
      paragraph: { content: 'text*', group: 'block' },
      text: {},
    },
  });
  const doc = schema.node('doc', null, [
    schema.node('table', null, [
      schema.node('table_row', null, [
        schema.node('table_cell', null, [
          schema.node('paragraph', null, schema.text('cell body')),
        ]),
      ]),
    ]),
  ]);
  const state = EditorState.create({
    schema,
    doc,
    plugins: [new CustomstylePlugin()],
  });
  return state.apply(
    state.tr.setSelection(TextSelection.create(state.doc, 4))
  );
}

describe('CustomstyleDropDownCommand table-cell availability', () => {
  it('does not lock paragraphs inside table cells out of custom styles', () => {
    const editorState = makeTableEditorState();
    const command = new CustomstyleDropDownCommand({
      dispatch: vi.fn(),
      editorState,
    });

    expect(command.hasCustomStyleState).toBe(true);
    expect(command.disabled).toBe(false);
  });
});
