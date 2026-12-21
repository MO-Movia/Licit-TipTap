/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {
  toggleList,
  unwrapNodesFromListInternal,
  wrapItemsWithListInternal,
  wrapNodesWithList,
  wrapNodesWithListInternal,
} from './toggleList';
import { Node, NodeType, Schema } from '@tiptap/pm/model';
import { Transform } from '@tiptap/pm/transform';
import { SelectionMemo } from './transformAndPreserveTextSelection';
import { EditorState, TextSelection } from '@tiptap/pm/state';

describe('toggleList', () => {
  let schema;
  let trr;
  beforeEach(() => {
    schema = new Schema({
      nodes: {
        doc: { content: 'text*' },
        text: {},
      },
      marks: {
        bold: {},
      },
    });

    trr = document.createElement('tr');
    // Add some descendant nodes for testing
    trr.innerHTML = '<td>Cell 1</td><td>Cell 2</td><td>Cell 3</td>';
  });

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

  // Create a dummy document using the defined schema
  const dummyDoc = mySchema.node('doc', null, [
    mySchema.node('heading', { lineSpacing: 'test' }, [
      mySchema.text('Heading 1'),
    ]),
    mySchema.node('paragraph', { lineSpacing: 'test' }, [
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

  it('should be selection is not there or doc is not there', () => {
    const tr = {
      selection: { from: 1, to: 2 },
    } as unknown as Transform;
    const listNodeType = {} as unknown as NodeType;
    const test = toggleList(tr, schema, listNodeType, 'bold');
    expect(test).toBe(tr);
  });
  it('should be selection is not there or doc is not there (case 2)', () => {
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

    // Create a dummy document using the defined schema
    const dummyDoc = mySchema.node('doc', null, [
      mySchema.node('heading', { lineSpacing: 'test' }, [
        mySchema.text('Heading 1'),
      ]),
      mySchema.node('paragraph', { lineSpacing: 'test' }, [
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
    const tr = {
      selection: { from: 0, to: 1 },
      doc: dummyDoc,
      setSelection: () => {
        return tr;
      },
    } as unknown as Transform;
    const listNodeType = {} as unknown as NodeType;
    const test = toggleList(tr, schema, listNodeType, 'bold');
    expect(test).toBe(tr);
  });
  it('should handle toggleList', () => {
    const tr = {
      selection: { from: 1, to: 2 },
      doc: dummyDoc,
    } as unknown as Transform;
    const listNodeType = {} as unknown as NodeType;
    const test = toggleList(tr, schema, listNodeType, 'bold');
    expect(test).toBe(tr);
  });
  it('should handle toggleList when selecton.from is 0 and to is not 0', () => {
    const tr = {
      selection: { from: 10, to: 1 },
      doc: dummyDoc,
      setSelection: () => {},
    } as unknown as Transform;
    const listNodeType = {} as unknown as NodeType;
    const test = toggleList(tr, schema, listNodeType, 'bold');
    expect(test).toBe(tr);
  });

  describe('wrapItemsWithListInternal', () => {
    const items = [
      {
        node: { id: 1, name: 'Node 1', marks: 'fg' } as unknown as Node,
        pos: 2,
      },
    ];

    it('should wrap items with a list', () => {
      const tr = {} as unknown as Transform;
      const sc = { nodes: {} } as unknown as Schema;
      const list_node = {} as unknown as NodeType;

      const test = wrapItemsWithListInternal(tr, sc, list_node, items, '');

      expect(test).toBeDefined();
    });

    it('should return the transform  when paragraph is there', () => {
      const tr = {} as unknown as Transform;
      const sc = { nodes: { paragraph: {} } } as unknown as Schema;
      const list_node = {} as unknown as NodeType;

      const test = wrapItemsWithListInternal(tr, sc, list_node, items, '');

      expect(test).toBeDefined();
    });

    it('should return the transform  when both paragraph and listitem is there', () => {
      const tr = {
        setNodeMarkup: (_a) => {
          return {
            setNodeMarkup: (_a) => {
              return {
                doc: {
                  nodeAt: (_b) => {
                    return;
                  },
                },
              };
            },
            doc: {
              nodeAt: (_b) => {
                return;
              },
            },
          };
        },
        doc: {
          nodeAt: (_b) => {
            return;
          },
        },
      } as unknown as Transform;
      const sc = {
        nodes: { paragraph: {}, list_item: {} },
      } as unknown as Schema;
      const list_node = {} as unknown as NodeType;

      const test = wrapItemsWithListInternal(tr, sc, list_node, items, '');

      expect(test).toBeDefined();
    });

    it('should return the transform if not equal to firstNode and lastNode', () => {
      const tr = {
        setNodeMarkup: (_a) => {
          return {
            setNodeMarkup: (_a) => {
              return {
                doc: {
                  nodeAt: (_b) => {
                    return;
                  },
                },
              };
            },
            doc: {
              nodeAt: (_b) => {
                return { attrs: { id: null } };
              },
            },
          };
        },
        doc: dummyDoc,
      } as unknown as Transform;
      const sc = {
        nodes: { paragraph: {}, list_item: {} },
      } as unknown as Schema;
      const list_node = {} as unknown as NodeType;

      const test = wrapItemsWithListInternal(tr, sc, list_node, items, '');

      expect(test).toBeDefined();
    });
    it('should return the transform if not equal to firstNode and lastNode (case 2)', () => {
      const schema = new Schema({
        nodes: {
          doc: { content: 'block+' },
          paragraph: { content: 'inline*', group: 'block' },
          heading: { content: 'inline*', marks: '_', group: 'block' },
          text: { group: 'inline' },
        },
        marks: {},
      });

      // Sample document for testing
      const sampleDocument = schema.nodeFromJSON({
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: 'This is a sample ProseMirror document with ',
              },
            ],
          },
          {
            type: 'heading',
            attrs: { id: {} },
            content: [{ type: 'text', text: 'A Heading' }],
          },
        ],
      });

      // Create a document using the schema.

      const doc1 = sampleDocument;
      vi.spyOn(doc1, 'nodeAt').mockReturnValueOnce({
        attrs: { id: {} },
      } as unknown as Node);
      const tr = {
        setNodeMarkup: (_a) => {
          return {
            setNodeMarkup: (_a) => {
              return {
                doc: {
                  nodeAt: (_b) => {
                    return;
                  },
                },
              };
            },
            doc: doc1,
          };
        },
        doc: dummyDoc,
      } as unknown as Transform;
      const sc = {
        nodes: { paragraph: {}, list_item: {} },
      } as unknown as Schema;
      const list_node = {} as unknown as NodeType;

      const test = wrapItemsWithListInternal(tr, sc, list_node, items, '');

      expect(test).toBeDefined();
    });

    it('should return initial transform when items array is empty', () => {
      const tr = {} as unknown as Transform;
      const sc = {
        nodes: { paragraph: {}, list_item: {} },
      } as unknown as Schema;
      const list_node = {} as unknown as NodeType;
      const test = wrapItemsWithListInternal(tr, sc, list_node, [], '');
      expect(test).toBe(tr);
    });
  });

  describe('wrapNodesWithListInternal additional branches', () => {
    it('returns original transform when no listable nodes are found', () => {
      const localSchema = new Schema({
        nodes: {
          doc: { content: 'block+' },
          paragraph: { content: 'text*', group: 'block' },
          table: { content: 'table_row+', group: 'block' },
          table_row: { content: 'table_cell+' },
          table_cell: { content: 'paragraph+' },
          text: { group: 'inline' },
        },
      });
      const doc = localSchema.node('doc', null, [
        localSchema.node('table', null, [
          localSchema.node('table_row', null, [
            localSchema.node('table_cell', null, [
              localSchema.node('paragraph', null, [localSchema.text('x')]),
            ]),
          ]),
        ]),
      ]);
      const editorState = EditorState.create({
        schema: localSchema,
        doc,
        selection: TextSelection.create(doc, 1, Math.max(1, doc.content.size)),
      });
      const state = {
        tr: editorState.tr as unknown as Transform,
        schema: localSchema,
      };
      const listNodeType = localSchema.nodes.paragraph;
      const result = wrapNodesWithListInternal(state, listNodeType, 'disc');
      expect(result).toBe(state.tr);
    });

    it('handles list nodes and paragraphs when wrapping', () => {
      const localSchema = new Schema({
        nodes: {
          doc: { content: 'block+' },
          paragraph: { content: 'text*', group: 'block' },
          heading: { content: 'text*', group: 'block' },
          bullet_list: { content: 'list_item+', group: 'block' },
          ordered_list: { content: 'list_item+', group: 'block' },
          list_item: { content: 'paragraph', group: 'block' },
          table: { content: 'table_row+', group: 'block' },
          table_row: { content: 'table_cell+' },
          table_cell: { content: 'paragraph+' },
          text: { group: 'inline' },
        },
      });
      const doc = localSchema.node('doc', null, [
        localSchema.node('paragraph', null, [localSchema.text('a')]),
        localSchema.node('bullet_list', null, [
          localSchema.node('list_item', null, [
            localSchema.node('paragraph', null, [localSchema.text('b')]),
          ]),
        ]),
        localSchema.node('table', null, [
          localSchema.node('table_row', null, [
            localSchema.node('table_cell', null, [
              localSchema.node('paragraph', null, [localSchema.text('c')]),
            ]),
          ]),
        ]),
        localSchema.node('heading', null, [localSchema.text('d')]),
      ]);
      const state = EditorState.create({
        schema: localSchema,
        doc,
        selection: TextSelection.create(doc, 1, Math.max(1, doc.content.size)),
      });
      const memoWithTr = {
        tr: state.tr as unknown as Transform,
        schema: localSchema,
      };
      const listNodeType = localSchema.nodes.ordered_list;
      const result = wrapNodesWithListInternal(
        memoWithTr,
        listNodeType,
        'decimal'
      );
      expect(result).toBeDefined();
    });
  });
});
describe('wrapNodesWithListInternal', () => {
  it('should handle wrapNodesWithListInternal', () => {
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

    // Create a dummy document using the defined schema
    const dummyDoc = mySchema.node('doc', null, [
      mySchema.node('heading', { lineSpacing: 'test' }, [
        mySchema.text('Heading 1'),
      ]),
      mySchema.node('paragraph', { lineSpacing: 'test' }, [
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
    dummyDoc.nodeAt = () => {
      return {} as unknown as Node;
    };
    const tr = {
      selection: { from: 1, to: 2 },
      doc: dummyDoc,
      setNodeMarkup: () => {
        return {
          selection: { from: 1, to: 2 },
          doc: dummyDoc,
          setNodeMarkup: () => {
            return {};
          },
        } as unknown as Transform;
      },
    } as unknown as Transform;
    const memo = { tr: tr, schema: mySchema };
    expect(wrapNodesWithListInternal(memo, null, 'test')).toBeDefined();
  });
});
describe('unwrapNodesFromListInternal', () => {
  it('should handle unwrapNodesFromListInternal', () => {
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

    // Create a dummy document using the defined schema
    const dummyDoc = mySchema.node('doc', null, [
      mySchema.node('heading', { lineSpacing: 'test' }, [
        mySchema.text('Heading 1'),
      ]),
      mySchema.node('paragraph', { lineSpacing: 'test' }, [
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
    dummyDoc.nodeAt = () => {
      return {} as unknown as Node;
    };
    const trA = {
      selection: { from: 1, to: 2 },
      doc: null,
      setNodeMarkup: () => {
        return {
          selection: { from: 1, to: 2 },
          doc: dummyDoc,
          setNodeMarkup: () => {
            return {};
          },
        } as unknown as Transform;
      },
    } as unknown as Transform;
    const memo = { tr: trA, schema: mySchema };
    expect(unwrapNodesFromListInternal(memo, 0)).toBeDefined();

    dummyDoc.nodeAt = () => {
      return {} as unknown as Node;
    };
    const trAb = {
      selection: { from: 1, to: 2 },
      doc: dummyDoc,
      setNodeMarkup: () => {
        return {
          selection: { from: 1, to: 2 },
          doc: dummyDoc,
          setNodeMarkup: () => {
            return {};
          },
        } as unknown as Transform;
      },
    } as unknown as Transform;
    const memo1 = {
      tr: trAb,
      schema: { nodes: [] },
    } as unknown as SelectionMemo;
    expect(unwrapNodesFromListInternal(memo1, 0)).toBeDefined();
  });
});
describe('wrapNodesWithList', () => {
  it('should handle wrapNodesWithList', () => {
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

    // Create a dummy document using the defined schema
    const dummyDoc = mySchema.node('doc', null, [
      mySchema.node('heading', { lineSpacing: 'test' }, [
        mySchema.text('Heading 1'),
      ]),
      mySchema.node('paragraph', { lineSpacing: 'test' }, [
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
    dummyDoc.nodeAt = () => {
      return {} as unknown as Node;
    };
    const tr = {
      getMeta: () => {
        return {};
      },
      selection: { from: 1, to: 2 },
      doc: dummyDoc,
      setNodeMarkup: () => {
        return {
          selection: { from: 1, to: 2 },
          doc: dummyDoc,
          setNodeMarkup: () => {
            return {};
          },
        } as unknown as Transform;
      },
    } as unknown as Transform;
    expect(wrapNodesWithList(tr, mySchema, null, 'test')).toBeDefined();
  });
});

describe('wrapNodesWithListInternal with nodetype', () => {
  let mockMemo;
  let mockTransaction;
  let mockSchema;

  beforeEach(() => {
    mockTransaction = {
      doc: {
        nodesBetween: vi.fn((_from, _to, callback) => {
          callback({ type: { name: 'paragraph' }, attrs: {}, marks: [] }, 0);
        }),
      },
      selection: {
        from: 0,
        to: 1,
      },
      setNodeMarkup: vi.fn().mockReturnThis(),
    };

    mockSchema = {
      nodes: {
        paragraph: {},
        heading: {},
      },
    };

    mockMemo = {
      schema: mockSchema,
      tr: mockTransaction,
    };
  });

  it('should wrap paragraph nodes with list correctly', () => {
    const list_node = {} as unknown as NodeType;
    const result = wrapNodesWithListInternal(mockMemo, list_node, 'disc');
    expect(result).toBe(mockTransaction);
  });
  it('should wrap paragraph nodes with list correctly (case 2)', () => {
    const mySchema = new Schema({
      nodes: {
        doc: { content: 'block+' },
        paragraph: {
          content: 'text*',
          group: 'block',
          parseDOM: [{ tag: 'p' }],
          toDOM: () => ['p', 0],
        },
        text: { group: 'inline' },
        bullet_list: {
          group: 'block',
          content: 'list_item+',
          parseDOM: [{ tag: 'ul' }],
          toDOM: () => ['ul', 0],
        },
        list_item: {
          group: 'block',
          content: 'paragraph block*',
          parseDOM: [{ tag: 'li' }],
          toDOM: () => ['li', 0],
        },
      },
      marks: {
        strong: {
          parseDOM: [{ tag: 'strong' }],
          toDOM: () => ['strong'],
        },
      },
    });

    // JSON representation of a ProseMirror document containing a `bullet_list`
    const jsonDoc = {
      type: 'doc',
      content: [
        {
          type: 'bullet_list',
          content: [
            {
              type: 'list_item',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: 'First item' }],
                },
              ],
            },
            {
              type: 'list_item',
              content: [
                {
                  type: 'paragraph',
                  content: [
                    {
                      type: 'text',
                      text: 'Second item',
                      marks: [{ type: 'strong' }],
                    },
                  ],
                },
              ],
            },
            {
              type: 'list_item',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: 'Third item' }],
                },
              ],
            },
          ],
        },
      ],
    };

    // Convert JSON into a ProseMirror Node
    const docNode = mySchema.nodeFromJSON(jsonDoc);

    mockTransaction = {
      doc: docNode,
      selection: {
        from: 0,
        to: 14,
      },
      setNodeMarkup: vi.fn().mockReturnThis(),
    };
    mockMemo = {
      schema: mockSchema,
      tr: mockTransaction,
    };
    const list_node = {} as unknown as NodeType;
    const result = wrapNodesWithListInternal(mockMemo, list_node, 'disc');
    expect(result).toBe(mockTransaction);
  });

  it('should return original transaction if no valid nodes are found', () => {
    mockTransaction.doc.nodesBetween = vi.fn((_from, _to, callback) => {
      callback({ type: { name: 'image' } }, 0);
    });
    const list_node = {} as unknown as NodeType;
    const result = wrapNodesWithListInternal(mockMemo, list_node, 'decimal');
    expect(result).toBe(mockTransaction);
  });

  it('should handle newselection and modify the range', () => {
    const list_node = {} as unknown as NodeType;
    wrapNodesWithListInternal(mockMemo, list_node, 'disc', null);

    expect(mockTransaction.doc.nodesBetween).toHaveBeenCalledWith(
      0,
      1,
      expect.any(Function)
    );
  });

  it('should not modify the transaction if no valid lists are found', () => {
    mockTransaction.doc.nodesBetween = vi.fn((_from, _to, callback) => {
      callback({ type: { name: 'heading' } }, 0);
    });
    const list_node = {} as unknown as NodeType;
    const result = wrapNodesWithListInternal(mockMemo, list_node, 'disc');
    expect(result).toBe(mockTransaction);
  });
});
