/**
 * @license MIT
 * @copyright Copyright 2025 Modus Operandi Inc. All Rights Reserved.
 */

import { EditorState, TextSelection } from '@tiptap/pm/state';
import { Transform } from '@tiptap/pm/transform';
import { EditorView } from '@tiptap/pm/view';
import { UICommand } from '../../core';
import TableInsertCommand from './tableInsertCommand';
import TableDetailsCommand from './TableDetailsCommand';
import { Node as ProseMirrorNode, Schema } from '@tiptap/pm/model';
import { Editor } from '@tiptap/core';
import { getEditorRuntime } from '../../commands/runtimePlugin';

import type { Mock } from 'vitest';
vi.mock('../uiHost', () =>
  mockModule(() => ({
    getUiHost: vi.fn(() => ({
      promptTableGrid: vi.fn(() => Promise.resolve('mocked value')),
    })),
  }))
);

vi.mock('nullthrows', () => mockModule(() => vi.fn(<T>(val: T) => val)));

vi.mock('../../commands/runtimePlugin', () =>
  mockModule(() => ({
    getEditorRuntime: vi.fn(),
    createRuntimePlugin: vi.fn(() => ({})),
    RUNTIME_PLUGIN_KEY: {},
  }))
);

describe('TableInsertCommand', () => {
  let command;
  let editorState;
  let view;
  let dispatchMock;
  let viewMock;

  // Mock state and selection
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

  beforeEach(() => {
    command = new TableInsertCommand();
    editorState = {
      doc: dummyDoc,
      schema: mySchema,
      selection: {
        from: 0,
        to: 0,
        $head: {
          depth: 1,
          node: vi.fn(() => ({ type: { spec: { tableRole: '' } } })),
        },
      },
    };
    view = {};
    // Create a mock for close method
  });

  it('should enable the command when the selection is valid', () => {
    editorState.selection = TextSelection.create(editorState.doc, 0, 0);

    const result = command.isEnabled(editorState);
    expect(result).toBe(true);
  });

  it('should disable the command if selection is inside a table', () => {
    editorState.selection = TextSelection.create(editorState.doc, 0, 0);
    editorState.selection.$head.depth = 1;
    editorState.selection.$head.node = vi.fn().mockReturnValueOnce({
      type: { spec: { tableRole: 'row' } },
    });
    const result = command.isEnabled(editorState);
    expect(result).toBe(false);
  });

  it('should return to if the target is not htnl element', () => {
    editorState.selection = {};

    const result = command.isEnabled(editorState);
    expect(result).toBe(false);
  });

  it('waitForUserInput should create a pop-up and resolve', async () => {
    const state = {
      plugins: [],
      selection: { from: 1, to: 2 },
      schema: { marks: { 'mark-text-color': 'mark-text-color' } },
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

    // Mock DOM element to be returned by getElementById
    const mockElement = document.createElement('div');
    mockElement.id = 'parent-id';
    document.getElementById = vi.fn().mockReturnValue(mockElement);
    // Mock the offsetParent to simulate a parent element with an id
    Object.defineProperty(mockElement, 'offsetParent', {
      value: { id: 'parent-id' },
    });

    const _dispatch = vi.fn();
    const event_ = {
      currentTarget: mockElement,
    } as unknown as Event;

    const editorview = {} as unknown as EditorView;

    const result = command.waitForUserInput(
      state,
      _dispatch,
      editorview,
      event_
    );

    await expect(result).resolves.toBe('mocked value');

    expect(result).toBeDefined();
  });

  it('waitForUserInput should resolve with undefined if a prompt is pending', async () => {
    const eventMock = {
      currentTarget: document.createElement('div'),
      type: 'mouseenter',
    } as unknown as Event;
    command._pending = true;
    const result = await command.waitForUserInput(
      editorState,
      dispatchMock,
      viewMock,
      eventMock
    );
    expect(result).toBeUndefined();
  });

  it('should handle invalid target in waitForUserInput gracefully', async () => {
    const eventMock = {
      currentTarget: document.createElement('div'),
      type: 'mouseenter',
    } as unknown as Event;
    // Making the target null to simulate an invalid event
    Object.defineProperty(eventMock, 'currentTarget', {
      value: null,
      writable: true,
    });
    const result = await command.waitForUserInput(
      editorState,
      dispatchMock,
      viewMock,
      eventMock
    );
    expect(result).toBeUndefined();
  });

  it('should execute with user input', () => {
    const inputs = { rows: 3, cols: 3 };
    const insertTableMock = vi.fn().mockReturnValue(true);

    // Mock the getEditor function to return a mock editor
    UICommand.prototype.editor = {
      view: { focus: () => {}, dispatch: () => {} },
      commands: {
        redo: vi.fn(),
        setCellAttribute: vi.fn(),
        insertTable: insertTableMock,
      },
    } as unknown as Editor;

    const result = command.executeWithUserInput(
      editorState,
      undefined,
      view,
      inputs
    );

    expect(result).toBe(true);
    expect(insertTableMock).toHaveBeenCalledWith({ rows: 3, cols: 3 });
  });

  it('should return false if no user input is provided', () => {
    const result = command.executeWithUserInput(editorState);
    expect(result).toBe(false);
  });

  it('should detect and handle a mouse enter event', () => {
    const mouseEnterEvent = new MouseEvent('mouseenter');
    const result = command.shouldRespondToUIEvent(mouseEnterEvent);
    expect(result).toBe(true);
  });

  it('should not respond to non-mouseenter events', () => {
    const clickEvent = new MouseEvent('click');
    const result = command.shouldRespondToUIEvent(clickEvent);
    expect(result).toBe(false);
  });

  it('should handle cancel', () => {
    const result = command.cancel();
    expect(result).toBeNull();
  });

  it('should handle executeCustomStyleForTable', () => {
    const mockState = {} as EditorState;
    const mockTransform = {} as Transform;
    const result = command.executeCustomStyleForTable(mockState, mockTransform);
    expect(result).toBe(mockTransform);
  });

  describe('executeCustom', () => {
    it('should return the given Transform', () => {
      const mockTransform = {} as Transform;
      const result = command.executeCustom(editorState, mockTransform, 0, 1);
      expect(result).toBe(mockTransform);
    });
  });
});

type MockEditorView = EditorView & {
  dispatch: Mock;
  focus: Mock;
};

type TableEditorResultInput = Parameters<
  TableDetailsCommand['getApplyChanges']
>[0];

const schema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    text: { group: 'inline' },
    paragraph: {
      attrs: {
        align: { default: null },
        lineSpacing: { default: null },
        overriddenAlign: { default: null },
        overriddenAlignValue: { default: null },
        overriddenLineSpacing: { default: null },
        overriddenLineSpacingValue: { default: null },
      },
      content: 'inline*',
      group: 'block',
    },
    table: {
      attrs: {
        noOfColumns: { default: null },
        tableHeight: { default: null },
      },
      content: 'table_row+',
      group: 'block',
      tableRole: 'table',
    },
    table_row: {
      attrs: {
        rowHeight: { default: null },
        rowWidth: { default: null },
      },
      content: 'table_cell+',
      tableRole: 'row',
    },
    table_cell: {
      attrs: {
        colspan: { default: 1 },
        rowspan: { default: 1 },
        colwidth: { default: null },
        cellWidth: { default: null },
        cellStyle: { default: null },
        fontSize: { default: null },
        fontSizeOverridden: { default: null },
        fontName: { default: null },
        fontNameOverridden: { default: null },
        fontWeight: { default: null },
        fontWeightOverridden: { default: null },
        fontStyle: { default: null },
        fontStyleOverridden: { default: null },
        textDecoration: { default: null },
        textDecorationOverridden: { default: null },
        textColor: { default: null },
        textColorOverridden: { default: null },
        backgroundColor: { default: null },
        backgroundColorOverridden: { default: null },
        letterSpacing: { default: null },
        letterSpacingOverridden: { default: null },
        lineHeight: { default: null },
        lineHeightOverridden: { default: null },
        textAlign: { default: null },
        textAlignOverridden: { default: null },
        verticalAlign: { default: null },
        verticalAlignOverridden: { default: null },
        paddingTop: { default: null },
        paddingRight: { default: null },
        paddingBottom: { default: null },
        paddingLeft: { default: null },
        marginTop: { default: null },
        MarginBottom: { default: null },
        borderTop: { default: null },
        borderTopWidth: { default: null },
        borderTopStyle: { default: null },
        borderTopColor: { default: null },
        borderBottom: { default: null },
        borderBottomWidth: { default: null },
        borderBottomStyle: { default: null },
        borderBottomColor: { default: null },
        borderLeft: { default: null },
        borderLeftWidth: { default: null },
        borderLeftStyle: { default: null },
        borderLeftColor: { default: null },
        borderRight: { default: null },
        borderRightWidth: { default: null },
        borderRightStyle: { default: null },
        borderRightColor: { default: null },
      },
      content: 'paragraph+',
      tableRole: 'cell',
    },
    blockquote: {
      content: 'paragraph+',
      group: 'block',
    },
  },
  marks: {
    strong: {
      attrs: { overridden: { default: false } },
      toDOM: (mark) => ['strong', { overridden: mark.attrs.overridden }, 0],
    },
    em: {
      attrs: { overridden: { default: false } },
      toDOM: (mark) => ['em', { overridden: mark.attrs.overridden }, 0],
    },
    underline: {
      attrs: { overridden: { default: false } },
      toDOM: (mark) => ['u', { overridden: mark.attrs.overridden }, 0],
    },
    'mark-font-size': {
      attrs: {
        pt: { default: null },
        overridden: { default: false },
      },
      toDOM: (mark) => [
        'span',
        {
          style: `font-size: ${mark.attrs.pt}pt`,
          overridden: mark.attrs.overridden,
        },
        0,
      ],
    },
    'mark-font-type': {
      attrs: {
        name: { default: null },
        overridden: { default: false },
      },
      toDOM: (mark) => [
        'span',
        {
          style: `font-family: ${mark.attrs.name}`,
          overridden: mark.attrs.overridden,
        },
        0,
      ],
    },
    'mark-text-color': {
      attrs: {
        color: { default: null },
        overridden: { default: false },
      },
      toDOM: (mark) => [
        'span',
        {
          style: `color: ${mark.attrs.color}`,
          overridden: mark.attrs.overridden,
        },
        0,
      ],
    },
    'mark-letter-spacing': {
      attrs: {
        letterSpacing: { default: null },
        overridden: { default: false },
      },
      toDOM: (mark) => [
        'span',
        {
          style: `letter-spacing: ${mark.attrs.letterSpacing}`,
          overridden: mark.attrs.overridden,
        },
        0,
      ],
    },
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

function createTableDoc(): ProseMirrorNode {
  const p = (text: string) =>
    schema.nodes.paragraph.create(null, schema.text(text));
  const cell = (text: string) =>
    schema.nodes.table_cell.create(null, [p(text)]);
  const row = (first: string, second: string) =>
    schema.nodes.table_row.create(null, [cell(first), cell(second)]);

  return schema.nodes.doc.create(null, [
    schema.nodes.table.create({ noOfColumns: 2, tableHeight: '120px' }, [
      row('a', 'b'),
      row('c', 'd'),
    ]),
  ]);
}

function createMixedColspanTableDoc(): ProseMirrorNode {
  const p = (text: string) =>
    schema.nodes.paragraph.create(null, schema.text(text));
  const cell = (
    text: string,
    colspan: number,
    colwidth: number[],
    cellWidth: string
  ) =>
    schema.nodes.table_cell.create({ colspan, colwidth, cellWidth }, [p(text)]);

  return schema.nodes.doc.create(null, [
    schema.nodes.table.create({ noOfColumns: 3 }, [
      schema.nodes.table_row.create(null, [
        cell('spanning', 2, [40, 60], '100px'),
        cell('right', 1, [70], '70px'),
      ]),
      schema.nodes.table_row.create(null, [
        cell('left', 1, [40], '40px'),
        cell('lower-spanning', 2, [60, 70], '130px'),
      ]),
    ]),
  ]);
}

function findTextPos(doc: ProseMirrorNode, text: string): number {
  let found = -1;
  doc.descendants((node, pos) => {
    if (node.isText && node.text === text) {
      found = pos;
      return false;
    }
    return true;
  });
  return found;
}

function findFirstNode(
  doc: ProseMirrorNode,
  typeName: string
): ProseMirrorNode | null {
  let found: ProseMirrorNode | null = null;
  doc.descendants((node) => {
    if (found) {
      return false;
    }

    if (node.type.name === typeName) {
      found = node;
      return false;
    }
    return true;
  });
  return found;
}

function findNodeRefs(
  doc: ProseMirrorNode,
  typeName: string
): { pos: number; start: number; node: ProseMirrorNode }[] {
  const refs: { pos: number; start: number; node: ProseMirrorNode }[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name === typeName) {
      refs.push({ pos, start: pos + 1, node });
    }
    return true;
  });
  return refs;
}

