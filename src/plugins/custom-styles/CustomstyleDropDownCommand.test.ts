/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Schema } from '@tiptap/pm/model';
import { EditorState, TextSelection } from '@tiptap/pm/state';
import { CustomstyleDropDownCommand } from './CustomstyleDropDownCommand';
import { CustomstylePlugin } from './index';

function makeTableEditorState(): EditorState {
  const schema = new Schema({
    nodes: {
      doc: { content: 'table+' },
      table: { content: 'table_row+', group: 'block' },
      table_row: { content: 'table_cell+' },
      table_cell: { content: 'paragraph+' },
      paragraph: { content: 'text*', group: 'block' },
      text: {},
    },
  });
  const doc = schema.node('doc', null, [
    schema.node('table', null, [
      schema.node('table_row', null, [
        schema.node('table_cell', null, [
          schema.node('paragraph', null, schema.text('cell body')),
        ]),
      ]),
    ]),
  ]);
  const state = EditorState.create({
    schema,
    doc,
    plugins: [new CustomstylePlugin()],
  });
  return state.apply(
    state.tr.setSelection(TextSelection.create(state.doc, 4))
  );
}

describe('CustomstyleDropDownCommand table-cell availability', () => {
  it('does not lock paragraphs inside table cells out of custom styles', () => {
    const editorState = makeTableEditorState();
    const command = new CustomstyleDropDownCommand({
      dispatch: vi.fn(),
      editorState,
    });

    expect(command.hasCustomStyleState).toBe(true);
    expect(command.disabled).toBe(false);
  });
});

