/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Node, Schema } from '@tiptap/pm/model';
import { clearHeading, clearMarks } from './clearMarks';
import { EditorState, TextSelection } from '@tiptap/pm/state';
import { doc, p } from 'prosemirror-test-builder';
import { Transform } from '@tiptap/pm/transform';
import { MARK_FONT_SIZE } from './MarkNames';
import { BLOCKQUOTE, HEADING, LIST_ITEM, PARAGRAPH } from './NodeNames';

import type { Mock } from 'vitest';
describe('clearMarks', () => {
  const mySchema = new Schema({
    nodes: {
      doc: {
        attrs: { lineSpacing: { default: 'test' } },
        content: 'block+',
      },
      paragraph: {
        attrs: { lineSpacing: { default: 'test' } },
        content: 'text*',
        group: 'block',
      },
      heading: {
        attrs: { lineSpacing: { default: 'test' } },
        content: 'text*',
        group: 'block',
        defining: true,
      },
      bullet_list: {
        content: 'list_item+',
        group: 'block',
      },
      list_item: {
        attrs: { lineSpacing: { default: 'test' } },
        content: 'paragraph',
        defining: true,
      },
      blockquote: {
        attrs: { lineSpacing: { default: 'test' } },
        content: 'block+',
        group: 'block',
      },
      text: {
        inline: true,
      },
    },
  });
  const dummyDoc = mySchema.node('doc', null, [
    mySchema.node('heading', { marks: [] }, [mySchema.text('Heading 1')]),
    mySchema.node('paragraph', { marks: [] }, [
      mySchema.text('This is a paragraph'),
    ]),
    mySchema.node('bullet_list', { marks: [] }, [
      mySchema.node('list_item', { marks: [] }, [
        mySchema.node('paragraph', { marks: [] }, [
          mySchema.text('List item 1'),
        ]),
      ]),
      mySchema.node('list_item', { marks: [] }, [
        mySchema.node('paragraph', { marks: [] }, [
          mySchema.text('List item 2'),
        ]),
      ]),
    ]),
    mySchema.node('blockquote', { marks: [] }, [
      mySchema.node('paragraph', { marks: [] }, [
        mySchema.text('This is a blockquote'),
      ]),
    ]),
  ]);
  it('should push nodes with specific marks into tasks array', () => {
    const tr = {
      doc: dummyDoc,
      selection: { from: 0, to: 1 },
    } as unknown as Transform;
    const clearmarks = clearMarks(tr, mySchema);
    expect(clearmarks).toBe(tr);
  });
  it('should push nodes with specific marks into tasks array (case 2)', () => {
    const mySchema = new Schema({
      nodes: {
        doc: { content: 'block+' },
        paragraph: {
          content: 'text*',
          group: 'block',
          attrs: { styleName: { default: null } },
          parseDOM: [
            {
              tag: 'p',
              getAttrs: (dom) => ({ styleName: dom.getAttribute('styleName') }),
            },
          ],
          toDOM: (node) => [
            'p',
            node.attrs.styleName ? { styleName: node.attrs.styleName } : {},
            0,
          ],
        },
        text: { group: 'inline' },
      },
      marks: {
        override: {
          parseDOM: [
            {
              tag: 'span',
              getAttrs: (dom) => ({
                class: dom.classList.contains('override') ? 'override' : null,
              }),
            },
          ],
          toDOM: () => ['span', { class: 'override' }],
        },
        strong: {
          parseDOM: [{ tag: 'strong' }],
          toDOM: () => ['strong'],
        },
        em: {
          parseDOM: [{ tag: 'em' }],
          toDOM: () => ['em'],
        },
        underline: {
          parseDOM: [{ tag: 'u' }],
          toDOM: () => ['u'],
        },
        strike: {
          parseDOM: [{ tag: 's' }],
          toDOM: () => ['s'],
        },
      },
    });

    // JSON structure representing a ProseMirror document
    const jsonDoc = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          attrs: { styleName: 'header1' },
          content: [
            {
              type: 'text',
              text: 'Text with overridden mark',
              marks: [{ type: 'strong' }],
            },
          ],
        },
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'Some emphasized text',
              marks: [{ type: 'em' }],
            },
          ],
        },
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'Underlined text',
              marks: [{ type: 'underline' }],
            },
          ],
        },
        {
          type: 'paragraph',
          attrs: { styleName: 'customStyle' },
          content: [
            {
              type: 'text',
              text: 'Styled paragraph with strike',
              marks: [{ type: 'strike' }],
            },
          ],
        },
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'Text with overridden mark',
              marks: [{ type: 'override' }],
            },
          ],
        },
      ],
    };
    const docNode = mySchema.nodeFromJSON(jsonDoc);
    const tr = {
      doc: docNode,
      selection: { from: 3, to: 4 },
      removeMark: () => {
        return {};
      },
    } as unknown as Transform;
    const clearmarks = clearMarks(tr, mySchema);
    expect(clearmarks).toBe(tr);
  });
  it('should push nodes with specific marks into tasks array (case 3)', () => {
    const mySchema = new Schema({
      nodes: {
        doc: { content: 'block+' },
        paragraph: {
          content: 'text*',
          group: 'block',
          attrs: { styleName: { default: null } },
          parseDOM: [
            {
              tag: 'p',
              getAttrs: (dom) => ({ styleName: dom.getAttribute('styleName') }),
            },
          ],
          toDOM: (node) => [
            'p',
            node.attrs.styleName ? { styleName: node.attrs.styleName } : {},
            0,
          ],
        },
        text: { group: 'inline' },
      },
      marks: {
        override: {
          parseDOM: [
            {
              tag: 'span',
              getAttrs: (dom) => ({
                class: dom.classList.contains('override') ? 'override' : null,
              }),
            },
          ],
          toDOM: () => ['span', { class: 'override' }],
        },
        strong: {
          parseDOM: [{ tag: 'strong' }],
          toDOM: () => ['strong'],
        },
        em: {
          parseDOM: [{ tag: 'em' }],
          toDOM: () => ['em'],
        },
        underline: {
          parseDOM: [{ tag: 'u' }],
          toDOM: () => ['u'],
        },
        strike: {
          parseDOM: [{ tag: 's' }],
          toDOM: () => ['s'],
        },
      },
    });

    // JSON structure representing a ProseMirror document
    const jsonDoc = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          attrs: { styleName: 'header1' },
          content: [
            {
              type: 'text',
              text: 'Text with overridden mark',
              marks: [{ type: 'strong' }],
            },
          ],
        },
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'Some emphasized text',
              marks: [{ type: 'em' }],
            },
          ],
        },
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'Underlined text',
              marks: [{ type: 'underline' }],
            },
          ],
        },
        {
          type: 'paragraph',
          attrs: { styleName: 'customStyle' },
          content: [
            {
              type: 'text',
              text: 'Styled paragraph with strike',
              marks: [{ type: 'strike' }],
            },
          ],
        },
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'Text with overridden mark',
              marks: [{ type: 'override' }],
            },
          ],
        },
      ],
    };

    // Create the document node from JSON
    const docNode = mySchema.nodeFromJSON(jsonDoc);
    const tr = {
      doc: docNode,
      selection: { from: 0, to: 20 },
      removeMark: () => {
        return {};
      },
    } as unknown as Transform;
    const clearmarks = clearMarks(tr, mySchema);
    expect(clearmarks).toBe(tr);
  });

  it('should return a transform when doc and selection are not present', () => {
    const schema1 = new Schema({
      nodes: {
        doc: { content: 'paragraph+' },
        paragraph: {
          content: 'text*',
          toDOM() {
            return ['p', 0];
          },
        },
        text: {},
      },
    });
    const tr = {} as unknown as Transform;
    const clearmarks = clearMarks(tr, schema1);
    expect(clearmarks).toBe(tr);
  });

  it('should return a transform', () => {
    const schema1 = new Schema({
      nodes: {
        doc: { content: 'paragraph+' },
        paragraph: {
          content: 'text*',
          toDOM() {
            return ['p', 0];
          },
        },
        text: {},
      },
    });
    const tr = {
      doc: {},
      selection: { from: 0, to: 1 },
    } as unknown as Transform;
    const clearmarks = clearMarks(tr, schema1);
    expect(clearmarks).toBe(tr);
  });

  describe('clearHeading', () => {
    it('should return the original transform if both selection and doc are null', () => {
      const schema1 = new Schema({
        nodes: {
          doc: { content: 'paragraph+' },
          paragraph: {
            content: 'text*',
            toDOM() {
              return ['p', 0];
            },
          },
          text: {},
        },
      });

      const tr = {} as unknown as Transform;
      const transformedTr = clearHeading(tr, schema1);
      expect(transformedTr).toBe(tr);
    });

    it('should return the original transform if selection is empty', () => {
      const schema1 = new Schema({
        nodes: {
          doc: { content: 'paragraph+' },
          paragraph: {
            content: 'text*',
            toDOM() {
              return ['p', 0];
            },
          },
          text: {},
        },
      });

      const state = EditorState.create({
        doc: doc(p('hello world')),
        schema: schema1,
      });
      const tr = state.tr;
      const transformedTr = clearHeading(tr, schema1);
      expect(transformedTr).toBe(tr);
    });

    it('should return the original transform if selection is not empty', () => {
      const schema1 = new Schema({
        nodes: {
          doc: { content: 'paragraph+' },
          paragraph: {
            content: 'text*',
            toDOM() {
              return ['p', 0];
            },
          },
          text: {},
        },
      });

      const state = EditorState.create({
        doc: doc(p('hello world')),
        schema: schema1,
      });
      const tr = state.tr;
      tr.setSelection(TextSelection.create(state.doc, 0, 5));
      const transformedTr = clearHeading(tr, schema1);

      expect(transformedTr).toBe(tr);
    });
    it('should push nodes of specified type into tasks array', () => {
      const tr = {
        doc: dummyDoc,
        selection: { from: 0, to: 1 },
        setNodeMarkup: () => {
          return { key: 'mockTransaction' };
        },
      } as unknown as Transform;
      const clearheading = clearHeading(tr, mySchema);
      expect(clearheading).toStrictEqual({ key: 'mockTransaction' });
    });

    it('should check the condition !tasks.length', () => {
      const tr = {
        doc: dummyDoc,
        selection: { from: 1, to: 2 },
      } as unknown as Transform;

      const sc = {
        marks: { 'mark-font-size': MARK_FONT_SIZE },
        nodes: {
          blockquote: BLOCKQUOTE,
          heading: HEADING,
          paragraph: PARAGRAPH,
          list_item: LIST_ITEM,
        },
      } as unknown as Schema;
      const clearmarks = clearMarks(tr, sc);
      expect(clearmarks).toBeTruthy();
    });

    it('should check the condition markTypesToRemove.has(mark.type) == false', () => {
      const mySchema = new Schema({
        nodes: {
          doc: {
            content: 'block+',
          },
          paragraph: {
            content: 'text*',
            group: 'block',
          },
          heading: {
            attrs: { level: { default: 1 } },
            content: 'text*',
            group: 'block',
            defining: true,
          },
          bullet_list: {
            content: 'list_item+',
            group: 'block',
          },
          list_item: {
            content: 'paragraph',
            defining: true,
          },
          blockquote: {
            content: 'block+',
            group: 'block',
          },
          text: {
            inline: true,
          },
        },
        marks: {
          strong: {},
          em: {},
        },
      });

      const docStructure = mySchema.node('doc', null, [
        mySchema.node('heading', { level: 1 }, [
          mySchema.text('Heading 1', [mySchema.marks.strong.create()]),
        ]),
        mySchema.node('paragraph', null, [
          mySchema.text('This is a paragraph', [mySchema.marks.em.create()]),
        ]),
        mySchema.node('bullet_list', null, [
          mySchema.node('list_item', null, [
            mySchema.node('paragraph', null, [
              mySchema.text('List item 1', [
                mySchema.marks.strong.create(),
                mySchema.marks.em.create(),
              ]),
            ]),
          ]),
          mySchema.node('list_item', null, [
            mySchema.node('paragraph', null, [mySchema.text('List item 2')]),
          ]),
        ]),
        mySchema.node('blockquote', null, [
          mySchema.node('paragraph', null, [
            mySchema.text('This is a blockquote', [
              mySchema.marks.strong.create(),
            ]),
          ]),
        ]),
      ]);

      const tr = {
        doc: docStructure,
        selection: { from: 1, to: 2 },
      } as unknown as Transform;

      const sc = {
        marks: {
          'mark-font-size': MARK_FONT_SIZE,
          strong: 'strong',
          em: 'em',
        },
        nodes: {
          blockquote: BLOCKQUOTE,
          heading: HEADING,
          paragraph: PARAGRAPH,
          list_item: LIST_ITEM,
        },
      } as unknown as Schema;
      const clearmarks = clearMarks(tr, sc);
      expect(clearmarks).toBeTruthy();
    });
  });

  it('clearMarks: clears marks across styled paragraphs in a multi-paragraph selection', () => {
    const mySchema2 = new Schema({
      nodes: {
        doc: { content: 'block+' },
        paragraph: {
          content: 'text*',
          group: 'block',
          attrs: { styleName: { default: null } },
          toDOM: () => ['p', 0],
        },
        text: { group: 'inline' },
      },
      marks: {
        combinedStyle: {
          attrs: {
            bold: { default: null },
            italic: { default: null },
            underline: { default: null },
            strike: { default: null },
          },
          toDOM: () => ['span', 0],
        },
      },
    });

    const doc1 = mySchema2.node('doc', null, [
      mySchema2.node('paragraph', { styleName: 'header1' }, [
        mySchema2.text('Hello', [
          mySchema2.marks.combinedStyle.create({ bold: true }),
        ]),
      ]),
      mySchema2.node('paragraph', { styleName: 'header2' }, [
        mySchema2.text('World', [
          mySchema2.marks.combinedStyle.create({ bold: true }),
        ]),
      ]),
    ]);

    const state = EditorState.create({ doc: doc1 });
    const sel = TextSelection.create(doc1, 1, doc1.content.size - 1);
    const tr = state.tr;
    tr.setSelection(sel);

    const result = clearMarks(tr, mySchema2);
    // User marks are stripped; the paragraph style names are untouched —
    // the style re-renders from `styleName`.
    result.doc.forEach((node) => {
      expect(node.attrs.styleName).not.toBeNull();
      node.forEach((child) => expect(child.marks).toHaveLength(0));
    });
  });

  it('clearMarks: should remove combinedStyle marks in the selection', () => {
    const mySchema2 = new Schema({
      nodes: {
        doc: { content: 'block+' },
        paragraph: {
          content: 'text*',
          group: 'block',
          attrs: { styleName: { default: null } },
          toDOM: () => ['p', 0],
        },
        text: { group: 'inline' },
      },
      marks: {
        combinedStyle: {
          attrs: {
            bold: { default: null },
            italic: { default: null },
            underline: { default: null },
            strike: { default: null },
          },
          toDOM: () => ['span', 0],
        },
      },
    });

    const doc1 = mySchema2.node('doc', null, [
      mySchema2.node('paragraph', { styleName: null }, [
        mySchema2.text('Hello', [
          mySchema2.marks.combinedStyle.create({ bold: true }),
        ]),
      ]),
    ]);

    const removeMarkCalls: unknown[] = [];
    const fakeTr = {
      doc: doc1,
      selection: { empty: false, from: 0, to: doc1.content.size },
      removeMark: (...args: unknown[]) => {
        removeMarkCalls.push(args);
        return fakeTr;
      },
      addMark: (..._args: unknown[]) => {
        return fakeTr;
      },
    } as unknown as Transform;

    clearMarks(fakeTr, mySchema2);
    expect(removeMarkCalls.length).toBeGreaterThan(0);
  });

  it('clearMarks: should return early when selection is empty', () => {
    const fakeNodesBetween = vi.fn();
    const tr = {
      doc: { nodesBetween: fakeNodesBetween },
      selection: { empty: true, from: 1, to: 1 },
    } as unknown as Transform;

    const schema = {
      marks: {
        strong: { create: vi.fn(() => ({})) },
      },
    } as unknown as Schema;

    const result = clearMarks(tr, schema);
    expect(result).toBe(tr);
    expect(fakeNodesBetween).not.toHaveBeenCalled();
  });

  it('clearMarks: should reset indent and align attrs to style defaults', () => {
    const nodeWithOverrides = {
      attrs: {
        styleName: 'None',
        indent: 2,
        align: 'center',
      },
      marks: [],
      nodeSize: 5,
      type: { name: 'paragraph' },
    } as unknown as Node;

    const fakeDoc = {
      nodesBetween: vi.fn((_from, _to, callback) => {
        callback(nodeWithOverrides, 1);
        return true;
      }),
    };

    const schema = {
      marks: {
        combinedStyle: {
          create: vi.fn(() => ({})),
          name: 'combinedStyle',
        },
      },
    } as unknown as Schema;

    const fakeTr = {
      doc: fakeDoc,
      selection: { empty: false, from: 1, to: 2 },
      removeMark: vi.fn(() => fakeTr),
      addMark: vi.fn(() => fakeTr),
      setNodeMarkup: vi.fn(() => fakeTr),
    } as unknown as Transform;

    clearMarks(fakeTr, schema);

    expect(fakeTr.setNodeMarkup).toHaveBeenCalledTimes(1);
    const call = (fakeTr.setNodeMarkup as Mock).mock.calls[0];
    const updatedAttrs = call[2];

    // Plain attrs are cleared to null so style inheritance resumes.
    expect(updatedAttrs.indent).toBeNull();
    expect(updatedAttrs.align).toBeNull();
  });

  it('clearMarks: should not reset attrs when indent and align are already defaults', () => {
    const nodeAtDefaults = {
      attrs: {
        styleName: 'None',
        indent: '0',
        align: 'left',
      },
      marks: [],
      nodeSize: 5,
      type: { name: 'paragraph' },
    } as unknown as Node;

    const fakeDoc = {
      nodesBetween: vi.fn((_from, _to, callback) => {
        callback(nodeAtDefaults, 1);
        return true;
      }),
    };

    const schema = {
      marks: {
        combinedStyle: {
          create: vi.fn(() => ({})),
          name: 'combinedStyle',
        },
      },
    } as unknown as Schema;

    const fakeTr = {
      doc: fakeDoc,
      selection: { empty: false, from: 1, to: 2 },
      removeMark: vi.fn(() => fakeTr),
      addMark: vi.fn(() => fakeTr),
      setNodeMarkup: vi.fn(() => fakeTr),
    } as unknown as Transform;

    clearMarks(fakeTr, schema);
    expect(fakeTr.setNodeMarkup).not.toHaveBeenCalled();
  });
});
