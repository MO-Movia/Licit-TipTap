/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Schema, Node as ProseMirrorNode } from '@tiptap/pm/model';
import { EditorState } from '@tiptap/pm/state';
import { EditorView } from '@tiptap/pm/view';

import { LicitTableNodeView } from './tableNodeView';
import { getUiHost } from '../uiHost';
import { openTableStylePicker } from './tableStylePicker';

import type { Mock } from 'vitest';

vi.mock('../uiHost', () => ({
  getUiHost: vi.fn(),
}));

vi.mock('./tableStylePicker', () => ({
  openTableStylePicker: vi.fn(),
}));

vi.mock('@tiptap/pm/tables', () =>
  mockModule(() => ({
    TableView: class {
      dom: HTMLElement;
      table: HTMLElement;

      constructor() {
        this.table = document.createElement('table');
        this.dom = document.createElement('div');
        this.dom.appendChild(this.table);
      }

      update(): boolean {
        return true;
      }

      ignoreMutation(): boolean {
        return false;
      }
    },
  }))
);

describe('LicitTableNodeView', () => {
  const schema = new Schema({
    nodes: {
      doc: { content: 'block+' },
      text: { group: 'inline' },
      paragraph: {
        attrs: { styleName: { default: null } },
        content: 'inline*',
        group: 'block',
      },
      table: {
        attrs: {
          vignette: { default: false },
          coverPage: { default: false },
          noOfColumns: { default: null },
          tableHeight: { default: null },
        },
        content: 'table_row+',
        group: 'block',
        tableRole: 'table',
      },
      table_row: {
        content: 'table_cell+',
        tableRole: 'row',
      },
      table_cell: {
        content: 'paragraph',
        tableRole: 'cell',
      },
      enhanced_table_figure: {
        content: 'enhanced_table_figure_body',
        group: 'block',
      },
      enhanced_table_figure_body: {
        content: 'block+',
        group: 'block',
      },
    },
  });

  it('does not render a table hamburger inside enhanced table figure', () => {
    const tableNode = createTableNode();
    const doc = schema.nodes.doc.create(null, [
      schema.nodes.enhanced_table_figure.create(null, [
        schema.nodes.enhanced_table_figure_body.create(null, [tableNode]),
      ]),
    ]);
    const tableView = new LicitTableNodeView(
      tableNode,
      100,
      createEditorView(doc)
    );

    expect(tableView.dom.classList.contains('has-hover-handle')).toBe(false);
    expect(
      tableView.dom.querySelector('.licit-block-control-anchor')
    ).toBeNull();
  });

  it('keeps the table hamburger outside enhanced table figure', () => {
    const tableNode = createTableNode();
    const doc = schema.nodes.doc.create(null, [tableNode]);
    const tableView = new LicitTableNodeView(
      tableNode,
      100,
      createEditorView(doc)
    );

    expect(tableView.dom.classList.contains('has-hover-handle')).toBe(true);
    expect(
      tableView.dom.querySelector('.licit-block-control-anchor')
    ).not.toBeNull();
    expect(tableView['_getMenuItems']().map((item) => item.id)).toEqual([
      'insert-above',
      'insert-below',
      'apply-style',
      'delete',
    ]);
  });

  it('does not offer Apply Style for a vignette', () => {
    const tableNode = createTableNode(true);
    const doc = schema.nodes.doc.create(null, [tableNode]);
    const tableView = new LicitTableNodeView(
      tableNode,
      100,
      createEditorView(doc)
    );

    expect(tableView['_getMenuItems']().map((item) => item.id)).toEqual([
      'insert-above',
      'insert-below',
      'delete',
    ]);
  });

  it('inserts a paragraph above a table before its chTableTitle', () => {
    const title = schema.nodes.paragraph.create({ styleName: 'chTableTitle' }, [
      schema.text('Table 1-1'),
    ]);
    const tableNode = createTableNode();
    const doc = schema.nodes.doc.create(null, [title, tableNode]);
    const { view, dispatched } = createDispatchingEditorView(doc);
    const tableView = new LicitTableNodeView(tableNode, 100, view);
    tableView['_tablePos'] = title.nodeSize;

    tableView['_insertParagraph']('above');

    expect(dispatched).toHaveBeenCalled();
    const newDoc = dispatched.mock.calls[0][0].doc;
    expect(newDoc.child(0).type.name).toBe('paragraph');
    expect(newDoc.child(0).attrs.styleName).toBeNull();
    expect(newDoc.child(1).attrs.styleName).toBe('chTableTitle');
    expect(newDoc.child(2).type.name).toBe('table');
  });

  it('inserts a paragraph below a table after its chFigureTitle', () => {
    const title = schema.nodes.paragraph.create(
      { styleName: 'chFigureTitle' },
      [schema.text('Figure 1-1')]
    );
    const tableNode = createTableNode();
    const doc = schema.nodes.doc.create(null, [tableNode, title]);
    const { view, dispatched } = createDispatchingEditorView(doc);
    const tableView = new LicitTableNodeView(tableNode, 100, view);
    tableView['_tablePos'] = 0;

    tableView['_insertParagraph']('below');

    expect(dispatched).toHaveBeenCalled();
    const newDoc = dispatched.mock.calls[0][0].doc;
    expect(newDoc.child(1).type.name).toBe('paragraph');
    expect(newDoc.child(1).attrs.styleName).toBe('chFigureTitle');
    expect(newDoc.child(2).type.name).toBe('paragraph');
  });

  function createTableNode(vignette = false): ProseMirrorNode {
    return schema.nodes.table.create({ vignette }, [
      schema.nodes.table_row.create(null, [
        schema.nodes.table_cell.create(null, [schema.nodes.paragraph.create()]),
      ]),
    ]);
  }

  function createEditorView(doc: ProseMirrorNode): EditorView {
    return {
      state: EditorState.create({ doc, schema }),
      posAtDOM: () => 1,
    } as unknown as EditorView;
  }

  function createDispatchingEditorView(doc: ProseMirrorNode): {
    view: EditorView;
    dispatched: Mock;
  } {
    const dispatched = vi.fn();
    const view = {
      state: EditorState.create({ doc, schema }),
      posAtDOM: () => 1,
      dispatch: dispatched,
      focus: vi.fn(),
    } as unknown as EditorView;
    return { view, dispatched };
  }
});

