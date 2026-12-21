/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Mark, MarkType, Node, Schema } from '@tiptap/pm/model';
import { EditorState, TextSelection } from '@tiptap/pm/state';
import { Transform } from '@tiptap/pm/transform';
import { EditorView } from '@tiptap/pm/view';
import { MarkToggleCommand, toggleCustomStyle } from './MarkToggleCommand';
import { CustomstylePlugin } from '../plugins/custom-styles';

describe('MarkToggleCommand', () => {
  let plugin!: MarkToggleCommand;
  beforeEach(() => {
    plugin = new MarkToggleCommand('bold');
  });
  it('should create', () => {
    expect(plugin).toBeTruthy();
  });

  it('should call when executeCustom function return first false', () => {
    const state = {
      selection: {
        node: null,
        anchor: 0,
        head: 0,
        from: 1,
        to: 2,
      },
      plugins: [],
      tr: {
        doc: {
          nodeAt: (_x) => {
            return { isAtom: true, isLeaf: true, isText: false };
          },
        },
      },
      schema: { marks: { 'mark-font-type': undefined } },
    } as unknown as EditorState;

    const tr = {
      doc: {
        nodeAt: (_x) => {
          return { isAtom: true, isLeaf: true, isText: false };
        },
      },
    } as unknown as Transform;

    const test = plugin.executeCustom(state, tr, 2, 2);
    expect(test).toBe(false);
  });

  it('should call when executeCustom function return first false (case 2)', () => {
    const state = {
      selection: {
        node: null,
        anchor: 0,
        head: 0,
        from: 1,
        to: 2,
      },
      plugins: [],
      tr: {
        doc: {
          nodeAt: (_x) => {
            return { isAtom: true, isLeaf: true, isText: false };
          },
        },
      },
      schema: { marks: { 'mark-font-type': undefined } },
    } as unknown as EditorState;

    const tr = {
      doc: {
        nodeAt: (_x) => {
          return { isAtom: true, isLeaf: true, isText: false };
        },
      },
    } as unknown as Transform;

    const test = plugin.executeCustomStyleForTable(state, tr, 2, 2);
    expect(test).toBe(false);
  });

  it('should call when executeCustom function return second false', () => {
    const state = {
      selection: {
        node: null,
        anchor: 0,
        head: 0,
        from: 1,
        to: 2,
      },
      plugins: [],
      tr: {
        doc: {
          nodeAt: (_x) => {
            return { isAtom: true, isLeaf: true, isText: false };
          },
        },
      },
      schema: { marks: 'vlaue' },
    } as unknown as EditorState;

    const tr = {
      doc: {
        nodeAt: (_x) => {
          return { isAtom: true, isLeaf: true, isText: false };
        },
      },
    } as unknown as Transform;

    const test = plugin.executeCustom(state, tr, 1, 2);
    expect(test).toBe(false);
  });

  it('should call when isActive function return false', () => {
    const state = {
      selection: {
        node: null,
        anchor: 0,
        head: 0,
        from: 5,
        to: 2,
      },
      plugins: [],
      tr: {
        doc: {
          nodeAt: (_x) => {
            return { isAtom: true, isLeaf: true, isText: false };
          },
        },
      },
      schema: { marks: 'value' },
    } as unknown as EditorState;

    const test = plugin.isActive(state);
    expect(test).toBe(false);
  });

  it('should call when execute function return false', () => {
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
    const state = {
      selection: {
        node: null,
        anchor: 0,
        head: 0,
        from: 5,
        to: 2,
        ranges: [{ $from: { depth: 1, pos: 0 }, $to: { pos: 1 } }],
      },
      plugins: [],
      tr: null,
      schema: { marks: { combinedStyle: {} } },
      doc: dummyDoc,
    } as unknown as EditorState;

    const test = plugin.execute(state);
    expect(test).toBe(true);
  });
  it('should handle execute when dispatch is present', () => {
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
    const state = {
      selection: {
        node: null,
        anchor: 0,
        head: 0,
        from: 5,
        to: 2,
        ranges: [{ $from: { depth: 1, pos: 0 }, $to: { pos: 1 } }],
      },
      plugins: [],
      tr: {
        doc: {
          resolve: () => {
            return { parent: { type: {} } };
          },
          nodesBetween: () => {},
        },
      },
      schema: { marks: { combinedStyle: {} } },
      doc: dummyDoc,
    } as unknown as EditorState;
    plugin.doUpdate = true;
    const test = plugin.execute(state, null, {
      dispatch: () => {},
    } as unknown as EditorView);
    expect(test).toBe(true);
  });
  it('executeWithUserInput function() should be return false', () => {
    const state = {
      plugins: [],
      schema: { marks: { 'mark-font-type': undefined } },
      tr: {
        doc: {
          nodeAt: (_x) => {
            return { isAtom: true, isLeaf: true, isText: false };
          },
        },
      },
    } as unknown as EditorState;

    const test = plugin.executeWithUserInput(state);
    expect(test).toBeFalsy();
  });

  it('waitForUserInput function() should be return undefined', () => {
    const state = {
      plugins: [],
      selection: { from: 1, to: 2 },
      schema: { marks: { 'mark-font-type': undefined } },
      doc: {
        nodeAt: (_x) => {
          return { isAtom: true, isLeaf: true, isText: false };
        },
      },
      tr: {
        doc: {
          nodeAt: (_x) => {
            return { isAtom: true, isLeaf: true, isText: false, marks: [] };
          },
        },
      },
    } as unknown as EditorState;

    const _dispatch = vi.fn();
    const event_ = {
      currentTarget: document.createElement('div'),
    } as unknown as Event;

    const editorview = {} as unknown as EditorView;

    const result = plugin.waitForUserInput(
      state,
      _dispatch,
      editorview,
      event_
    );

    expect(result).toBeDefined();
  });

  it('should call when excute function return false', () => {
    const state = {
      doc: {},
      selection: {
        node: null,
        anchor: 0,
        head: 0,
        from: 1,
        to: 2,
      },
      plugins: [],
      tr: {
        doc: {
          nodeAt: (_x) => {
            return { isAtom: true, isLeaf: true, isText: false };
          },
        },
      },
      schema: { marks: { 'mark-font-type': undefined } },
    } as unknown as EditorState;

    const test = plugin.execute(state);
    expect(test).toBe(false);
  });

  it('should return false when atomic node is selected', () => {
    const plugin = new MarkToggleCommand('bold');

    const state = {
      selection: {
        from: 1,
        to: 2,
        empty: false,
      },
      schema: {
        marks: {
          bold: {}, // mark exists
        },
      },
      doc: {
        nodeAt: () => ({
          isAtom: true,
          isLeaf: true,
          isText: false,
        }),
      },
      tr: {},
    } as unknown as EditorState;

    const result = plugin.execute(state);

    expect(result).toBe(false);
  });

  it('should call when excute function return tr', () => {
    const state = {
      doc: {},
      selection: {
        node: null,
        anchor: 0,
        head: 0,
        from: 1,
        to: 2,
        empty: 1,
        ranges: 3,
        $cursor: 6,
      },
      plugins: [],
      tr: {
        doc: {
          nodeAt: (_x) => {
            return { isAtom: true, isLeaf: true, isText: false };
          },
        },
      },
      schema: { marks: { combinedStyle: {} } },
    } as unknown as EditorState;

    const tr = {
      doc: {
        nodeAt: (_x) => {
          return { isAtom: true, isLeaf: true, isText: false };
        },
      },
    } as unknown as Transform;

    const test = plugin.executeCustom(state, tr, 2, 2);
    expect(test).toBe(tr);
  });

  it('should call when executeCustom function returns false', () => {
    const state = {
      doc: {
        type: { allowsMarkType: (_x) => false },

        nodesBetween: (from, to, callback) => {
          const node = state.doc;
          const { $from, $to } = state.selection.ranges[0];

          if (from <= $from.pos && to >= $to.pos) {
            // If the range from 'from' to 'to' covers the entire doc, call the callback with the doc node.
            callback(node);
          } else {
            // Otherwise, traverse the document nodes and call the callback for each node within the range.
            node.nodesBetween(from, to, callback);
          }
        },
      },
      selection: {
        node: null,
        anchor: 0,
        head: 0,
        from: 1,
        to: 2,
        ranges: [
          {
            $from: {
              pos: 1,
              depth: 0,
            },
            $to: {
              pos: 5,
            },
            from: 1,
            to: 5,
          },
        ],
        $cursor: { parentOffset: 0 },
      },
      plugins: [],
      tr: {
        doc: {
          nodeAt: (_x) => ({ isAtom: true, isLeaf: true, isText: false }),
        },
      },
      schema: { marks: 'value' },
    } as unknown as EditorState;

    const tr = {
      doc: { nodeAt: (_x) => ({ isAtom: true, isLeaf: true, isText: false }) },
    } as unknown as Transform;

    const test = plugin.executeCustom(state, tr, 1, 21);
    expect(test).toBeDefined();
  });

  it('should call when executeCustom function return true', () => {
    const state = {
      doc: {
        type: {
          allowsMarkType: (_x) => {
            return true;
          },
        },

        nodesBetween: (_x, _y, _z: (node) => void) => {
          return;
        },
      },
      selection: {
        node: null,
        anchor: 0,
        head: 0,
        from: 1,
        to: 2,
        ranges: [
          {
            $from: {
              pos: 1,
              depth: 0,
            },
            $to: {
              pos: 5,
            },

            from: 1,
            to: 5,
          },
        ],
        $cursor: { parentOffset: 0 },
      },
      plugins: [],
      tr: {
        doc: {
          nodeAt: (_x) => {
            return { isAtom: true, isLeaf: true, isText: false };
          },
        },
      },
      schema: {
        marks: {
          bold: {
            create: (_attributes) => {
              return 'created_attrs';
            },
          },
        },
      },
    } as unknown as EditorState;

    const tr = {
      doc: {
        nodeAt: (_x) => {
          return {
            isAtom: true,
            isLeaf: true,
            isText: false,
            descendants: () => {},
          };
        },
        rangeHasMark: (_X) => {
          return {};
        },
        nodesBetween: () => {
          return {};
        },
      },
      addMark: (_x, _y, _z) => {
        return '';
      },
    } as unknown as Transform;

    const test = plugin.executeCustom(state, tr, 1, 21);
    expect(test).toBeDefined();
  });

  it('should return false when single atomic node is selected (to === from + 1)', () => {
    const plugin = new MarkToggleCommand('bold');

    const mySchema = new Schema({
      nodes: {
        doc: { content: 'block+' },
        paragraph: { content: 'text*', group: 'block' },
        image: {
          inline: false,
          atom: true,
          group: 'block',
          attrs: { src: { default: '' } },
        },
        text: { inline: true },
      },
      marks: {
        bold: {},
      },
    });

    const imageNode = mySchema.node('image', { src: 'test.jpg' });

    const state = {
      selection: {
        from: 1,
        to: 2, // to === from + 1
        empty: false,
      },
      schema: mySchema,
      doc: {
        nodeAt: () => imageNode,
      },
      tr: {},
    } as unknown as EditorState;

    const result = plugin.execute(state);
    expect(result).toBe(false);
  });

  it('should return true when dispatch is not provided', () => {
    const plugin = new MarkToggleCommand('bold');

    const mySchema = new Schema({
      nodes: {
        doc: { content: 'text*' },
        text: { inline: true },
      },
      marks: {
        combinedStyle: {},
      },
    });

    const dummyDoc = mySchema.node('doc', null, [mySchema.text('Test text')]);

    const state = {
      selection: {
        from: 1,
        to: 5,
        empty: false,
        $from: { marks: () => [] },
      },
      schema: mySchema,
      doc: dummyDoc,
      tr: {},
    } as unknown as EditorState;

    const result = plugin.execute(state); // No dispatch parameter
    expect(result).toBe(true);
  });

  it('should return false for atomic node in executeCustom when to === from + 1', () => {
    const plugin = new MarkToggleCommand('bold');

    const mySchema = new Schema({
      nodes: {
        doc: { content: 'block+' },
        paragraph: { content: 'text*', group: 'block' },
        image: { atom: true, group: 'block', attrs: { src: { default: '' } } },
        text: { inline: true },
      },
      marks: {
        bold: {},
      },
    });

    const state = {
      schema: mySchema,
    } as unknown as EditorState;

    const tr = {
      doc: {
        nodeAt: () => ({
          isAtom: true,
          isText: false,
          isLeaf: true,
        }),
      },
    } as unknown as Transform;

    const result = plugin.executeCustom(state, tr, 1, 2);
    expect(result).toBe(false);
  });

  it('should return false in executeCustomStyleForTable when mark type does not exist', () => {
    const plugin = new MarkToggleCommand('nonexistent');

    const mySchema = new Schema({
      nodes: {
        doc: { content: 'text*' },
        text: { inline: true },
      },
      marks: {
        bold: {},
      },
    });

    const state = {
      schema: mySchema,
    } as unknown as EditorState;

    const tr = {} as unknown as Transform;

    const result = plugin.executeCustomStyleForTable(state, tr, 1, 5);
    expect(result).toBe(false);
  });

  it('should remove stored mark when cursor is at parentOffset 0 with mark present', () => {
    const mySchema = new Schema({
      nodes: {
        doc: { content: 'text*' },
        text: { inline: true },
      },
      marks: {
        bold: {},
      },
    });

    const dummyDoc = mySchema.node('doc', null, [mySchema.text('Test')]);

    const boldMark = mySchema.marks.bold.create();
    const mockRemoveStoredMark = vi.fn().mockReturnThis();

    const state = {
      selection: {
        empty: true,
        $cursor: {
          parentOffset: 0,
          marks: () => [boldMark],
        },
        ranges: [{ $from: { depth: 0, pos: 0 }, $to: { pos: 0 } }],
      },
      storedMarks: null,
      doc: dummyDoc,
      tr: {
        removeStoredMark: mockRemoveStoredMark,
        addStoredMark: vi.fn().mockReturnThis(),
      },
    } as unknown as EditorState;

    const tr = state.tr as unknown as Transform;
    const markType = mySchema.marks.bold;

    toggleCustomStyle(markType, null, state, tr, 0, 0);

    expect(mockRemoveStoredMark).toHaveBeenCalled();
  });

  it('should add stored mark when cursor is at parentOffset 0 without mark', () => {
    const mySchema = new Schema({
      nodes: {
        doc: { content: 'text*' },
        text: { inline: true },
      },
      marks: {
        bold: {},
      },
    });

    const dummyDoc = mySchema.node('doc', null, [mySchema.text('Test')]);

    const mockAddStoredMark = vi.fn().mockReturnThis();

    const state = {
      selection: {
        empty: true,
        $cursor: {
          parentOffset: 0,
          marks: () => [],
        },
        ranges: [{ $from: { depth: 0, pos: 0 }, $to: { pos: 0 } }],
      },
      storedMarks: null,
      doc: dummyDoc,
      tr: {
        removeStoredMark: vi.fn().mockReturnThis(),
        addStoredMark: mockAddStoredMark,
      },
    } as unknown as EditorState;

    const tr = state.tr as unknown as Transform;
    const markType = mySchema.marks.bold;

    toggleCustomStyle(markType, null, state, tr, 0, 0);

    expect(mockAddStoredMark).toHaveBeenCalled();
  });

  it('should skip text nodes whose combinedStyle flag is explicitly false', () => {
    const mySchema = new Schema({
      nodes: {
        doc: { content: 'text*' },
        text: { inline: true },
      },
      marks: {
        combinedStyle: {
          attrs: {
            bold: { default: null },
            italic: { default: null },
            underline: { default: null },
            strike: { default: null },
          },
        },
      },
    });

    const dummyDoc = mySchema.node('doc', null, [
      mySchema.text('Test', [
        // bold === false is the explicit-off ("override") representation:
        // style re-application must not re-enable it.
        mySchema.marks.combinedStyle.create({ bold: false }),
      ]),
    ]);

    const mockAddMark = vi.fn().mockReturnThis();
    const mockRemoveMark = vi.fn().mockReturnThis();

    const state = {
      selection: {
        empty: false,
        $cursor: null,
        ranges: [{ $from: { depth: 0, pos: 0 }, $to: { pos: 4 } }],
      },
      doc: dummyDoc,
      tr: {
        removeStoredMark: vi.fn().mockReturnThis(),
        addStoredMark: vi.fn().mockReturnThis(),
      },
    } as unknown as EditorState;

    const tr = {
      doc: dummyDoc,
      addMark: mockAddMark,
      removeMark: mockRemoveMark,
    } as unknown as Transform;

    const markType = mySchema.marks.combinedStyle;

    toggleCustomStyle(markType, { bold: true }, state, tr, 0, 4, 'bold');

    expect(mockAddMark).not.toHaveBeenCalled();
    expect(mockRemoveMark).not.toHaveBeenCalled();
  });

  it('should merge flag=true into existing combinedStyle marks when applying', () => {
    const mySchema = new Schema({
      nodes: {
        doc: { content: 'text*' },
        text: { inline: true },
      },
      marks: {
        combinedStyle: {
          attrs: {
            bold: { default: null },
            italic: { default: null },
            underline: { default: null },
            strike: { default: null },
          },
        },
      },
    });

    const dummyDoc = mySchema.node('doc', null, [
      mySchema.text('Test', [
        mySchema.marks.combinedStyle.create({ italic: true }),
      ]),
    ]);

    const mockAddMark = vi.fn().mockReturnThis();
    const mockRemoveMark = vi.fn().mockReturnThis();

    const state = {
      selection: {
        empty: false,
        $cursor: null,
        ranges: [{ $from: { depth: 0, pos: 0 }, $to: { pos: 4 } }],
      },
      doc: dummyDoc,
      tr: {
        removeStoredMark: vi.fn().mockReturnThis(),
        addStoredMark: vi.fn().mockReturnThis(),
      },
    } as unknown as EditorState;

    const tr = {
      doc: dummyDoc,
      addMark: mockAddMark,
      removeMark: mockRemoveMark,
    } as unknown as Transform;

    const markType = mySchema.marks.combinedStyle;

    toggleCustomStyle(markType, { bold: true }, state, tr, 0, 4, 'bold');

    // Flag merged into the existing mark (italic stays on), then re-added.
    expect(mockRemoveMark).toHaveBeenCalled();
    expect(mockAddMark).toHaveBeenCalledWith(
      0,
      4,
      expect.objectContaining({
        attrs: expect.objectContaining({ italic: true, bold: true }),
      })
    );
  });

  it('should handle markApplies when node does not allow marks', () => {
    const mySchema = new Schema({
      nodes: {
        doc: { content: 'block+' },
        paragraph: {
          content: 'text*',
          group: 'block',
          marks: '', // Does not allow marks
        },
        text: { inline: true },
      },
      marks: {
        bold: {},
      },
    });

    const plugin = new MarkToggleCommand('bold');

    const dummyDoc = mySchema.node('doc', null, [
      mySchema.node('paragraph', null, [mySchema.text('Test')]),
    ]);

    const state = {
      schema: mySchema,
      doc: dummyDoc,
      selection: {
        ranges: [
          {
            $from: { depth: 1, pos: 1 },
            $to: { pos: 5 },
          },
        ],
      },
    } as unknown as EditorState;

    const tr = {
      doc: dummyDoc,
    } as unknown as Transform;

    const result = plugin.executeCustom(state, tr, 1, 5);

    expect(result).toBeDefined();
  });

  it('should handle markApplies when node has inline content and allows mark', () => {
    const mySchema = new Schema({
      nodes: {
        doc: { content: 'block+' },
        paragraph: {
          content: 'text*',
          group: 'block',
          marks: 'combinedStyle',
        },
        text: { inline: true },
      },
      marks: {
        combinedStyle: {
          attrs: { bold: { default: null } },
        },
      },
    });

    const plugin = new MarkToggleCommand('bold');

    const dummyDoc = mySchema.node('doc', null, [
      mySchema.node('paragraph', null, [mySchema.text('Test')]),
    ]);

    const state = {
      schema: mySchema,
      doc: dummyDoc,
      selection: {
        ranges: [
          {
            $from: { depth: 1, pos: 1 },
            $to: { pos: 5 },
          },
        ],
      },
    } as unknown as EditorState;

    const tr = {
      doc: dummyDoc,
      addMark: vi.fn().mockReturnThis(),
      removeMark: vi.fn().mockReturnThis(),
    } as unknown as Transform;

    const result = plugin.executeCustom(state, tr, 1, 5);

    expect(result).toBeDefined();
  });

  it('should check depth 0 and verify doc type allowsMarkType', () => {
    const mySchema = new Schema({
      nodes: {
        doc: {
          content: 'text*',
          marks: 'combinedStyle', // Doc allows the combined style mark
        },
        text: { inline: true },
      },
      marks: {
        combinedStyle: {
          attrs: { bold: { default: null } },
        },
      },
    });

    const plugin = new MarkToggleCommand('bold');

    const dummyDoc = mySchema.node('doc', null, [mySchema.text('Test')]);

    const state = {
      schema: mySchema,
      doc: dummyDoc,
      selection: {
        ranges: [
          {
            $from: { depth: 0, pos: 0 },
            $to: { pos: 4 },
          },
        ],
      },
    } as unknown as EditorState;

    const tr = {
      doc: dummyDoc,
      addMark: vi.fn().mockReturnThis(),
      removeMark: vi.fn().mockReturnThis(),
    } as unknown as Transform;

    const result = plugin.executeCustom(state, tr, 0, 4);

    expect(result).toBeDefined();
  });

  it('should return false in executeCustomStyleForTable for atomic node', () => {
    const plugin = new MarkToggleCommand('bold');

    const mySchema = new Schema({
      nodes: {
        doc: { content: 'block+' },
        paragraph: { content: 'text*', group: 'block' },
        image: { atom: true, group: 'block', attrs: { src: { default: '' } } },
        text: { inline: true },
      },
      marks: {
        bold: {},
      },
    });

    const dummyDoc = mySchema.node('doc', null, [
      mySchema.node('paragraph', null, [mySchema.text('Test')]),
    ]);

    const state = {
      schema: mySchema,
      doc: dummyDoc,
    } as unknown as EditorState;

    const tr = {
      doc: {
        nodeAt: () => ({
          isAtom: true,
          isText: false,
          isLeaf: true,
        }),
      },
    } as unknown as Transform;

    const result = plugin.executeCustomStyleForTable(state, tr, 1, 2);
    expect(result).toBe(false);
  });

  it('should call when isActive function return false (case 2)', () => {
    const state = {
      doc: {
        nodeAt: (_x) => {
          return '';
        },
      },
      selection: {
        node: null,
        anchor: 0,
        head: 0,
        from: 2,
        to: 3,
      },
      plugins: [],
      tr: {
        doc: {
          nodeAt: (_x) => {
            return { isAtom: true, isLeaf: true, isText: false };
          },
        },
      },
      schema: {
        marks: {
          bold: {
            create: (_attributes) => {
              return 'created_attrs';
            },
          },
        },
      },
    } as unknown as EditorState;

    const test = plugin.isActive(state);
    expect(test).toBe(false);
  });
  describe('toggleCustomStyle', () => {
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
    it('should return tr when selection is empty and no stored marks', () => {
      const mt = {
        isInSet: () => {
          return;
        },
        create: () => {
          return {};
        },
      };
      const attrs = {};
      const state = {
        selection: {
          empty: 0,
          $cursor: {
            parentOffset: 0,
            marks: () => {
              // Implement the logic for the marks function here
              return; // Return the appropriate value based on the logic
            },
          },
          ranges: [
            {
              $from: { depth: 1, pos: 0 },
              $to: { pos: 1 },
            },
          ],
        },
        doc: dummyDoc,
        tr: {
          removeStoredMark: () => {
            return {};
          },
          addStoredMark: () => {
            return {};
          },
        },
      } as unknown as EditorState;

      const tr = {} as unknown as Transform;
      const test = toggleCustomStyle(
        mt as unknown as MarkType,
        attrs,
        state,
        tr,
        1,
        1
      );
      expect(test).toStrictEqual({});
    });
    it('should return tr when selection is empty and no stored marks (case 2)', () => {
      const mt = {
        isInSet: () => {
          return true;
        },
        create: () => {
          return {};
        },
      };
      const attrs = {};
      const state = {
        storedMarks: true,
        selection: {
          empty: 0,
          $cursor: {
            parentOffset: 0,
            marks: () => [] as Mark[], // Use Mark[] instead of any[]
          },
          ranges: [{ $from: { depth: 1, pos: 0 }, $to: { pos: 1 } }],
        },
        doc: dummyDoc,
        tr: {
          removeStoredMark: () => {
            return {};
          },
          addStoredMark: () => {
            return {};
          },
        },
      } as unknown as EditorState;
      const tr = {} as unknown as Transform;
      const test = toggleCustomStyle(
        mt as unknown as MarkType,
        attrs,
        state,
        tr,
        1,
        1
      );
      expect(test).toStrictEqual({});
    });
  });

  describe('combinedStyle flag model', () => {
    const flagSchema = new Schema({
      nodes: {
        doc: { content: 'block+' },
        paragraph: { content: 'text*', group: 'block' },
        text: { inline: true },
      },
      marks: {
        combinedStyle: {
          attrs: {
            bold: { default: null },
            italic: { default: null },
            underline: { default: null },
            strike: { default: null },
          },
        },
        super: {},
      },
    });

    const docFor = (text: string, marks = []) =>
      flagSchema.node('doc', null, [
        flagSchema.node('paragraph', null, [flagSchema.text(text, marks)]),
      ]);

    it('maps legacy mark names to combinedStyle flags', () => {
      expect(new MarkToggleCommand('strong')._flag).toBe('bold');
      expect(new MarkToggleCommand('em')._flag).toBe('italic');
      expect(new MarkToggleCommand('underline')._flag).toBe('underline');
      expect(new MarkToggleCommand('strike')._flag).toBe('strike');
      expect(new MarkToggleCommand('bold')._flag).toBe('bold');
      expect(new MarkToggleCommand('super')._flag).toBeNull();
    });

    it('sets the flag true over a range when no text node has it on', () => {
      const doc = docFor('Hello');
      const state = EditorState.create({
        schema: flagSchema,
        doc,
        selection: TextSelection.create(doc, 1, 6),
      });
      let dispatched = null;
      new MarkToggleCommand('bold').execute(state, (tr) => {
        dispatched = tr;
      });
      const node = dispatched.doc.nodeAt(1);
      const mark = node.marks.find((m) => m.type.name === 'combinedStyle');
      expect(mark?.attrs.bold).toBe(true);
    });

    it('removes the flag when turning off and no paragraph style applies the decoration', () => {
      const mark = flagSchema.marks.combinedStyle.create({ bold: true });
      const doc = docFor('Hello', [mark]);
      const state = EditorState.create({
        schema: flagSchema,
        doc,
        selection: TextSelection.create(doc, 1, 6),
      });
      let dispatched = null;
      new MarkToggleCommand('bold').execute(state, (tr) => {
        dispatched = tr;
      });
      const node = dispatched.doc.nodeAt(1);
      const next = node.marks.find((m) => m.type.name === 'combinedStyle');
      // Old separate-marks parity: the flag is only kept as `false`
      // (explicit-off) where a paragraph style supplies the decoration;
      // this paragraph has no styleName, so the mark is removed entirely.
      expect(next).toBeUndefined();
    });

    it('removes the flag only within the selected range, splitting the marked run', () => {
      const mark = flagSchema.marks.combinedStyle.create({ bold: true });
      const doc = docFor('HelloWorld', [mark]);
      // Select only 'Hello' (positions 1-6) of the bold run.
      const state = EditorState.create({
        schema: flagSchema,
        doc,
        selection: TextSelection.create(doc, 1, 6),
      });
      let dispatched = null;
      new MarkToggleCommand('bold').execute(state, (tr) => {
        dispatched = tr;
      });
      const texts = [];
      dispatched.doc.descendants((node) => {
        if (node.isText) {
          texts.push(node);
        }
      });
      expect(texts.length).toBe(2);
      expect(texts[0].text).toBe('Hello');
      expect(
        texts[0].marks.find((m) => m.type.name === 'combinedStyle')
      ).toBeUndefined();
      expect(texts[1].text).toBe('World');
      expect(
        texts[1].marks.find((m) => m.type.name === 'combinedStyle')?.attrs
          .bold
      ).toBe(true);
    });

    it('removes the whole contiguous mark run when blockToggle is set', () => {
      const mark = flagSchema.marks.combinedStyle.create({ bold: true });
      const doc = docFor('HelloWorld', [mark]);
      const state = EditorState.create({
        schema: flagSchema,
        doc,
        selection: TextSelection.create(doc, 1, 6),
      });
      let dispatched = null;
      const command = new MarkToggleCommand('bold');
      command.blockToggle = true;
      command.execute(state, (tr) => {
        dispatched = tr;
      });
      const texts = [];
      dispatched.doc.descendants((node) => {
        if (node.isText) {
          texts.push(node);
        }
      });
      // Block behavior: the entire bold run loses the flag even though
      // only part of it was selected.
      expect(texts.length).toBe(1);
      expect(
        texts[0].marks.find((m) => m.type.name === 'combinedStyle')
      ).toBeUndefined();
    });

    it('merges flag into an existing combinedStyle mark without dropping other flags', () => {
      const mark = flagSchema.marks.combinedStyle.create({ italic: true });
      const doc = docFor('Hello', [mark]);
      const state = EditorState.create({
        schema: flagSchema,
        doc,
        selection: TextSelection.create(doc, 1, 6),
      });
      let dispatched = null;
      new MarkToggleCommand('bold').execute(state, (tr) => {
        dispatched = tr;
      });
      const node = dispatched.doc.nodeAt(1);
      const next = node.marks.find((m) => m.type.name === 'combinedStyle');
      expect(next?.attrs.bold).toBe(true);
      expect(next?.attrs.italic).toBe(true);
    });

    it('toggles the flag in storedMarks for an empty selection', () => {
      const doc = docFor('Hello');
      const state = EditorState.create({
        schema: flagSchema,
        doc,
        selection: TextSelection.create(doc, 3),
      });
      let dispatched = null;
      new MarkToggleCommand('underline').execute(state, (tr) => {
        dispatched = tr;
      });
      const stored = (dispatched.storedMarks ?? []).find(
        (m) => m.type.name === 'combinedStyle'
      );
      expect(stored?.attrs.underline).toBe(true);
    });

    it('isActive reflects whether the flag is on in the selection', () => {
      const mark = flagSchema.marks.combinedStyle.create({ bold: true });
      const doc = docFor('Hello', [mark]);
      const state = EditorState.create({
        schema: flagSchema,
        doc,
        selection: TextSelection.create(doc, 1, 6),
      });
      expect(new MarkToggleCommand('bold').isActive(state)).toBe(true);
      expect(new MarkToggleCommand('italic').isActive(state)).toBe(false);
    });

    it('still toggles standalone (non-flag) marks like super', () => {
      const doc = docFor('Hello');
      const state = EditorState.create({
        schema: flagSchema,
        doc,
        selection: TextSelection.create(doc, 1, 6),
      });
      let dispatched = null;
      new MarkToggleCommand('super').execute(state, (tr) => {
        dispatched = tr;
      });
      const node = dispatched.doc.nodeAt(1);
      expect(node.marks.some((m) => m.type.name === 'super')).toBe(true);
    });
  });

  describe('combinedStyle flag-off parity with paragraph styles', () => {
    const styledSchema = new Schema({
      nodes: {
        doc: { content: 'block+' },
        paragraph: {
          attrs: { styleName: { default: null } },
          content: 'text*',
          group: 'block',
        },
        text: { inline: true },
      },
      marks: {
        combinedStyle: {
          attrs: {
            bold: { default: null },
            italic: { default: null },
            underline: { default: null },
            strike: { default: null },
          },
        },
      },
    });

    const csMark = (attrs: Record<string, boolean>) =>
      styledSchema.marks.combinedStyle.create(attrs);
    const csMarkOf = (node: Node): Mark | undefined =>
      node.marks.find((m) => m.type.name === 'combinedStyle');
    const textNodesOf = (doc: Node): Node[] => {
      const texts: Node[] = [];
      doc.descendants((node) => {
        if (node.isText) {
          texts.push(node);
        }
      });
      return texts;
    };

    const testCustomStyles = [
      { styleName: 'BoldStyle', styles: { strong: true } },
      { styleName: 'UnderlineStyle', styles: { underline: true } },
      { styleName: 'PlainStyle', styles: {} },
    ];
    const createStyledState = (
      config: Parameters<typeof EditorState.create>[0]
    ): EditorState =>
      EditorState.create({
        ...config,
        plugins: [
          ...(config.plugins ?? []),
          new CustomstylePlugin({ styles: testCustomStyles }),
        ],
      });

    it('writes flag:false where the paragraph style applies the decoration and removes it elsewhere', () => {
      const doc = styledSchema.node('doc', null, [
        styledSchema.node('paragraph', { styleName: 'BoldStyle' }, [
          styledSchema.text('styled', [csMark({ bold: true })]),
        ]),
        styledSchema.node('paragraph', { styleName: 'PlainStyle' }, [
          styledSchema.text('plain', [csMark({ bold: true })]),
        ]),
      ]);
      const state = createStyledState({
        schema: styledSchema,
        doc,
        selection: TextSelection.create(doc, 1, doc.content.size - 1),
      });
      let dispatched = null;
      new MarkToggleCommand('bold').execute(state, (tr) => {
        dispatched = tr;
      });
      const [styled, plain] = textNodesOf(dispatched.doc);
      // BoldStyle supplies `strong` → explicit-off suppression.
      expect(csMarkOf(styled)?.attrs.bold).toBe(false);
      // PlainStyle does not → flag removed; mark drops when no flags remain.
      expect(csMarkOf(plain)).toBeUndefined();
    });

    it('preserves other flags on the mark when clearing the toggled flag', () => {
      const doc = styledSchema.node('doc', null, [
        styledSchema.node('paragraph', { styleName: 'PlainStyle' }, [
          styledSchema.text('plain', [csMark({ bold: true, italic: true })]),
        ]),
      ]);
      const state = createStyledState({
        schema: styledSchema,
        doc,
        selection: TextSelection.create(doc, 1, doc.content.size - 1),
      });
      let dispatched = null;
      new MarkToggleCommand('bold').execute(state, (tr) => {
        dispatched = tr;
      });
      const mark = csMarkOf(dispatched.doc.nodeAt(1));
      expect(mark?.attrs.bold).toBeFalsy();
      expect(mark?.attrs.italic).toBe(true);
    });

    it('adds flag:false to unflagged text inside a styled paragraph when toggling off', () => {
      const doc = styledSchema.node('doc', null, [
        styledSchema.node('paragraph', { styleName: 'BoldStyle' }, [
          styledSchema.text('on ', [csMark({ bold: true })]),
          // The italic flag keeps the text node distinct after the toggle.
          styledSchema.text('off', [csMark({ italic: true })]),
        ]),
      ]);
      const state = createStyledState({
        schema: styledSchema,
        doc,
        selection: TextSelection.create(doc, 1, doc.content.size - 1),
      });
      let dispatched = null;
      new MarkToggleCommand('bold').execute(state, (tr) => {
        dispatched = tr;
      });
      const [flagged, unflagged] = textNodesOf(dispatched.doc);
      expect(csMarkOf(flagged)?.attrs.bold).toBe(false);
      expect(csMarkOf(unflagged)?.attrs.bold).toBe(false);
      expect(csMarkOf(unflagged)?.attrs.italic).toBe(true);
    });

    it('only suppresses the flag that maps to the style decoration', () => {
      const doc = styledSchema.node('doc', null, [
        styledSchema.node('paragraph', { styleName: 'UnderlineStyle' }, [
          styledSchema.text('styled', [csMark({ bold: true })]),
        ]),
      ]);
      const state = createStyledState({
        schema: styledSchema,
        doc,
        selection: TextSelection.create(doc, 1, doc.content.size - 1),
      });
      let dispatched = null;
      new MarkToggleCommand('bold').execute(state, (tr) => {
        dispatched = tr;
      });
      // The paragraph style applies underline, not bold — the bold flag is
      // removed instead of recorded as a meaningless suppression.
      expect(csMarkOf(dispatched.doc.nodeAt(1))).toBeUndefined();
    });

    it('stores flag:false at the cursor when the paragraph style applies the decoration', () => {
      const doc = styledSchema.node('doc', null, [
        styledSchema.node('paragraph', { styleName: 'BoldStyle' }, [
          styledSchema.text('bold', [csMark({ bold: true })]),
        ]),
      ]);
      const state = createStyledState({
        schema: styledSchema,
        doc,
        selection: TextSelection.create(doc, 2),
      });
      let dispatched = null;
      new MarkToggleCommand('bold').execute(state, (tr) => {
        dispatched = tr;
      });
      const stored = (dispatched.storedMarks ?? []).find(
        (m) => m.type.name === 'combinedStyle'
      );
      expect(stored?.attrs.bold).toBe(false);
    });

    it('removes the stored flag at the cursor when the paragraph style does not apply it', () => {
      const doc = styledSchema.node('doc', null, [
        styledSchema.node('paragraph', { styleName: 'PlainStyle' }, [
          styledSchema.text('plain', [csMark({ bold: true })]),
        ]),
      ]);
      const state = createStyledState({
        schema: styledSchema,
        doc,
        selection: TextSelection.create(doc, 2),
      });
      let dispatched = null;
      new MarkToggleCommand('bold').execute(state, (tr) => {
        dispatched = tr;
      });
      const stored = (dispatched.storedMarks ?? []).find(
        (m) => m.type.name === 'combinedStyle'
      );
      expect(stored).toBeUndefined();
    });

    it('re-toggles flag:false back to flag:true where the style applies the decoration', () => {
      const doc = styledSchema.node('doc', null, [
        styledSchema.node('paragraph', { styleName: 'BoldStyle' }, [
          styledSchema.text('off', [csMark({ bold: false })]),
        ]),
      ]);
      const state = createStyledState({
        schema: styledSchema,
        doc,
        selection: TextSelection.create(doc, 1, doc.content.size - 1),
      });
      let dispatched = null;
      new MarkToggleCommand('bold').execute(state, (tr) => {
        dispatched = tr;
      });
      // Without the re-toggle, !anyOn would route to the per-segment
      // !styleAppliesFlag path and re-write bold:false forever.
      expect(csMarkOf(dispatched.doc.nodeAt(1))?.attrs.bold).toBe(true);
    });

    it('preserves other flags when re-toggling flag:false to true', () => {
      const doc = styledSchema.node('doc', null, [
        styledSchema.node('paragraph', { styleName: 'BoldStyle' }, [
          styledSchema.text('off', [csMark({ bold: false, italic: true })]),
        ]),
      ]);
      const state = createStyledState({
        schema: styledSchema,
        doc,
        selection: TextSelection.create(doc, 1, doc.content.size - 1),
      });
      let dispatched = null;
      new MarkToggleCommand('bold').execute(state, (tr) => {
        dispatched = tr;
      });
      const mark = csMarkOf(dispatched.doc.nodeAt(1));
      expect(mark?.attrs.bold).toBe(true);
      expect(mark?.attrs.italic).toBe(true);
    });
  });

  it('should not render label', () => {
    expect(plugin.renderLabel()).toBeNull();
  });
});
