/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { getNode } from './constants';
import { EditorState } from '@tiptap/pm/state';
import { schema, builders } from 'prosemirror-test-builder';
import { Schema } from '@tiptap/pm/model';
import { InfoIconNodeSpec } from './infoIconNodeSpec';
describe('should work getNode function', () => {
  it('inside getNode func', () => {
    const before = 'hello';
    const after = ' world';
    const mySchema = new Schema({
      nodes: schema.spec.nodes.addToEnd('infoicon', InfoIconNodeSpec),
      marks: schema.spec.marks,
    });
    const info = {
      from: 0,
      to: 9,
      description: 'Test description',
      infoIcon: 'faIcon',
    };
    const { doc, p } = builders(mySchema, { p: { nodeType: 'paragraph' } });
    const newInfoIconNode = mySchema.node(mySchema.nodes.infoicon, info);
    const state = EditorState.create({
      doc: doc(p(before, newInfoIconNode, after)),
      schema: mySchema,
    });
    const dom = document.createElement('div');
    document.body.appendChild(dom);

    const { selection } = state;
    let { tr } = state;
    tr = tr.setSelection(selection);
    const res = getNode(1, 2, tr);
    expect(res.textContent).toEqual('hello world');
  });
});
