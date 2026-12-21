/**
 * @license MIT
 * @copyright Copyright 2025 Modus Operandi Inc. All Rights Reserved.
 */

import { schema, builders } from 'prosemirror-test-builder';
import { EditorState } from '@tiptap/pm/state';
import { EditorView } from '@tiptap/pm/view';
import { Schema } from '@tiptap/pm/model';
import { GlossaryView } from './glossaryView';
import { GlossaryNodeSpec } from './glossaryNodeSpec';

describe('Glossary Plugin Extended', () => {
  const glossary = {
    from: 0,
    to: 9,
    type: 1,
    id: 1,
    description: 'Test description',
    term: 'term',
  };

  const mySchema = new Schema({
    nodes: schema.spec.nodes.addToEnd('glossary', GlossaryNodeSpec),
    marks: schema.spec.marks,
  });
  const newGlossaryNode = mySchema.node(mySchema.nodes.glossary, glossary);
  const { doc, p } = builders(mySchema, { p: { nodeType: 'paragraph' } });
  let gView: GlossaryView;
  beforeEach(() => {
    const before = 'hello';
    const after = ' world';

    const state = EditorState.create({
      doc: doc(p(before, newGlossaryNode, after)),
      schema: mySchema,
    });
    const dom = document.createElement('div');
    document.body.appendChild(dom);
    const view = new EditorView(
      { mount: dom },
      {
        state: state,
      }
    );
    gView = new GlossaryView(view.state.doc.nodeAt(6), view);
  });

  it('should require toDom defined', () => {
    expect(gView.ignoreMutation()).toBeTruthy();
  });

  it('should ignore mutations', () => {
    expect(() => new GlossaryView(null!, null!)).toThrow();
  });

  it('update should return true', () => {
    const before = 'hello';
    const after = ' world';

    const state = EditorState.create({
      doc: doc(p(before, newGlossaryNode, after)),
      schema: mySchema,
    });
    const dom = document.createElement('div');
    document.body.appendChild(dom);
    const view = new EditorView(
      { mount: dom },
      {
        state: state,
      }
    );
    const gView = new GlossaryView(view.state.doc.nodeAt(6), view);

    gView['node'].sameMarkup(gView['node']);
    expect(gView.update(gView['node'])).toBe(true);
  });

  it('should return false when node markup is the same', () => {
    const before = 'hello';
    const after = ' world';

    const state = EditorState.create({
      doc: doc(p(before, newGlossaryNode, after)),
      schema: mySchema,
    });
    const dom = document.createElement('div');
    document.body.appendChild(dom);
    const view = new EditorView(
      { mount: dom },
      {
        state: state,
      }
    );
    gView = new GlossaryView(view.state.doc.nodeAt(6), view);
    const node = view.state.doc.nodeAt(0);
    expect(gView.update(node)).toBe(false);
  });

  it('stopEvent should return false', () => {
    expect(gView.stopEvent(null!)).toBe(false);
  });
});