describe('CustomstyleDropDownCommand menu model behavior', () => {
  function makeSchema() {
    return new Schema({
      nodes: {
        doc: { content: 'block+' },
        paragraph: {
          attrs: { styleName: { default: null } },
          content: 'text*',
          group: 'block',
        },
        ordered_list: {
          attrs: { styleName: { default: null } },
          content: 'paragraph+',
          group: 'block',
        },
        enhanced_table_figure_notes: {
          attrs: { styleName: { default: null } },
          content: 'paragraph+',
          group: 'block',
        },
        table: {
          attrs: { vignette: { default: false } },
          content: 'table_row+',
          group: 'block',
        },
        table_row: { content: 'table_cell+' },
        table_cell: { content: 'paragraph+', tableRole: 'cell' },
        text: {},
      },
    });
  }

  function paragraph(schema: Schema, text: string, styleName?: string) {
    return schema.node(
      'paragraph',
      { styleName: styleName ?? null },
      schema.text(text)
    );
  }

  function makeState(
    paragraphs,
    options: { styles?; canEditStyles?: boolean; withPlugin?: boolean } = {}
  ) {
    const schema = makeSchema();
    const doc = schema.node('doc', null, paragraphs(schema));
    return EditorState.create({
      schema,
      doc,
      plugins:
        options.withPlugin === false
          ? []
          : [
              new CustomstylePlugin({
                canEditStyles: options.canEditStyles,
                styles: options.styles,
              }),
            ],
    });
  }

  function makeCommand(editorState: EditorState) {
    return new CustomstyleDropDownCommand({
      dispatch: vi.fn(),
      editorState,
    });
  }

  it('is disabled without custom-style plugin state and tolerates headless opening', () => {
    const editorState = makeState((schema) => [paragraph(schema, 'plain')], {
      withPlugin: false,
    });
    const command = makeCommand(editorState);

    expect(command.hasCustomStyleState).toBe(false);
    expect(command.disabled).toBe(true);
    expect(command.openStylesMenu()).toBeNull();
    expect(() => command.close()).not.toThrow();
  });

  it('populates normal and custom heading commands including null input', () => {
    const styles = [
      { styleName: 'None', styles: {} },
      { styleName: 'Body', styles: {} },
    ];
    const editorState = makeState((schema) => [paragraph(schema, 'plain')], {
      styles,
    });
    const command = makeCommand(editorState);

    command['populateHeadingCommands'](null);
    const groups = command.getCommandGroups();

    expect(Object.keys(groups[0])).toEqual(['None', 'Body']);
  });

  it('includes editing commands only when style editing is enabled', () => {
    const editableState = makeState((schema) => [paragraph(schema, 'plain')], {
      canEditStyles: true,
    });
    const readonlyState = makeState((schema) => [paragraph(schema, 'plain')], {
      canEditStyles: false,
    });

    expect(Object.keys(makeCommand(editableState).staticCommands('Draft')[0])).toEqual([
      'newstyle',
      'editall',
      'clearstyle',
      'reset',
    ]);
    expect(Object.keys(makeCommand(readonlyState).staticCommands('Draft')[0])).toEqual([
      'clearstyle',
      'reset',
    ]);
  });

  it('recognizes all custom-style container node types', () => {
    const schema = makeSchema();
    const command = makeCommand(
      makeState((s) => [paragraph(s, 'plain')])
    );

    expect(command.isAllowedNode(schema.nodes.paragraph.create())).toBe(true);
    expect(
      command.isAllowedNode(
        schema.nodes.ordered_list.create(null, schema.nodes.paragraph.create())
      )
    ).toBe(true);
    expect(
      command.isAllowedNode(
        schema.nodes.enhanced_table_figure_notes.create(
          null,
          schema.nodes.paragraph.create()
        )
      )
    ).toBe(true);
    expect(command.isAllowedNode(schema.text('text'))).toBe(false);
  });

  it('distinguishes ordinary table cells, vignettes, and selections outside tables', () => {
    const schema = makeSchema();
    const makeTableState = (vignette: boolean) => {
      const doc = schema.node('doc', null, [
        schema.node('table', { vignette }, [
          schema.node('table_row', null, [
            schema.node('table_cell', null, [
              paragraph(schema, 'cell text'),
            ]),
          ]),
        ]),
      ]);
      const state = EditorState.create({
        schema,
        doc,
        plugins: [new CustomstylePlugin()],
      });
      return state.apply(state.tr.setSelection(TextSelection.create(state.doc, 4)));
    };
    const outsideState = makeState((s) => [paragraph(s, 'outside')]);

    expect(makeCommand(makeTableState(false)).isSelectionInsideTableCell(makeTableState(false))).toBe(true);
    expect(makeCommand(makeTableState(true)).isSelectionInsideTableCell(makeTableState(true))).toBe(false);
    expect(makeCommand(outsideState).isSelectionInsideTableCell(outsideState)).toBe(false);
  });

  it('computes none, single, repeated, mixed, and reserved style names', () => {
    const single = makeState((schema) => [
      paragraph(schema, 'one', 'Body'),
    ]);
    expect(makeCommand(single).getCustomStyleName()).toBe('Body');

    const repeated = makeState((schema) => [
      paragraph(schema, 'one', 'Body'),
      paragraph(schema, 'two', 'Body'),
    ]);
    const repeatedSelection = repeated.apply(
      repeated.tr.setSelection(
        TextSelection.create(repeated.doc, 1, repeated.doc.content.size - 1)
      )
    );
    expect(makeCommand(repeatedSelection).getCustomStyleName()).toBe('Body');

    const mixed = makeState((schema) => [
      paragraph(schema, 'one', 'Body'),
      paragraph(schema, 'two', 'Caption'),
    ]);
    const mixedSelection = mixed.apply(
      mixed.tr.setSelection(
        TextSelection.create(mixed.doc, 1, mixed.doc.content.size - 1)
      )
    );
    expect(makeCommand(mixedSelection).getCustomStyleName()).toBe('None');

    const reserved = makeState((schema) => [
      paragraph(schema, 'one', 'None-@#$-2'),
    ]);
    expect(makeCommand(reserved).getCustomStyleName()).toBe('None');

    const unstyled = makeState((schema) => [paragraph(schema, 'one')]);
    expect(makeCommand(unstyled).getCustomStyleName()).toBe('None');
  });

  it('rebuilds its menu when props update', () => {
    const initial = makeState((schema) => [paragraph(schema, 'one')]);
    const next = makeState((schema) => [paragraph(schema, 'one', 'Body')], {
      styles: [{ styleName: 'Body', styles: {} }],
    });
    const command = makeCommand(initial);
    const firstMenu = command['_menu'];

    command.update({ dispatch: vi.fn(), editorState: next });

    expect(command.props.editorState).toBe(next);
    expect(command['_menu']).not.toBe(firstMenu);
  });
});
