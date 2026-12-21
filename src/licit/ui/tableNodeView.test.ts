/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Schema, Node as ProseMirrorNode } from '@tiptap/pm/model';
import { EditorState } from '@tiptap/pm/state';
import { EditorView } from '@tiptap/pm/view';

import { LicitTableNodeView } from './tableNodeView';

import type { Mock } from 'vitest';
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
        attrs: { vignette: { default: false } },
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