function createState(doc = createTableDoc(), text = 'a'): EditorState {
  return EditorState.create({
    doc,
    schema,
    selection: TextSelection.create(doc, findTextPos(doc, text)),
  });
}

function createTableDom(): {
  table: HTMLTableElement;
  td: HTMLTableCellElement;
  text: Text;
} {
  const table = document.createElement('table');
  const tbody = document.createElement('tbody');
  const tr = document.createElement('tr');
  const td = document.createElement('td');
  const text = document.createTextNode('a');
  td.style.backgroundColor = 'rgb(255, 255, 255)';
  td.style.fontSize = '15px';
  td.appendChild(text);
  tr.appendChild(td);
  tbody.appendChild(tr);
  table.appendChild(tbody);
  table.getBoundingClientRect = vi.fn(
    () => ({ width: 222, height: 111 }) as DOMRect
  );
  td.getBoundingClientRect = vi.fn(
    () => ({ width: 55, height: 44 }) as DOMRect
  );
  return { table, td, text };
}

function createView(state = createState()): MockEditorView {
  const { table, text } = createTableDom();
  return {
    state,
    dispatch: vi.fn(),
    focus: vi.fn(),
    domAtPos: vi.fn((pos: number) => {
      if (pos === state.selection.from) {
        return { node: text, offset: 0 };
      }
      return { node: table, offset: 0 };
    }),
  } as unknown as MockEditorView;
}

