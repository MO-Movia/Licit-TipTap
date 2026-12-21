/**
 * @license MIT
 * @copyright Copyright 2025 Modus Operandi Inc. All Rights Reserved.
 */

import { Schema } from '@tiptap/pm/model';
import { EditorState } from '@tiptap/pm/state';
import { EditorView } from '@tiptap/pm/view';
import { insertReference } from './Commands';
import { REFERENCE, ReferenceNodeSpec } from './ReferenceNodeSpec';

function createSchema(): Schema {
  return new Schema({
    nodes: {
      doc: { content: 'block+' },
      paragraph: { group: 'block', content: 'text*' },
      notes: { group: 'block', content: 'paragraph+' },
      text: {},
      [REFERENCE]: ReferenceNodeSpec,
    },
  });
}

describe('Dropdown', () => {
  it('should call insert functions', () => {
    const schema = createSchema();
    const state = EditorState.create({
      schema,
      doc: schema.node('doc', null, [
        schema.node('paragraph', null, [schema.text('x')]),
      ]),
    });
    const dispatch = vi.fn();
    const view = { dispatch, state } as unknown as EditorView;
    insertReference(view, '', '', '', '');
    expect(dispatch).toHaveBeenCalled();
    const tr = dispatch.mock.calls[0][0];
    let inserted = false;
    tr.doc.descendants((node) => {
      inserted = inserted || node.type.name === REFERENCE;
    });
    expect(inserted).toBe(true);
  });

  it('does not insert a reference where the parent cannot hold it', () => {
    const schema = createSchema();
    const state = EditorState.create({
      schema,
      doc: schema.node('doc', null, [
        schema.node('notes', null, [
          schema.node('paragraph', null, [schema.text('x')]),
        ]),
      ]),
    });
    const dispatch = vi.fn();
    const view = { dispatch, state } as unknown as EditorView;
    insertReference(view, '', '', '', '');
    expect(dispatch).not.toHaveBeenCalled();
  });
});