describe('LicitTableNodeView interaction branches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getUiHost).mockReturnValue(undefined);
    vi.mocked(openTableStylePicker).mockReturnValue(null);
  });

  function interactionSchema() {
    return new Schema({
      nodes: {
        doc: { content: 'block+' },
        text: { group: 'inline' },
        paragraph: {
          attrs: { styleName: { default: null } },
          content: 'inline*',
          group: 'block',
        },
        table: {
          attrs: {
            vignette: { default: false },
            coverPage: { default: false },
            noOfColumns: { default: null },
            tableHeight: { default: null },
          },
          content: 'table_row+',
          group: 'block',
          tableRole: 'table',
        },
        table_row: { content: 'table_cell+', tableRole: 'row' },
        table_cell: { content: 'paragraph', tableRole: 'cell' },
      },
    });
  }

  function tableNode(schema: Schema, attrs: Record<string, unknown> = {}) {
    return schema.nodes.table.create(attrs, [
      schema.nodes.table_row.create(null, [
        schema.nodes.table_cell.create(null, [schema.nodes.paragraph.create()]),
      ]),
    ]);
  }

  function viewFor(schema: Schema, doc: ProseMirrorNode, overrides = {}) {
    return {
      state: EditorState.create({ doc, schema }),
      posAtDOM: vi.fn().mockReturnValue(1),
      dispatch: vi.fn(),
      focus: vi.fn(),
      ...overrides,
    } as unknown as EditorView;
  }

  it('applies and clears table size attributes and cover-page state on update', () => {
    const schema = interactionSchema();
    const node = tableNode(schema, {
      coverPage: true,
      noOfColumns: '3',
      tableHeight: '120px',
    });
    const doc = schema.nodes.doc.create(null, [node]);
    const tableView = new LicitTableNodeView(node, 100, viewFor(schema, doc));
    tableView.update(node);

    expect(tableView.table.dataset.coverPage).toBe('true');
    expect(tableView.table.dataset.noOfColumns).toBe('3');
    expect(tableView.table.dataset.tableHeight).toBe('120px');

    const updated = tableNode(schema);
    tableView.update(updated);
    expect(tableView.table.dataset.coverPage).toBeUndefined();
    expect(tableView.table.dataset.noOfColumns).toBeUndefined();
    expect(tableView.table.dataset.tableHeight).toBeUndefined();
  });

  it('returns the superclass update result without touching attrs when unchanged', () => {
    const schema = interactionSchema();
    const node = tableNode(schema);
    const doc = schema.nodes.doc.create(null, [node]);
    const tableView = new LicitTableNodeView(node, 100, viewFor(schema, doc));
    const parentPrototype = Object.getPrototypeOf(Object.getPrototypeOf(tableView));
    const update = vi
      .spyOn(parentPrototype, 'update')
      .mockReturnValue(false);

    expect(tableView.update(node)).toBe(false);
    expect(update).toHaveBeenCalled();
    update.mockRestore();
  });

  it('ignores mutations inside the menu button and stops their events', () => {
    const schema = interactionSchema();
    const node = tableNode(schema);
    const doc = schema.nodes.doc.create(null, [node]);
    const tableView = new LicitTableNodeView(node, 100, viewFor(schema, doc));
    const button = tableView.dom.querySelector('.licit-block-control-anchor');

    expect(
      tableView.ignoreMutation({ target: button } as MutationRecord)
    ).toBe(true);
    expect(
      tableView.ignoreMutation({ target: tableView.table } as MutationRecord)
    ).toBe(false);
    expect(tableView.stopEvent({ target: button } as Event)).toBe(true);
    expect(tableView.stopEvent({ target: tableView.table } as Event)).toBe(false);
  });

  it('destroys attached node handles and removes the menu button', () => {
    const destroy = vi.fn();
    vi.mocked(getUiHost).mockReturnValue({
      attachNodeHandle: vi.fn().mockReturnValue({ destroy }),
    });
    const schema = interactionSchema();
    const node = tableNode(schema);
    const doc = schema.nodes.doc.create(null, [node]);
    const tableView = new LicitTableNodeView(node, 100, viewFor(schema, doc));
    const button = tableView.dom.querySelector('.licit-block-control-anchor');

    tableView.destroy();

    expect(destroy).toHaveBeenCalled();
    expect(button?.isConnected).toBe(false);
  });

  it('falls back to posAtDOM and then null when locating the table fails', () => {
    const schema = interactionSchema();
    const node = tableNode(schema);
    const unrelated = tableNode(schema);
    const doc = schema.nodes.doc.create(null, [unrelated]);
    const view = viewFor(schema, doc, { posAtDOM: vi.fn().mockReturnValue(6) });
    const tableView = new LicitTableNodeView(node, 100, view);

    expect(tableView['_getCurrentTablePos']()).toBe(5);

    view.posAtDOM = vi.fn().mockImplementation(() => {
      throw new Error('not mounted');
    });
    expect(tableView['_getCurrentTablePos']()).toBeNull();
  });

  it('opens and toggles the host table menu', () => {
    const menu = { close: vi.fn() };
    const openMenu = vi.fn().mockReturnValue(menu);
    vi.mocked(getUiHost).mockReturnValue({ openMenu });
    const schema = interactionSchema();
    const node = tableNode(schema);
    const doc = schema.nodes.doc.create(null, [node]);
    const tableView = new LicitTableNodeView(node, 100, viewFor(schema, doc));
    const anchor = document.createElement('button');

    tableView['_onMenuClick'](anchor);
    expect(openMenu).toHaveBeenCalled();
    expect(tableView['_menu']).toBe(menu);
    const menuRequest = openMenu.mock.calls[0][0] as {
      items: Array<{ id: string }>;
    };
    expect(menuRequest.items.map((item) => item.id)).toEqual([
      'insert-above',
      'insert-below',
      'apply-style',
      'delete',
    ]);

    tableView['_onMenuClick'](anchor);
    expect(menu.close).toHaveBeenCalled();
    expect(tableView['_menu']).toBeUndefined();
  });

  it('does not open the menu without a resolvable table position or view', () => {
    const schema = interactionSchema();
    const node = tableNode(schema);
    const unrelated = tableNode(schema);
    const doc = schema.nodes.doc.create(null, [unrelated]);
    const view = viewFor(schema, doc, {
      posAtDOM: vi.fn().mockImplementation(() => {
        throw new Error('not mounted');
      }),
    });
    const tableView = new LicitTableNodeView(node, 100, view);

    tableView['_onMenuClick'](document.createElement('button'));
    expect(tableView['_menu']).toBeUndefined();

    const viewless = new LicitTableNodeView(node, 100);
    expect(() => viewless['_onMenuClick'](document.createElement('button'))).not.toThrow();
  });

  it('resolves table information only for real table nodes', () => {
    const schema = interactionSchema();
    const node = tableNode(schema);
    const paragraph = schema.nodes.paragraph.create(null, schema.text('x'));
    const doc = schema.nodes.doc.create(null, [node, paragraph]);
    const tableView = new LicitTableNodeView(node, 100, viewFor(schema, doc));

    expect(tableView['_getTableInfo']()).toBeNull();
    tableView['_tablePos'] = 0;
    expect(tableView['_getTableInfo']()).toMatchObject({ node, pos: 0 });
    tableView['_tablePos'] = node.nodeSize;
    expect(tableView['_getTableInfo']()).toBeNull();
  });

  it('handles style-picker guard clauses and reuse', () => {
    const schema = interactionSchema();
    const vignetteNode = tableNode(schema, { vignette: true });
    const doc = schema.nodes.doc.create(null, [vignetteNode]);
    const view = viewFor(schema, doc);
    const vignetteView = new LicitTableNodeView(vignetteNode, 100, view);
    const anchor = document.createElement('button');

    expect(vignetteView['_openStylePicker'](anchor)).toBe(true);

    const normalNode = tableNode(schema);
    const normalDoc = schema.nodes.doc.create(null, [normalNode]);
    const normalView = new LicitTableNodeView(normalNode, 100, viewFor(schema, normalDoc));
    expect(normalView['_openStylePicker']()).toBe(true);
    expect(normalView['_openStylePicker'](anchor)).toBe(true);

    const picker = { close: vi.fn() };
    vi.mocked(openTableStylePicker).mockReturnValue(picker);
    expect(normalView['_openStylePicker'](anchor)).toBe(false);
    expect(normalView['_openStylePicker'](anchor)).toBe(false);
    expect(openTableStylePicker).toHaveBeenCalledTimes(2);
  });

  it('uses fallback positions for invalid title-adjustment boundaries', () => {
    const schema = interactionSchema();
    const node = tableNode(schema);
    const doc = schema.nodes.doc.create(null, [node]);
    const tableView = new LicitTableNodeView(node, 100, viewFor(schema, doc));

    expect(tableView['_getTitleAdjustedPositionBefore'](-1, 7)).toBe(7);
    expect(tableView['_getTitleAdjustedPositionBefore'](99999, 7)).toBe(7);
    expect(tableView['_getTitleAdjustedPositionAfter'](-1)).toBe(-1);
    expect(tableView['_getTitleAdjustedPositionAfter'](99999)).toBe(99999);
  });

  it('deletes the resolved table and ignores missing table information', () => {
    const schema = interactionSchema();
    const node = tableNode(schema);
    const doc = schema.nodes.doc.create(null, [node]);
    const view = viewFor(schema, doc);
    const tableView = new LicitTableNodeView(node, 100, view);

    tableView['_deleteTable']();
    expect(view.dispatch).not.toHaveBeenCalled();

    tableView['_tablePos'] = 0;
    tableView['_deleteTable']();
    expect(view.dispatch).toHaveBeenCalled();
    expect(view.focus).toHaveBeenCalled();
  });
});