describe('TableDetailsCommand', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (getEditorRuntime as Mock).mockReturnValue(undefined);
  });

  it('discovers regular and header cells from semantic table roles', () => {
    const command = new TableDetailsCommand();
    const semanticSchema = new Schema({
      nodes: {
        doc: { content: 'grid' },
        text: { group: 'inline' },
        paragraph: { content: 'inline*' },
        grid: { content: 'grid_row+', tableRole: 'table' },
        grid_row: {
          content: '(data_box | heading_box)+',
          tableRole: 'row',
        },
        data_box: { content: 'paragraph+', tableRole: 'cell' },
        heading_box: { content: 'paragraph+', tableRole: 'header_cell' },
      },
    });

    expect(
      command
        .getNodeTypesByTableRole(semanticSchema, ['cell', 'header_cell'])
        .map((nodeType: { name: string }) => nodeType.name)
    ).toEqual(['data_box', 'heading_box']);

    const semanticDoc = semanticSchema.nodes.doc.create(null, [
      semanticSchema.nodes.grid.create(null, [
        semanticSchema.nodes.grid_row.create(null, [
          semanticSchema.nodes.heading_box.create(null, [
            semanticSchema.nodes.paragraph.create(
              null,
              semanticSchema.text('heading')
            ),
          ]),
        ]),
      ]),
    ]);
    expect(command.isEnabled(EditorState.create({ doc: semanticDoc }))).toBe(
      true
    );
  });

  it('ignores blank structural cells for text styles but includes their fill', () => {
    const command = new TableDetailsCommand();
    const blankCell = schema.nodes.table_cell.create(null, [
      schema.nodes.paragraph.create(),
    ]);
    const styledCell = schema.nodes.table_cell.create(
      {
        fontName: 'Times New Roman',
        fontSize: '10.7pt',
        fontWeight: 'bold',
        backgroundColor: '#bfebff',
      },
      [schema.nodes.paragraph.create(null, schema.text('Heading'))]
    );
    const doc = schema.nodes.doc.create(null, [
      schema.nodes.table.create({ noOfColumns: 2 }, [
        schema.nodes.table_row.create(null, [blankCell, styledCell]),
      ]),
    ]);
    const cells = findNodeRefs(doc, 'table_cell');

    const resolution = command.getSelectedCellsTypography(cells, null);

    expect(resolution.typography).toMatchObject({
      fontFamily: 'Times New Roman',
      fontSize: '10.7pt',
      bold: true,
      backgroundColor: '',
    });
    expect(resolution.mixed).toEqual({ backgroundColor: true });
  });

  it('resolves object-valued cell colors used by the table fill command', () => {
    const command = new TableDetailsCommand();

    const typography = command.getTypographyDialogData(
      {
        textColor: { color: 'hsl(0, 100%, 50%)' },
        backgroundColor: { color: '#bfebff' },
      },
      null
    );

    expect(typography).toMatchObject({
      textColor: 'hsl(0, 100%, 50%)',
      backgroundColor: '#bfebff',
    });
  });

  it('opens table editor through runtime with table, row and cell metadata', () => {
    const command = new TableDetailsCommand();
    const state = createState();
    const view = createView(state);
    const openTableEditorDialog = vi.fn();
    (getEditorRuntime as Mock).mockReturnValue({ openTableEditorDialog });

    expect(command.execute(state, vi.fn(), view)).toBe(true);

    expect(openTableEditorDialog).toHaveBeenCalled();
    const [data, applyResult, closeEditor] =
      openTableEditorDialog.mock.calls[0];
    expect(data.table).toMatchObject({
      tableWidth: '222',
      tableHeight: '111',
      tableWidthPx: 222,
      tableHeightPx: 111,
      selectedCellWidth: '55',
      selectedCellHeight: '44',
    });
    expect(data.metadata).toEqual({ totalRows: 2, totalColumns: 2 });
    expect(data.selectionMode).toBe('single');
    expect(data.typography).toMatchObject({
      fontFamily: 'inherit',
      fontSize: '11.25pt',
      bold: false,
      italic: false,
      underline: false,
      textColor: '#000000',
      backgroundColor: 'transparent',
      letterSpacing: '0px',
      lineHeight: 'normal',
      textAlign: 'left',
      verticalAlign: 'middle',
    });
    expect(data.fontOptions).toEqual([
      { label: 'Default Font', value: 'inherit' },
      { label: 'Aclonica', value: 'Aclonica' },
      { label: 'Acme', value: 'Acme' },
      { label: 'Alegreya', value: 'Alegreya' },
      { label: 'Arial', value: 'Arial' },
      { label: 'Arial Black', value: 'Arial Black' },
      { label: 'Georgia', value: 'Georgia' },
      { label: 'Tahoma', value: 'Tahoma' },
      { label: 'Times New Roman', value: 'Times New Roman' },
      { label: 'Times', value: 'Times' },
      { label: 'Verdana', value: 'Verdana' },
      { label: 'Courier New', value: 'Courier New' },
    ]);

    closeEditor();
    expect(view.focus).toHaveBeenCalled();

    view.focus.mockClear();
    applyResult({
      table: {
        tableWidth: '222px',
        tableHeight: '111px',
        selectedCellWidth: '66px',
        selectedCellHeight: '33px',
        pageOrientation: 'portrait',
      },
      borders: {
        targetEdges: ['top'],
        border: { style: 'solid', width: '2px', color: '#123456' },
        applyMode: 'cell',
      },
      typography: {
        fontFamily: 'Arial',
        fontSize: '12px',
        bold: true,
        italic: true,
        underline: true,
        textColor: '#111111',
        backgroundColor: '#eeeeee',
        letterSpacing: '1px',
        lineHeight: '1.2',
        textAlign: 'center',
        verticalAlign: 'top',
      },
      layout: {
        paddingTop: '2px',
        paddingRight: '3px',
        paddingBottom: '4px',
        paddingLeft: '5px',
        paddingLocked: false,
      },
      metadata: { totalRows: 2, totalColumns: 2 },
      selectionMode: 'single',
      changed: {
        typography: {
          fontFamily: true,
          fontSize: true,
          bold: true,
          italic: true,
          underline: true,
          textColor: true,
          backgroundColor: true,
          letterSpacing: true,
          lineHeight: true,
          textAlign: true,
          verticalAlign: true,
        },
        layout: {
          paddingTop: true,
          paddingRight: true,
          paddingBottom: true,
          paddingLeft: true,
        },
        table: {
          tableHeight: true,
          selectedCellWidth: true,
          selectedCellHeight: true,
        },
      },
    });

    expect(view.dispatch).toHaveBeenCalledTimes(1);
    const dispatchedTr = view.dispatch.mock.calls[0][0] as Transform;
    const updatedDoc = dispatchedTr.doc;
    const updatedTable = findFirstNode(updatedDoc, 'table');
    const updatedRow = findFirstNode(updatedDoc, 'table_row');
    const updatedCell = findFirstNode(updatedDoc, 'table_cell');
    const updatedParagraph = findFirstNode(updatedDoc, 'paragraph');
    const updatedText = updatedDoc.nodeAt(findTextPos(updatedDoc, 'a'));

    expect(updatedTable?.attrs).toMatchObject({
      noOfColumns: 2,
      tableHeight: '111px',
    });
    expect(updatedRow?.attrs.rowHeight).toBe('33px');
    expect(updatedCell?.attrs).toMatchObject({
      colwidth: [66],
      cellWidth: '66px',
      fontName: 'Arial',
      fontSize: '12px',
      fontNameOverridden: true,
      fontSizeOverridden: true,
      fontWeight: 'bold',
      fontWeightOverridden: true,
      fontStyle: 'italic',
      fontStyleOverridden: true,
      textDecoration: 'underline',
      textDecorationOverridden: true,
      textColor: '#111111',
      textColorOverridden: true,
      backgroundColor: '#eeeeee',
      backgroundColorOverridden: true,
      letterSpacing: '1px',
      letterSpacingOverridden: true,
      lineHeight: '1.2',
      lineHeightOverridden: true,
      textAlign: 'center',
      textAlignOverridden: true,
      verticalAlign: 'top',
      verticalAlignOverridden: true,
      paddingTop: '2px',
      paddingRight: '3px',
      paddingBottom: '4px',
      paddingLeft: '5px',
      borderTop: '2px solid #123456',
      borderTopWidth: '2px',
      borderTopStyle: 'solid',
      borderTopColor: '#123456',
    });
    expect(updatedParagraph?.attrs).toMatchObject({
      align: 'center',
      lineSpacing: '1.2',
    });
    const updatedMarks = updatedText?.marks.map((mark) => ({
      type: mark.type.name,
      attrs: mark.attrs,
    }));
    expect(updatedMarks).toEqual(
      expect.arrayContaining([
        {
          type: 'mark-font-size',
          attrs: { pt: 9, overridden: false },
        },
        {
          type: 'mark-font-type',
          attrs: { name: 'Arial', overridden: false },
        },
        {
          type: 'mark-text-color',
          attrs: { color: '#111111', overridden: false },
        },
        {
          type: 'mark-letter-spacing',
          attrs: { letterSpacing: '1px', overridden: false },
        },
        {
          type: 'combinedStyle',
          attrs: { bold: true, italic: true, underline: true, strike: null },
        },
      ])
    );
    expect(view.focus).toHaveBeenCalledTimes(1);
  });

  it('does not apply font size when the dialog value is unchanged', () => {
    const command = new TableDetailsCommand();
    const state = createState();
    const view = createView(state);
    const openTableEditorDialog = vi.fn();
    (getEditorRuntime as Mock).mockReturnValue({ openTableEditorDialog });

    expect(command.execute(state, vi.fn(), view)).toBe(true);

    const [data, applyResult] = openTableEditorDialog.mock.calls[0];
    applyResult({
      table: {
        tableWidth: '222px',
        tableHeight: '111px',
        selectedCellWidth: '55px',
        selectedCellHeight: '44px',
        pageOrientation: 'portrait',
      },
      borders: {
        targetEdges: ['top'],
        border: { style: 'solid', width: '2px', color: '#123456' },
        applyMode: 'cell',
      },
      typography: data.typography,
      layout: {
        paddingTop: '4px',
        paddingRight: '4px',
        paddingBottom: '4px',
        paddingLeft: '4px',
        paddingLocked: true,
      },
      metadata: { totalRows: 2, totalColumns: 2 },
      selectionMode: 'single',
      changed: {
        typography: {},
        layout: {},
        table: {},
      },
    });

    const dispatchedTr = view.dispatch.mock.calls[0][0] as Transform;
    const updatedDoc = dispatchedTr.doc;
    const updatedCell = findFirstNode(updatedDoc, 'table_cell');
    const updatedText = updatedDoc.nodeAt(findTextPos(updatedDoc, 'a'));
    const updatedMarkTypes = updatedText?.marks.map((mark) => mark.type.name);

    expect(updatedCell?.attrs.borderTop).toBe('2px solid #123456');
    expect(updatedCell?.attrs.fontSize).toBeNull();
    expect(updatedCell?.attrs.fontSizeOverridden).toBeNull();
    expect(updatedCell?.attrs.fontName).toBeNull();
    expect(updatedCell?.attrs.lineHeight).toBeNull();
    expect(updatedCell?.attrs.textAlign).toBeNull();
    expect(updatedMarkTypes).not.toContain('mark-font-size');
    expect(updatedMarkTypes).not.toContain('mark-font-type');
    expect(updatedMarkTypes).not.toContain('mark-text-color');
    expect(updatedMarkTypes).not.toContain('mark-letter-spacing');
  });

  it('initializes table typography from effective cell content and preserves decimals', () => {
    const command = new TableDetailsCommand();
    const marks = [
      schema.marks['mark-font-type'].create({
        name: 'Tahoma',
        overridden: false,
      }),
      schema.marks['mark-font-size'].create({ pt: 10.7, overridden: true }),
      schema.marks['mark-text-color'].create({
        color: '#123456',
        overridden: false,
      }),
      schema.marks.strong.create({ overridden: false }),
    ];
    const paragraph = schema.nodes.paragraph.create(
      { align: 'center', lineSpacing: '1.15' },
      schema.text('formatted', marks)
    );
    const cell = schema.nodes.table_cell.create(
      { backgroundColor: '#bfebff', backgroundColorOverridden: true },
      [paragraph]
    );
    const doc = schema.nodes.doc.create(null, [
      schema.nodes.table.create({ noOfColumns: 1 }, [
        schema.nodes.table_row.create(null, [cell]),
      ]),
    ]);
    const state = createState(doc, 'formatted');
    const view = createView(state);
    const openTableEditorDialog = vi.fn();
    (getEditorRuntime as Mock).mockReturnValue({ openTableEditorDialog });

    expect(command.execute(state, vi.fn(), view)).toBe(true);

    const [data] = openTableEditorDialog.mock.calls[0];
    expect(data.typography).toMatchObject({
      fontFamily: 'Tahoma',
      fontSize: '10.7pt',
      bold: false,
      textColor: '#123456',
      backgroundColor: '#bfebff',
      lineHeight: '1.15',
      textAlign: 'center',
    });
  });

  it('marks differing selected-cell typography as mixed', () => {
    const command = new TableDetailsCommand();
    const makeCell = (fontSize: number) =>
      schema.nodes.table_cell.create(null, [
        schema.nodes.paragraph.create(
          null,
          schema.text('cell', [
            schema.marks['mark-font-size'].create({ pt: fontSize }),
          ])
        ),
      ]);
    const doc = schema.nodes.doc.create(null, [
      schema.nodes.table.create({ noOfColumns: 2 }, [
        schema.nodes.table_row.create(null, [makeCell(10.7), makeCell(12)]),
      ]),
    ]);
    const tableRef = command.getParentNodeRef(
      createState(doc, 'cell').selection,
      schema.nodes.table
    );
    const cells = findNodeRefs(doc, 'table_cell');
    if (!tableRef) {
      throw new Error('Expected table ref for mixed-value test');
    }

    const data = command.buildTableEditorDialogData(
      { table: tableRef, row: null, cell: cells[0], cells },
      { width: 100, height: 40 } as DOMRect
    );

    expect(data.typography?.fontSize).toBe('');
    expect(data.mixed?.typography?.fontSize).toBe(true);
  });

  it('preserves unselected font size without adding an override mark', () => {
    const command = new TableDetailsCommand();
    const staleCell = schema.nodes.table_cell.create({ fontSize: '15px' }, [
      schema.nodes.paragraph.create(null, schema.text('stale')),
    ]);
    const doc = schema.nodes.doc.create(null, [
      schema.nodes.table.create({ noOfColumns: 1, tableHeight: '120px' }, [
        schema.nodes.table_row.create(null, [staleCell]),
      ]),
    ]);
    const state = createState(doc, 'stale');
    const view = createView(state);
    const openTableEditorDialog = vi.fn();
    (getEditorRuntime as Mock).mockReturnValue({ openTableEditorDialog });

    expect(command.execute(state, vi.fn(), view)).toBe(true);

    const [data, applyResult] = openTableEditorDialog.mock.calls[0];
    applyResult({
      table: {
        tableWidth: '222px',
        tableHeight: '111px',
        selectedCellWidth: '55px',
        selectedCellHeight: '44px',
        pageOrientation: 'portrait',
      },
      borders: {
        targetEdges: ['top'],
        border: { style: 'solid', width: '2px', color: '#123456' },
        applyMode: 'cell',
      },
      typography: data.typography,
      layout: {
        paddingTop: '4px',
        paddingRight: '4px',
        paddingBottom: '4px',
        paddingLeft: '4px',
        paddingLocked: true,
      },
      metadata: { totalRows: 1, totalColumns: 1 },
      selectionMode: 'single',
      changed: {
        typography: {},
        layout: {},
        table: {},
      },
    });

    const dispatchedTr = view.dispatch.mock.calls[0][0] as Transform;
    const updatedCell = findFirstNode(dispatchedTr.doc, 'table_cell');
    const updatedText = dispatchedTr.doc.nodeAt(
      findTextPos(dispatchedTr.doc, 'stale')
    );
    const updatedMarkTypes = updatedText?.marks.map((mark) => mark.type.name);

    expect(updatedCell?.attrs.fontSize).toBe('15px');
    expect(updatedCell?.attrs.fontSizeOverridden).toBeNull();
    expect(updatedMarkTypes).not.toContain('mark-font-size');
  });

  it('returns false when execute cannot locate required context', () => {
    const command = new TableDetailsCommand();
    const doc = schema.nodes.doc.create(null, [
      schema.nodes.blockquote.create(null, [
        schema.nodes.paragraph.create(null, schema.text('outside')),
      ]),
    ]);
    const state = createState(doc, 'outside');
    const view = createView(state);
    view.domAtPos = vi.fn(() => ({
      node: document.createTextNode('x'),
      offset: 0,
    }));

    expect(command.execute(state, vi.fn(), null)).toBe(false);
    expect(command.execute(state, vi.fn(), view)).toBe(false);
  });

  it('covers lookup, DOM and normalization helper branches', async () => {
    const command = new TableDetailsCommand();
    const state = createState();
    const view = createView(state);

    expect(command.isActive(state)).toBe(false);
    expect(command.isEnabled(state)).toBe(true);
    await expect(
      command.waitForUserInput(state, vi.fn(), view, null)
    ).resolves.toBe(undefined);
    expect(command.executeWithUserInput(state, vi.fn(), view, 'x')).toBe(false);
    const customTr = state.tr;
    const customStyleTr = state.tr;
    expect(
      command.executeCustom(state, customTr as unknown as Transform, 0, 1)
    ).toBe(customTr);
    expect(
      command.executeCustomStyleForTable(
        state,
        customStyleTr as unknown as Transform
      )
    ).toBe(customStyleTr);

    // expect(command.getNodeTypesByTableRole(schema, ['missing', 'table'])).toBe(
    //   schema.nodes.table
    // );
    expect(command.getNodeTypesByTableRole(schema, ['missing'])).toEqual([]);
    // expect(command.getNodeTypesByTableRole(schema, ['missing', 'table_cell'])).toEqual([
    //   schema.nodes.table_cell,
    // ]);
    expect(command.getParentNodeRef(state.selection, null)).toBeNull();
    expect(command.getParentNodeRefByTypes(state.selection, [])).toBeNull();
    expect(
      command.getParentNodeRef(state.selection, schema.nodes.table)
    ).not.toBeNull();
    expect(
      command.getParentNodeRefByTypes(state.selection, [
        schema.nodes.table_cell,
      ])
    ).not.toBeNull();

    expect(command.normalizeString('  value  ')).toBe('value');
    expect(command.normalizeString('   ')).toBeNull();
    expect(command.normalizeNumber('42')).toBe(42);
    expect(command.normalizeNumber('bad')).toBeNull();
    expect(command.normalizeSizeAsNumber('12.6px')).toBe(13);
    expect(command.normalizeSizeAsNumber('0')).toBeNull();
    expect(command.normalizeSizeAsNumber('bad')).toBeNull();

    expect(command.findTableDOM(view, 1)).not.toBeNull();
    view.domAtPos = vi.fn(() => ({
      node: document.createTextNode('x'),
      offset: 0,
    }));
    expect(command.findTableDOM(view, 1)).toBeNull();
    expect(command.getSelectedCellDOM(view)).toBeNull();
  });

  it('covers selected cell DOM element and non-text selection paths', () => {
    const command = new TableDetailsCommand();
    const state = createState();
    const view = createView(state);
    const td = document.createElement('td');
    view.domAtPos = vi.fn(() => ({ node: td, offset: 0 }));

    expect(command.getSelectedCellDOM(view)).toBe(td);

    const nonTextView = {
      ...view,
      state: {
        ...state,
        selection: {},
      },
    } as unknown as MockEditorView;
    expect(command.getSelectedCellDOM(nonTextView)).toBeNull();

    const anchorView = {
      ...view,
      state: {
        ...state,
        selection: { $anchorCell: { pos: 2 } },
      },
      nodeDOM: vi.fn(() => td),
    } as unknown as MockEditorView & { nodeDOM: Mock };
    expect(command.getSelectedCellDOM(anchorView)).toBe(td);

    anchorView.nodeDOM.mockReturnValue(document.createTextNode('not element'));
    expect(command.getSelectedCellDOM(anchorView)).toBeNull();
  });

  it('covers applyColumnWidth guard branches', () => {
    const command = new TableDetailsCommand();
    const state = createState();
    const tableRef = command.getParentNodeRef(
      state.selection,
      schema.nodes.table
    );
    const cellRef = command.getParentNodeRefByTypes(state.selection, [
      schema.nodes.table_cell,
    ]);

    expect(tableRef).not.toBeNull();
    expect(cellRef).not.toBeNull();

    if (!tableRef || !cellRef) {
      throw new Error('Expected table and cell refs for coverage setup');
    }

    const missingTableTr = state.tr;
    const missingTableRef = { ...tableRef, pos: state.doc.content.size };
    expect(
      command.applyColumnWidth(missingTableTr, missingTableRef, cellRef, 50)
    ).toBe(missingTableTr);

    const notTableTr = state.tr;
    const notTableRef = { ...tableRef, pos: cellRef.pos, node: cellRef.node };
    expect(command.applyColumnWidth(notTableTr, notTableRef, cellRef, 50)).toBe(
      notTableTr
    );

    const missingCellTr = state.tr;
    const missingCellRef = { ...cellRef, pos: tableRef.pos };
    expect(
      command.applyColumnWidth(missingCellTr, tableRef, missingCellRef, 50)
    ).toBe(missingCellTr);

    const updated = command.applyColumnWidth(state.tr, tableRef, cellRef, 77);
    expect(updated.doc.nodeAt(cellRef.pos)?.attrs.colwidth).toEqual([77]);
  });

  it('distributes a spanning-cell total using its existing proportions', () => {
    const command = new TableDetailsCommand();
    const state = createState(createMixedColspanTableDoc(), 'spanning');
    const tableRef = command.getParentNodeRef(
      state.selection,
      schema.nodes.table
    );
    const cellRefs = findNodeRefs(state.doc, 'table_cell');

    if (!tableRef) {
      throw new Error('Expected table ref for colspan width setup');
    }

    const updated = command.applyColumnWidth(
      state.tr,
      tableRef,
      cellRefs[0],
      120
    );

    expect(updated.doc.nodeAt(cellRefs[0].pos)?.attrs).toMatchObject({
      colwidth: [48, 72],
      cellWidth: '120px',
    });
    expect(updated.doc.nodeAt(cellRefs[1].pos)?.attrs).toMatchObject({
      colwidth: [70],
      cellWidth: '70px',
    });
    expect(updated.doc.nodeAt(cellRefs[2].pos)?.attrs).toMatchObject({
      colwidth: [48],
      cellWidth: '48px',
    });
    expect(updated.doc.nodeAt(cellRefs[3].pos)?.attrs).toMatchObject({
      colwidth: [72, 70],
      cellWidth: '142px',
    });
  });

  it('is a no-op when a spanning-cell total already matches its slots', () => {
    const command = new TableDetailsCommand();
    const state = createState(createMixedColspanTableDoc(), 'spanning');
    const tableRef = command.getParentNodeRef(
      state.selection,
      schema.nodes.table
    );
    const cellRefs = findNodeRefs(state.doc, 'table_cell');

    if (!tableRef) {
      throw new Error('Expected table ref for unchanged colspan width setup');
    }

    const updated = command.applyColumnWidth(
      state.tr,
      tableRef,
      cellRefs[0],
      100
    );

    expect(updated.docChanged).toBe(false);
    expect(updated.doc.nodeAt(cellRefs[0].pos)?.attrs.colwidth).toEqual([
      40, 60,
    ]);
  });

  it('updates only the intersecting colwidth slot of spanning cells', () => {
    const command = new TableDetailsCommand();
    const state = createState(createMixedColspanTableDoc(), 'left');
    const tableRef = command.getParentNodeRef(
      state.selection,
      schema.nodes.table
    );
    const cellRefs = findNodeRefs(state.doc, 'table_cell');

    if (!tableRef) {
      throw new Error('Expected table ref for logical column setup');
    }

    const updated = command.applyColumnWidth(
      state.tr,
      tableRef,
      cellRefs[2],
      55
    );

    expect(updated.doc.nodeAt(cellRefs[0].pos)?.attrs).toMatchObject({
      colwidth: [55, 60],
      cellWidth: '115px',
    });
    expect(updated.doc.nodeAt(cellRefs[1].pos)?.attrs).toMatchObject({
      colwidth: [70],
      cellWidth: '70px',
    });
    expect(updated.doc.nodeAt(cellRefs[2].pos)?.attrs).toMatchObject({
      colwidth: [55],
      cellWidth: '55px',
    });
    expect(updated.doc.nodeAt(cellRefs[3].pos)?.attrs).toMatchObject({
      colwidth: [60, 70],
      cellWidth: '130px',
    });
  });

  it('keeps colwidth values serializable and clears incomplete cellWidth', () => {
    const command = new TableDetailsCommand();

    expect(command.distributeColumnWidth(100, 3)).toEqual([34, 33, 33]);
    expect(command.distributeColumnWidth(120, 2, [40, 60])).toEqual([48, 72]);
    expect(command.distributeColumnWidth(619, 3, [256, 129, 234])).toEqual([
      256, 129, 234,
    ]);
    expect(command.distributeColumnWidth(0, 2)).toEqual([]);
    expect(command.getCellWidthFromColwidth([34, 33, 33])).toBe('100px');
    expect(command.getCellWidthFromColwidth([55, 0])).toBeNull();
  });

  it('applies table and row attributes without a selected cell', () => {
    const command = new TableDetailsCommand();
    const state = createState();
    const view = createView(state);
    const tableRef = command.getParentNodeRef(
      state.selection,
      schema.nodes.table
    );
    const rowRef = command.getParentNodeRef(
      state.selection,
      schema.nodes.table_row
    );
    if (!tableRef) {
      throw new Error('Expected table ref for coverage setup');
    }

    command.applyAttributeInputs(
      view,
      { table: tableRef, row: rowRef, cell: null },
      {
        noOfColumns: '',
        tableHeight: '',
        rowHeight: '30px',
        rowWidth: 'auto',
        cellWidth: '',
        cellStyle: '',
        fontSize: '',
        letterSpacing: '',
        marginTop: '',
        MarginBottom: '',
      }
    );

    expect(view.dispatch).toHaveBeenCalled();
    expect(view.focus).toHaveBeenCalled();
  });

  it('returns false when table DOM or runtime dialog support is missing', () => {
    const command = new TableDetailsCommand();
    const state = createState();
    const view = createView(state);

    view.domAtPos = vi.fn(() => ({
      node: document.createTextNode('x'),
      offset: 0,
    }));
    expect(command.execute(state, vi.fn(), view)).toBe(false);

    view.domAtPos = vi.fn(() => {
      const table = document.createElement('table');
      table.getBoundingClientRect = vi.fn(
        () => ({ width: 10, height: 20 }) as DOMRect
      );
      return { node: table, offset: 0 };
    });
    (getEditorRuntime as Mock).mockReturnValue(undefined);
    expect(command.execute(state, vi.fn(), view)).toBe(false);
  });

  it('uses view runtime and selected cell collection callbacks', () => {
    const command = new TableDetailsCommand();
    const state = createState();
    const view = createView(state);
    const cellRefs = findNodeRefs(state.doc, 'table_cell');
    const selection = {
      forEachCell: (callback: (node: ProseMirrorNode, pos: number) => void) => {
        callback(cellRefs[0].node, cellRefs[0].pos);
        callback(cellRefs[1].node, cellRefs[1].pos);
      },
    };

    expect(command.getSelectedCellRefs(selection as never, null)).toEqual([
      cellRefs[0],
      cellRefs[1],
    ]);

    const tableRuntime = { openTableEditorDialog: vi.fn() };
    (getEditorRuntime as Mock).mockReturnValue(tableRuntime);
    expect(command.getTableEditorRuntime(view)).toBe(tableRuntime);
  });

  it('builds range dialog data from existing cell attrs and fallbacks', () => {
    const command = new TableDetailsCommand();
    const styledCell = schema.nodes.table_cell.create(
      {
        fontName: '"verdana", sans-serif',
        fontNameOverridden: 'true',
        fontSize: '18px',
        fontSizeOverridden: true,
        fontWeight: '700',
        fontWeightOverridden: true,
        fontStyle: 'italic',
        fontStyleOverridden: true,
        textDecoration: 'underline solid',
        textDecorationOverridden: true,
        textColor: '#abc',
        textColorOverridden: true,
        backgroundColor: 'rgba(0, 0, 0, 0)',
        backgroundColorOverridden: true,
        letterSpacing: '2px',
        letterSpacingOverridden: true,
        lineHeight: '1.5',
        lineHeightOverridden: true,
        textAlign: 'right',
        textAlignOverridden: true,
        verticalAlign: 'bottom',
        verticalAlignOverridden: true,
        paddingTop: '1px',
        borderTopStyle: 'dashed',
        borderTopWidth: '3px',
        borderTopColor: '#654321',
      },
      [schema.nodes.paragraph.create(null, schema.text('styled'))]
    );
    const doc = schema.nodes.doc.create(null, [
      schema.nodes.table.create({ noOfColumns: 2, tableHeight: '120px' }, [
        schema.nodes.table_row.create(null, [
          styledCell,
          schema.nodes.table_cell.create(null, [
            schema.nodes.paragraph.create(null, schema.text('plain')),
          ]),
        ]),
      ]),
    ]);
    const state = createState(doc, 'styled');
    const tableRef = command.getParentNodeRef(
      state.selection,
      schema.nodes.table
    );
    const cellRefs = findNodeRefs(doc, 'table_cell');

    if (!tableRef) {
      throw new Error('Expected table ref for coverage setup');
    }

    const data = command.buildTableEditorDialogData(
      { table: tableRef, row: null, cell: cellRefs[0], cells: cellRefs },
      { width: 22.4, height: 44.6 } as DOMRect
    );

    expect(data.table).toMatchObject({
      tableWidth: '22',
      tableHeight: '45',
      selectedCellWidth: undefined,
      selectedCellHeight: undefined,
    });
    expect(data.selectionMode).toBe('range');
    expect(data.borders?.border).toEqual({
      style: 'dashed',
      width: '3px',
      color: '#654321',
    });
    expect(data.typography).toMatchObject({
      fontFamily: '',
      fontSize: '',
      bold: false,
      italic: false,
      underline: false,
      textColor: '',
      backgroundColor: 'transparent',
      letterSpacing: '',
      lineHeight: '',
      textAlign: '',
      verticalAlign: '',
    });
    expect(data.mixed?.typography).toMatchObject({
      fontFamily: true,
      fontSize: true,
      bold: true,
      italic: true,
      underline: true,
      textColor: true,
      letterSpacing: true,
      lineHeight: true,
      textAlign: true,
      verticalAlign: true,
    });
    expect(data.layout).toMatchObject({
      paddingTop: '1px',
      paddingRight: '4px',
      paddingBottom: '4px',
      paddingLeft: '4px',
    });
  });

  it('covers normalization and change-detection helper alternatives', () => {
    const command = new TableDetailsCommand();
    const result: TableEditorResultInput = {
      table: {
        tableWidth: '100px',
        tableHeight: '50px',
        selectedCellWidth: '25px',
        selectedCellHeight: '10px',
        pageOrientation: 'portrait',
      },
      borders: {
        targetEdges: [],
        border: { style: 'solid', width: '1px', color: '#000000' },
        applyMode: 'selection',
      },
      typography: {
        fontFamily: 'inherit',
        fontSize: '12pt',
        bold: false,
        italic: false,
        underline: false,
        textColor: 'rgb(1, 2, 3)',
        backgroundColor: 'transparent',
        letterSpacing: '1px',
        lineHeight: 'normal',
        textAlign: 'left',
        verticalAlign: 'middle',
      },
      layout: {
        paddingTop: '1px',
        paddingRight: '1px',
        paddingBottom: '1px',
        paddingLeft: '1px',
        paddingLocked: true,
      },
      metadata: { totalRows: 1, totalColumns: 1 },
      selectionMode: 'single',
    };

    expect(command.normalizeTransparentColor(null)).toBeNull();
    expect(command.normalizeTransparentColor('transparent')).toBeNull();
    expect(command.normalizeTransparentColor('#00000000')).toBeNull();
    expect(command.normalizeTransparentColor('#fff')).toBe('#fff');
    expect(command.toBorderLineStyle('solid')).toBe('solid');
    expect(command.toBorderLineStyle('double')).toBe('double');
    expect(command.toBorderLineStyle('bad')).toBeNull();
    expect(command.toTextAlign('center')).toBe('center');
    expect(command.toTextAlign('justify')).toBe('justify');
    expect(command.toTextAlign('bad')).toBe('left');
    expect(command.toVerticalAlign('top')).toBe('top');
    expect(command.toVerticalAlign('middle')).toBe('middle');
    expect(command.toVerticalAlign('bad')).toBe('middle');
    expect(command.isBold(null)).toBe(false);
    expect(command.isBold('bold')).toBe(true);
    expect(command.isBold('Bold')).toBe(true);
    expect(command.isBold('BOLDER')).toBe(true);
    expect(command.isBold('500')).toBe(false);
    expect(command.isItalic('Oblique')).toBe(true);
    expect(command.isUnderlined('UNDERLINE solid')).toBe(true);
    expect(command.normalizeFontFamily(null)).toBeNull();
    expect(command.normalizeFontFamily('Custom, serif')).toBe('Custom');
    expect(command.getFontOptions('Custom, serif')).toContainEqual({
      label: 'Custom',
      value: 'Custom',
    });
    expect(command.normalizeColorValue(null)).toBeNull();
    expect(command.normalizeColorValue('#abc')).toBe('#aabbcc');
    expect(command.normalizeColorValue('#aabbcc')).toBe('#aabbcc');
    expect(command.normalizeColorValue('rgb(300, 2, 3)')).toBe('#ff0203');
    expect(command.normalizeColorValue('red')).toBe('#ff0000');
    expect(command.normalizeColorValue('hsl(0, 100%, 50%)')).toBe('#ff0000');
    expect(command.normalizeColorValue('#00000000')).toBe('transparent');
    expect(command.normalizeColorValue('currentColor')).toBe('currentcolor');
    expect(command.sameColorValue('#abc', '#aabbcc')).toBe(true);
    expect(command.sameColorValue('red', 'rgb(255, 0, 0)')).toBe(true);
    expect(command.sameCssNumericValue('12px', '12pt')).toBe(false);
    expect(command.sameCssNumericValue('16px', '12pt')).toBe(true);
    expect(command.sameCssNumericValue('auto', 'auto')).toBe(true);
    expect(command.sameCssNumericValue('auto', 'normal')).toBe(false);
    expect(command.sameAttrs({ a: 1 }, { a: 1 })).toBe(true);
    expect(command.sameAttrs({ a: 1 }, { a: 2 })).toBe(false);
    expect(command.normalizeCssNumericValue('bad')).toBeNull();
    expect(command.normalizeCssNumericValue('12pt')).toBe(16);
    expect(command.toOptionalCssValue(false, 'bold')).toBeNull();
    expect(command.normalizeInheritedValue(' inherit ')).toBeNull();
    expect(command.normalizeInheritedValue('Arial')).toBe('Arial');
    expect(command.normalizeFontPointSize('0')).toBeNull();
    expect(command.normalizeFontPointSize('11px')).toBe(8.25);
    expect(command.normalizeFontPointSize('10.7pt')).toBe(10.7);
    expect(command.normalizeFontSizeForDialog('14.2667px')).toBe('10.7pt');
    expect(command.normalizeLineSpacingValue('normal')).toBeNull();
    expect(command.normalizeLineSpacingValue('1.2')).toBe('1.2');
    expect(command.normalizeTransparentResult('transparent')).toBe(
      'transparent'
    );
    expect(command.normalizeTransparentResult('#fff')).toBe('#fff');
    const transparentAttrs: Record<string, unknown> = {};
    command.applyChangedCellTypographyAttrs(
      transparentAttrs,
      result,
      command.getApplyChanges(result)
    );
    expect(transparentAttrs).toMatchObject({
      fontWeight: 'normal',
      fontWeightOverridden: true,
      fontStyle: 'normal',
      fontStyleOverridden: true,
      textDecoration: 'none',
      textDecorationOverridden: true,
      backgroundColor: 'transparent',
      backgroundColorOverridden: true,
    });
    expect(command.getApplyChanges(result)).toMatchObject({ fontFamily: true });
    expect(
      command.getApplyChanges(result, { typography: result.typography })
    ).toMatchObject({
      fontFamily: false,
      fontSize: false,
      textColor: false,
      backgroundColor: false,
      lineHeight: false,
    });
    const legacyInitialData = {
      typography: result.typography,
      layout: result.layout,
      table: {
        ...result.table,
        tableHeight: '50',
        selectedCellWidth: '25',
        selectedCellHeight: '10',
      },
    };
    expect(command.getApplyChanges(result, legacyInitialData)).toMatchObject({
      paddingTop: false,
      paddingRight: false,
      paddingBottom: false,
      paddingLeft: false,
      paddingLocked: false,
      tableHeight: false,
      selectedCellWidth: false,
      selectedCellHeight: false,
    });
    expect(
      command.getApplyChanges(
        {
          ...result,
          layout: { ...result.layout, paddingLeft: '2px' },
          table: { ...result.table, selectedCellWidth: '26px' },
        },
        legacyInitialData
      )
    ).toMatchObject({ paddingLeft: true, selectedCellWidth: true });
  });

  it('covers target-cell, table-attrs, inline-mark and border paths', () => {
    const command = new TableDetailsCommand();
    const state = createState();
    const view = createView(state);
    const tableRef = command.getParentNodeRef(
      state.selection,
      schema.nodes.table
    );
    const rowRef = command.getParentNodeRef(
      state.selection,
      schema.nodes.table_row
    );
    const cellRefs = findNodeRefs(state.doc, 'table_cell');

    if (!tableRef || !rowRef) {
      throw new Error('Expected table and row refs for coverage setup');
    }

    const result: TableEditorResultInput = {
      table: {
        tableWidth: '222px',
        tableHeight: '',
        selectedCellWidth: '',
        selectedCellHeight: '',
        pageOrientation: 'portrait',
      },
      borders: {
        targetEdges: [],
        border: { style: 'none', width: '0px', color: '#000000' },
        applyMode: 'selection',
      },
      typography: {
        fontFamily: '',
        fontSize: '',
        bold: false,
        italic: false,
        underline: false,
        textColor: '',
        backgroundColor: 'transparent',
        letterSpacing: '',
        lineHeight: 'normal',
        textAlign: '',
        verticalAlign: '',
      },
      layout: {
        paddingTop: '',
        paddingRight: '',
        paddingBottom: '',
        paddingLeft: '',
        paddingLocked: true,
      },
      metadata: { totalRows: 2, totalColumns: 2 },
      selectionMode: 'range',
    };
    const changes = command.getApplyChanges(result);

    expect(
      command.getTargetCells(
        { table: tableRef, row: rowRef, cell: cellRefs[0] },
        'cell'
      )
    ).toEqual([cellRefs[0]]);
    expect(
      command.getTargetCells(
        {
          table: tableRef,
          row: rowRef,
          cell: null,
          cells: cellRefs.slice(0, 2),
        },
        'selection'
      )
    ).toEqual(cellRefs.slice(0, 2));
    expect(
      command.getTargetCells(
        { table: tableRef, row: rowRef, cell: null },
        'cell'
      )
    ).toEqual([]);

    const noTargetView = createView(state);
    command.applyTableEditorResult(
      noTargetView,
      { table: tableRef, row: rowRef, cell: null, cells: [] },
      result
    );
    expect(noTargetView.dispatch).not.toHaveBeenCalled();
    expect(noTargetView.focus).toHaveBeenCalled();

    const noChangeTr = state.tr;
    const unchangedCellTr = command.applyCellEditorAttrs(
      noChangeTr,
      cellRefs[0],
      result,
      {
        ...changes,
        fontFamily: false,
        fontSize: false,
        bold: false,
        italic: false,
        underline: false,
        textColor: false,
        backgroundColor: false,
        letterSpacing: false,
        lineHeight: false,
        textAlign: false,
        verticalAlign: false,
        selectedCellWidth: false,
        paddingTop: false,
        paddingRight: false,
        paddingBottom: false,
        paddingLeft: false,
      }
    );
    expect(unchangedCellTr).toBe(noChangeTr);

    expect(
      command.applyTableEditorTableAttrs(
        state.tr,
        { table: tableRef, row: null, cell: cellRefs[0] },
        cellRefs,
        result,
        changes
      )
    ).toBeDefined();
    const rowHeightTr = state.tr;
    expect(
      command.applySelectedRowHeights(
        rowHeightTr,
        { ...tableRef, pos: cellRefs[0].pos },
        cellRefs,
        '10px'
      )
    ).toBe(rowHeightTr);
    const paragraphTr = state.tr;
    expect(
      command.applyCellParagraphOverrides(
        paragraphTr,
        { ...cellRefs[0], pos: state.doc.content.size },
        result,
        changes
      )
    ).toBe(paragraphTr);
    const inlineTr = state.tr;
    expect(
      command.applyCellInlineOverrides(
        inlineTr,
        { ...cellRefs[0], pos: state.doc.content.size },
        result,
        schema,
        changes
      )
    ).toBe(inlineTr);
    expect(command.getInlineMarkUpdates(result, schema, changes)).toEqual(
      expect.arrayContaining([
        { markType: schema.marks['mark-font-size'], attrs: null },
        { markType: schema.marks['mark-font-type'], attrs: null },
      ])
    );

    const updates = [];
    command.addMarkUpdate(updates, schema, 'missing-mark', {
      overridden: true,
    });
    command.addMarkUpdate(updates, schema, 'strong', null);
    expect(updates).toEqual([{ markType: schema.marks.strong, attrs: null }]);

    const emptyBorderTr = state.tr;
    expect(
      command.applyBorderConfig(emptyBorderTr, tableRef, cellRefs, {
        targetEdges: [],
        border: { style: 'solid', width: '1px', color: '#000000' },
        applyMode: 'selection',
      })
    ).toBe(emptyBorderTr);
    const nonTableBorderTr = state.tr;
    expect(
      command.applyBorderConfig(
        nonTableBorderTr,
        { ...tableRef, pos: cellRefs[0].pos },
        cellRefs,
        {
          targetEdges: ['top'],
          border: { style: 'solid', width: '1px', color: '#000000' },
          applyMode: 'selection',
        }
      )
    ).toBe(nonTableBorderTr);
    const noSelectionBorderTr = state.tr;
    expect(
      command.applyBorderConfig(noSelectionBorderTr, tableRef, [], {
        targetEdges: ['top'],
        border: { style: 'solid', width: '1px', color: '#000000' },
        applyMode: 'selection',
      })
    ).toBe(noSelectionBorderTr);

    const bordered = command.applyBorderConfig(state.tr, tableRef, cellRefs, {
      targetEdges: [
        'top',
        'bottom',
        'left',
        'right',
        'insideHorizontal',
        'insideVertical',
      ],
      border: { style: 'none', width: '0px', color: '#000000' },
      applyMode: 'selection',
    });
    expect(findFirstNode(bordered.doc, 'table_cell')?.attrs.borderTop).toBe(
      'none'
    );
    expect(
      command.getPhysicalBorderEdges(
        ['insideHorizontal'],
        { top: 0, bottom: 1, left: 0, right: 1 },
        { top: 0, bottom: 1, left: 0, right: 1 }
      )
    ).toEqual([]);
    expect(
      command.assignBorderAttrs(['right'], {
        style: 'solid',
        width: '2px',
        color: '#abcdef',
      })
    ).toMatchObject({ borderRight: '2px solid #abcdef' });

    view.dispatch.mockClear();
    command.applyAttributeInputs(
      view,
      { table: tableRef, row: rowRef, cell: cellRefs[0] },
      {
        noOfColumns: '3',
        tableHeight: '200px',
        rowHeight: '30px',
        rowWidth: 'auto',
        cellWidth: '88px',
        cellStyle: 'header',
        fontSize: '14px',
        letterSpacing: '1px',
        marginTop: '2px',
        MarginBottom: '3px',
      }
    );
    expect(view.dispatch).toHaveBeenCalled();
  });

  it('keeps cancel as a safe no-op because dialog lifecycle is runtime-owned', () => {
    const command = new TableDetailsCommand();

    expect(() => {
      command.cancel();
    }).not.toThrow();
  });
});
