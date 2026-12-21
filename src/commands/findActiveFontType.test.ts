/**
 * @license MIT
 * @copyright Copyright 2025 Modus Operandi Inc. All Rights Reserved.
 */

import { EditorState, TextSelection } from '@tiptap/pm/state';
import { Schema } from '@tiptap/pm/model';
import { schema } from 'prosemirror-schema-basic';
import { MARK_FONT_TYPE } from './MarkNames';
import { HEADING } from './NodeNames';
import findActiveFontType from './findActiveFontType';
import findActiveMark from '../licit/findActiveMark';
import { FontTypeMarkSpec } from '../licit/specs/fontTypeMarkSpec';

import type { Mock } from 'vitest';
vi.mock('../licit/findActiveMark', () => mockModule(() => vi.fn()));

const createState = (selection, storedMarks = []) => {
  return {
    schema: {
      marks: {
        [MARK_FONT_TYPE]: FontTypeMarkSpec, // Use an existing valid mark
      },
      nodes: { [HEADING]: schema.nodes.heading },
    },
    doc: schema.node('doc', null, [
      schema.node('paragraph', null, [schema.text('Hello World')]),
    ]),
    selection,
    tr: { storedMarks },
    storedMarks,
  } as unknown as EditorState;
};

describe('findActiveFontType', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('returns default font type when no mark is present', () => {
    const doc = schema.node('doc', null, [schema.node('paragraph', null, [])]);
    const state = createState(EditorState.create({ doc }).selection);
    expect(findActiveFontType(state)).toBe('Arial');
  });

  it('returns font type from storedMarks when selection is empty', () => {
    const doc = schema.node('doc', null, [
      schema.node('paragraph', null, [schema.text('Test text')]),
    ]);
    const selection = TextSelection.create(doc, 0);
    const storedMarks = [
      { type: FontTypeMarkSpec, attrs: { name: 'dummy-font' } },
    ];

    const state = createState(selection, storedMarks);
    expect(findActiveFontType(state)).toBe('dummy-font');
  });

  it('should return default font type if $cursor.marks has value', () => {
    const doc = schema.node('doc', null, [
      schema.node('paragraph', null, [schema.text('Test text')]),
    ]);

    const selection = {
      ...EditorState.create({ doc }).selection,
      empty: true,
      $cursor: { marks: vi.fn() },
    };
    const state = {
      schema: {
        marks: {
          [MARK_FONT_TYPE]: FontTypeMarkSpec,
        },
        nodes: { [HEADING]: schema.nodes.heading },
      },
      doc: schema.node('doc', null, [
        schema.node('paragraph', null, [schema.text('Hello World')]),
      ]),
      selection,
      tr: {},
    } as unknown as EditorState;

    expect(findActiveFontType(state)).toBe('Arial');
  });

  it('returns default type when no markType is present', () => {
    (findActiveMark as Mock).mockReturnValue({
      attrs: { name: 'dummy-font' },
    });
    const doc = schema.node('doc', null, [
      schema.node('paragraph', null, [schema.text('Hello, world!')]),
    ]);

    const selection = {
      ...EditorState.create({ doc }).selection,
      empty: false,
    };
    const state = {
      schema: {
        marks: {},
        nodes: { [HEADING]: schema.nodes.heading },
      },
      doc: schema.node('doc', null, [
        schema.node('paragraph', null, [schema.text('Hello World')]),
      ]),
      selection,
    } as unknown as EditorState;

    expect(findActiveFontType(state)).toBe('Arial');
  });

  it('returns font type from active mark in selection', () => {
    (findActiveMark as Mock).mockReturnValue({
      attrs: { name: 'dummy-font' },
    });
    const doc = schema.node('doc', null, [
      schema.node('paragraph', null, [schema.text('Hello, world!')]),
    ]);
    const state = createState({
      ...EditorState.create({ doc }).selection,
      empty: false,
    });

    expect(findActiveFontType(state)).toBe('dummy-font');
  });

  it('if marks not having font type then shpuld return default font', () => {
    (findActiveMark as Mock).mockReturnValue(null);

    const doc = schema.node('doc', null, [
      schema.node('paragraph', null, [schema.text('Hello, world!')]),
    ]);
    const state = createState({
      ...EditorState.create({ doc }).selection,
      empty: false,
    });
    expect(findActiveFontType(state)).toBe('Arial');
  });

  it('uses and normalizes the effective table-cell font when no mark remains', () => {
    const tableSchema = new Schema({
      nodes: {
        doc: { content: 'table' },
        text: { group: 'inline' },
        paragraph: { content: 'inline*' },
        table: { content: 'row', tableRole: 'table' },
        row: { content: 'header', tableRole: 'row' },
        header: {
          content: 'paragraph',
          tableRole: 'header_cell',
          attrs: { fontName: { default: null } },
        },
      },
      marks: { [MARK_FONT_TYPE]: FontTypeMarkSpec },
    });
    const doc = tableSchema.nodes.doc.create(null, [
      tableSchema.nodes.table.create(null, [
        tableSchema.nodes.row.create(null, [
          tableSchema.nodes.header.create(
            { fontName: '"Times New Roman", serif' },
            [
              tableSchema.nodes.paragraph.create(
                null,
                tableSchema.text('Header')
              ),
            ]
          ),
        ]),
      ]),
    ]);

    expect(findActiveFontType(EditorState.create({ doc }))).toBe(
      'Times New Roman'
    );
  });
});
