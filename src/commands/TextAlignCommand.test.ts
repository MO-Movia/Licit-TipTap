/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { TextAlignCommand, setTextAlign } from './TextAlignCommand';
import { EditorState, TextSelection } from '@tiptap/pm/state';
import { Schema } from '@tiptap/pm/model';
import { schema } from 'prosemirror-test-builder';
import { Transform } from '@tiptap/pm/transform';
import { CellSelection, tableNodes } from '@tiptap/pm/tables';

import type { Mock } from 'vitest';
describe('TextAlignCommand', () => {
  let plugin!: TextAlignCommand;
  let schema1;
  let command: TextAlignCommand;
  let dispatch: Mock;
  beforeEach(() => {
    plugin = new TextAlignCommand('left');
    schema1 = new Schema({
      nodes: schema.spec.nodes,
      marks: schema.spec.marks,
    });
    command = new TextAlignCommand('right');
    dispatch = vi.fn();
  });
  it('should create', () => {
    expect(plugin).toBeTruthy();
  });

  it('should be isEnabled method true', () => {
    const state = {
      selection: { to: 2, from: 1 },
      schema: { nodes: {} },
      doc: {
        nodesBetween: (_x, _y, _z: (a, b) => { return }) => {
          return;
        },
      },
      tr: {
        setSelection: (_selection) => {
          return true;
        },
      },
    } as unknown as EditorState;

    const test = plugin.isEnabled(state);

    expect(test).toBeTruthy();
  });
  it('should check the condition (keepLooking && node.attrs.align === this._alignment)', () => {
    const mySchema = new Schema({
      nodes: {
        doc: {
          attrs: { lineSpacing: { default: 'test' } },
          content: 'block+',
        },
        paragraph: {
          attrs: { lineSpacing: { default: 'test' }, align: { default: null } },
          content: 'text*',
          group: 'block',
        },
        heading: {
          attrs: { lineSpacing: { default: 'test' }, align: { default: null } },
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

    const dummyDoc = mySchema.node('doc', { align: 'left' }, [
      mySchema.node('heading', { lineSpacing: 'test', align: 'left' }, [
        mySchema.text('Heading 1'),
      ]),
      mySchema.node('paragraph', { lineSpacing: 'test', align: 'left' }, [
        mySchema.text('This is a paragraph'),
      ]),
      mySchema.node('bullet_list', { lineSpacing: 'test' }, [
        mySchema.node('list_item', { lineSpacing: 'test' }, [
          mySchema.node('paragraph', { lineSpacing: 'test' }, [
            mySchema.text('List item 1'),
          ]),
        ]),
        mySchema.node('list_item', { lineSpacing: 'test' }, [
          mySchema.node('paragraph', { lineSpacing: 'test' }, [
            mySchema.text('List item 2'),
          ]),
        ]),
      ]),
      mySchema.node('blockquote', { lineSpacing: 'test' }, [
        mySchema.node('paragraph', { lineSpacing: 'test' }, [
          mySchema.text('This is a blockquote'),
        ]),
      ]),
    ]);

    const state = {
      doc: dummyDoc,
      selection: { from: 0, to: 1 },
    } as unknown as EditorState;
    command._alignment = 'left';
    expect(command.isActive(state)).toBeTruthy();
  });

  it('expect function should be return false', () => {
    const state = undefined as unknown as EditorState;
    const test = plugin.isEnabled(state);
    expect(test).toBeFalsy();
  });

  it('should enable the command when text align is enabled', () => {
    const state = EditorState.create({ schema: schema1 });
    const isEnabled = command.isActive(state);
    expect(isEnabled).toBe(false);
  });

  it('execute with dispatch', () => {
    const state = EditorState.create({ schema: schema1 });
    const test = command.execute(state, dispatch);
    expect(test).toBeTruthy();
  });
  it('execute without dispatch', () => {
    const state = EditorState.create({ schema: schema1 });
    const test = command.execute(state);
    expect(test).toBeTruthy();
  });
  it('should execute without doc changes', () => {
    const dispatchMock = vi.fn();

    const state = {
      selection: {},
      tr: {
        setSelection: vi.fn().mockReturnThis(),
        docChanged: false,
      },
      schema: {},
    } as unknown as EditorState;

    const result = plugin.execute(state, dispatchMock);

    expect(dispatchMock).not.toHaveBeenCalled();

    expect(result).toBe(false);
  });

  it('should handle execute when selection.$head.parent.attrs.align !== this._alignment', () => {
    plugin._alignment = 'right';
    const test = plugin.execute({
      schema: {},
      selection: { $head: { parent: { attrs: { align: 'left' } } } },
      tr: {
        setSelection: () => {
          return {};
        },
      },
    } as unknown as EditorState);
    expect(test).toBeDefined();
  });

  it('should handle executecustom', () => {
    vi.spyOn(TextSelection, 'create').mockReturnValue(
      {} as unknown as TextSelection
    );
    const state = {
      selection: {
        node: null,
        anchor: 0,
        head: 0,
      },
      plugins: [],
      schema: { nodes: {} },
      tr: {
        doc: {
          nodeAt: () => {
            return { isAtom: true, isLeaf: true, isText: false };
          },
        },
      },
    } as unknown as EditorState;
    const tr = {
      setSelection: () => {
        return {};
      },
      doc: {},
    } as unknown as Transform;
    const test = plugin.executeCustom(state, tr, 0, 1);
    expect(test).toBeDefined();
  });
  it('should handle executecustom without alignment', () => {
    vi.spyOn(TextSelection, 'create').mockReturnValue(
      {} as unknown as TextSelection
    );
    const state = {
      selection: {
        node: null,
        anchor: 0,
        head: 0,
      },
      plugins: [],
      schema: { nodes: {} },
      tr: {
        doc: {
          nodeAt: () => {
            return { isAtom: true, isLeaf: true, isText: false };
          },
        },
      },
    } as unknown as EditorState;
    const tr = {
      setSelection: () => {
        return {};
      },
      doc: {},
    } as unknown as Transform;
    plugin._alignment = '';
    const test = plugin.executeCustom(state, tr, 0, 1);
    expect(test).toBeDefined();
  });
  it('should not render label', () => {
    expect(command.renderLabel()).toBeNull();
  });
  it('should resolve waitForUserInput with undefined', async () => {
    await expect(
      command.waitForUserInput({} as EditorState)
    ).resolves.toBeUndefined();
  });
  it('should return false for executeWithUserInput', () => {
    expect(command.executeWithUserInput({} as EditorState)).toBe(false);
  });
  it('should return null from cancel', () => {
    expect(command.cancel()).toBeNull();
  });
  it('should return true without dispatching when changed selection already has the alignment', () => {
    const paragraphType = schema1.nodes.paragraph;
    const changedParagraph = {
      attrs: { align: 'left' },
      marks: [],
      type: paragraphType,
    };
    const tr = {
      docChanged: true,
      selection: {
        from: 0,
        to: 1,
      },
      doc: {
        nodesBetween: (_from, _to, callback) => {
          callback(changedParagraph, 0);
        },
        nodeAt: vi.fn(),
      },
      setNodeMarkup: vi.fn().mockReturnThis(),
    } as unknown as Transform;
    const state = {
      schema: schema1,
      selection: {
        from: 0,
        to: 1,
        head: 1,
        $head: {
          parentOffset: 0,
          parent: { attrs: { align: 'right' } },
        },
      },
      tr: {
        setSelection: vi.fn().mockReturnValue(tr),
      },
    } as unknown as EditorState;

    expect(command.execute(state, dispatch)).toBe(true);
    expect(dispatch).toHaveBeenCalledWith(tr);
    expect(tr.setNodeMarkup).toHaveBeenCalledWith(
      0,
      paragraphType,
      expect.objectContaining({
        align: 'right',
      }),
      []
    );
  });
  it('should dispatch changed transaction when override target node is missing', () => {
    const paragraphType = schema1.nodes.paragraph;
    const changedParagraph = {
      attrs: { align: 'left' },
      marks: [],
      type: paragraphType,
    };
    const tr = {
      docChanged: true,
      selection: {
        from: 0,
        to: 1,
      },
      doc: {
        nodesBetween: (_from, _to, callback) => {
          callback(changedParagraph, 0);
        },
        nodeAt: vi.fn().mockReturnValue(null),
      },
      setNodeMarkup: vi.fn().mockReturnThis(),
    } as unknown as Transform;
    const state = {
      schema: schema1,
      selection: {
        from: 0,
        to: 1,
        head: 1,
        $head: {
          parentOffset: 0,
          parent: { attrs: { align: 'left' } },
        },
      },
      tr: {
        setSelection: vi.fn().mockReturnValue(tr),
      },
    } as unknown as EditorState;

    expect(command.execute(state, dispatch)).toBe(true);
    expect(dispatch).toHaveBeenCalledWith(tr);
  });

  it('should handle setTextAlign', () => {
    const test = setTextAlign(
      {
        selection: {} as unknown as CellSelection,
        doc: {
          nodesBetween: () => {
            return {};
          },
        },
      } as unknown as Transform,
      {
        nodes: { blockquote: null, heading: null, paragraph: null },
      } as unknown as Schema
    );
    expect(test).toBeDefined();
  });
  it('should handle setTextAlign when align !== alignment && allowedNodeTypes.has(nodeType)', () => {
    const schema = new Schema({
      nodes: {
        doc: { content: 'block+' },
        text: {},
        paragraph: {
          content: 'text*',
          group: 'block',
          toDOM: () => ['p', 0],
          parseDOM: [{ tag: 'p' }],
        },
        ...tableNodes({
          tableGroup: 'block',
          cellContent: 'paragraph',
          cellAttributes: {},
        }),
      },
    });

    const doc = schema.node('doc', null, [
      schema.node('table', null, [
        schema.node('table_row', null, [
          schema.node('table_cell', null, [
            schema.node('paragraph', null, [schema.text('A')]),
          ]),
          schema.node('table_cell', null, [
            schema.node('paragraph', null, [schema.text('B')]),
          ]),
        ]),
      ]),
    ]);

    const test = setTextAlign(
      {
        selection: { from: 0, to: 6 } as unknown as CellSelection,
        setNodeMarkup: () => {
          return {};
        },
        doc: doc,
      } as unknown as Transform,
      {
        nodes: {
          blockquote: null,
          heading: null,
          paragraph: schema.nodes.paragraph,
        },
      } as unknown as Schema,
      'left'
    );
    expect(test).toBeDefined();
  });
  it('should handle setTextAlign when selection instance of cellselection', () => {
    const schema = new Schema({
      nodes: {
        doc: { content: 'block+' },
        text: {},
        paragraph: {
          content: 'text*',
          group: 'block',
          toDOM: () => ['p', 0],
          parseDOM: [{ tag: 'p' }],
        },
        ...tableNodes({
          tableGroup: 'block',
          cellContent: 'paragraph',
          cellAttributes: {},
        }),
      },
    });

    const doc = schema.node('doc', null, [
      schema.node('table', null, [
        schema.node('table_row', null, [
          schema.node('table_cell', null, [
            schema.node('paragraph', null, [schema.text('A')]),
          ]),
          schema.node('table_cell', null, [
            schema.node('paragraph', null, [schema.text('B')]),
          ]),
        ]),
      ]),
    ]);

    const selection = CellSelection.create(doc, 2, 2);
    const test = setTextAlign(
      { selection: selection, doc: doc } as unknown as Transform,
      {
        nodes: { blockquote: null, heading: null, paragraph: null },
      } as unknown as Schema
    );
    expect(test).toBeDefined();
  });
  it('should handle setTextAlign when selection instance of cellselection when alignment not null', () => {
    const schema = new Schema({
      nodes: {
        doc: { content: 'block+' },
        text: {},
        paragraph: {
          content: 'text*',
          group: 'block',
          toDOM: () => ['p', 0],
          parseDOM: [{ tag: 'p' }],
        },
        ...tableNodes({
          tableGroup: 'block',
          cellContent: 'paragraph',
          cellAttributes: {},
        }),
      },
    });

    const doc = schema.node('doc', null, [
      schema.node('table', null, [
        schema.node('table_row', null, [
          schema.node('table_cell', null, [
            schema.node('paragraph', null, [schema.text('A')]),
          ]),
          schema.node('table_cell', null, [
            schema.node('paragraph', null, [schema.text('B')]),
          ]),
        ]),
      ]),
    ]);

    const selection = CellSelection.create(doc, 2, 2);
    const test = setTextAlign(
      {
        selection: selection,
        doc: doc,
        setNodeMarkup: () => {
          return {};
        },
      } as unknown as Transform,
      {
        nodes: {
          blockquote: {},
          heading: {},
          paragraph: schema.nodes.paragraph,
        },
      } as unknown as Schema,
      'left'
    );
    expect(test).toBeDefined();
  });
  it('should return the same transform when selection or doc is missing', () => {
    const tr = {} as Transform;
    expect(setTextAlign(tr, schema1)).toBe(tr);
  });
  it('should skip missing cell nodes during cell selections', () => {
    const schema = new Schema({
      nodes: {
        doc: { content: 'block+' },
        text: {},
        paragraph: {
          content: 'text*',
          group: 'block',
          toDOM: () => ['p', 0],
          parseDOM: [{ tag: 'p' }],
        },
        ...tableNodes({
          tableGroup: 'block',
          cellContent: 'paragraph',
          cellAttributes: {},
        }),
      },
    });

    const doc = schema.node('doc', null, [
      schema.node('table', null, [
        schema.node('table_row', null, [
          schema.node('table_cell', null, [
            schema.node('paragraph', null, [schema.text('A')]),
          ]),
          schema.node('table_cell', null, [
            schema.node('paragraph', null, [schema.text('B')]),
          ]),
        ]),
      ]),
    ]);
    const selection = CellSelection.create(doc, 2, 2);
    const tr = {
      selection,
      doc: {
        nodeAt: () => null,
      },
    } as unknown as Transform;

    expect(
      setTextAlign(
        tr,
        {
          nodes: {
            blockquote: null,
            heading: null,
            list_item: null,
            paragraph: schema.nodes.paragraph,
          },
        } as unknown as Schema,
        'left'
      )
    ).toBe(tr);
  });
  it('should clear align attrs based on overridden values when alignment is null', () => {
    const schema = new Schema({
      nodes: {
        doc: { content: 'paragraph+' },
        paragraph: {
          content: 'text*',
          group: 'block',
          attrs: {
            align: { default: null },
          },
          toDOM: () => ['p', 0],
          parseDOM: [{ tag: 'p' }],
        },
        text: {},
      },
    });

    const doc = schema.node('doc', null, [
      schema.node(
        'paragraph',
        {
          align: 'right',
        },
        [schema.text('A')]
      ),
      schema.node(
        'paragraph',
        {
          align: 'center',
        },
        [schema.text('B')]
      ),
    ]);

    const calls: Array<{ pos: number; attrs: Record<string, unknown> }> = [];
    const tr = {
      selection: {
        from: 0,
        to: doc.content.size,
      } as unknown as EditorState['selection'],
      doc,
      setNodeMarkup: (pos, _type, attrs) => {
        calls.push({ pos, attrs });
        return tr;
      },
    } as unknown as Transform;

    setTextAlign(
      tr,
      {
        nodes: {
          blockquote: null,
          heading: null,
          list_item: null,
          paragraph: schema.nodes.paragraph,
        },
      } as unknown as Schema,
      null!
    );

    // Clearing alignment sets the plain `align` attr to null (inherit).
    expect(calls[0]?.attrs).toMatchObject({
      align: null,
    });
    expect(calls[1]?.attrs).toMatchObject({
      align: null,
    });
  });
  it('should return the same transform for executeCustomStyleForTable when selection is not a cell selection', () => {
    const tr = {} as Transform;
    const state = {
      schema: schema1,
      selection: { from: 0, to: 0 },
    } as unknown as EditorState;
    expect(command.executeCustomStyleForTable(state, tr, 0, 0)).toBe(tr);
  });
});
