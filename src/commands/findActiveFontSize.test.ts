/**
 * @license MIT
 * @copyright Copyright 2025 Modus Operandi Inc. All Rights Reserved.
 */

import { EditorState, TextSelection } from '@tiptap/pm/state';
import { schema } from 'prosemirror-schema-basic';
import { MARK_FONT_SIZE } from './MarkNames';
import { HEADING } from './NodeNames';
import findActiveFontSize from './findActiveFontSize';
import findActiveMark from '../licit/findActiveMark';
import { findParentNodeOfType } from 'prosemirror-utils';
import { FontSizeMarkSpec } from '../licit/specs/fontSizeMarkSpec';

import type { Mock } from 'vitest';
vi.mock('../licit/findActiveMark', () => mockModule(() => vi.fn()));
// Mock the module and findParentNodeOfType
vi.mock('prosemirror-utils', () =>
  mockModule(async () => ({
    ...(await vi.importActual('prosemirror-utils')),
    findParentNodeOfType: vi.fn(),
  }))
);

const createState = (selection, storedMarks = []) => {
  return {
    schema: {
      marks: {
        [MARK_FONT_SIZE]: FontSizeMarkSpec, // Use an existing valid mark
      },
      nodes: { [HEADING]: schema.nodes.heading },
    },
    doc: schema.node('doc', null, [
      schema.node('paragraph', null, [schema.text('Hello World')]),
    ]),
    selection: selection.$from
      ? selection
      : { ...selection, $from: { depth: 0 } },
    tr: { storedMarks },
    storedMarks,
  } as unknown as EditorState;
};

describe('findActiveFontSize', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('returns default size when no mark is present', () => {
    const doc = schema.node('doc', null, [schema.node('paragraph', null, [])]);
    const state = createState(EditorState.create({ doc }).selection);
    expect(findActiveFontSize(state)).toBe('11');
  });

  it('returns a decimal effective font size from the selected table cell', () => {
    const selection = {
      empty: true,
      $from: { depth: 0 },
      forEachCell: (callback: (node: unknown) => void) =>
        callback({
          attrs: { fontSize: '10.70pt' },
          descendants: (visitor: (node: unknown) => void) =>
            visitor({ isText: true, text: 'cell', marks: [] }),
        }),
    };
    const state = createState(selection);

    expect(findActiveFontSize(state)).toBe('10.7');
  });

  it('returns font size from storedMarks when selection is empty', () => {
    const doc = schema.node('doc', null, [
      schema.node('paragraph', null, [schema.text('Test text')]),
    ]);
    const selection = TextSelection.create(doc, 0);
    const storedMarks = [{ type: FontSizeMarkSpec, attrs: { pt: 18 } }];

    const state = createState(selection, storedMarks);
    expect(findActiveFontSize(state)).toBe('18');
  });

  it('returns default size when stored mark has no point size', () => {
    const doc = schema.node('doc', null, [
      schema.node('paragraph', null, [schema.text('Test text')]),
    ]);
    const selection = TextSelection.create(doc, 1);
    const storedMarks = [{ type: FontSizeMarkSpec, attrs: { pt: 0 } }];

    const state = createState(selection, storedMarks);
    expect(findActiveFontSize(state)).toBe('11');
  });

  it('should return default font size if $cursor.marks has value', () => {
    const doc = schema.node('doc', null, [
      schema.node('paragraph', null, [schema.text('Test text')]),
    ]);

    const selection = {
      ...EditorState.create({ doc }).selection,
      empty: true,
      $from: { depth: 0 },
      $cursor: { marks: vi.fn() },
    };
    const state = {
      schema: {
        marks: {
          [MARK_FONT_SIZE]: FontSizeMarkSpec,
        },
        nodes: { [HEADING]: schema.nodes.heading },
      },
      doc: schema.node('doc', null, [
        schema.node('paragraph', null, [schema.text('Hello World')]),
      ]),
      selection,
      tr: {},
    } as unknown as EditorState;

    expect(findActiveFontSize(state)).toBe('11');
  });

  it('returns default size when no markType is present', () => {
    (findActiveMark as Mock).mockReturnValue({ attrs: { pt: 14 } });
    const doc = schema.node('doc', null, [
      schema.node('paragraph', null, [schema.text('Hello, world!')]),
    ]);

    const selection = {
      ...EditorState.create({ doc }).selection,
      empty: false,
      $from: { depth: 0 },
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

    expect(findActiveFontSize(state)).toBe('11');
  });

  it('returns font size from active mark in selection', () => {
    (findActiveMark as Mock).mockReturnValue({ attrs: { pt: 14 } });
    const doc = schema.node('doc', null, [
      schema.node('paragraph', null, [schema.text('Hello, world!')]),
    ]);
    const state = createState({
      ...EditorState.create({ doc }).selection,
      empty: false,
    });

    expect(findActiveFontSize(state)).toBe('14');
  });

  it('should return the default size if heading is empty', () => {
    (findActiveMark as Mock).mockReturnValue(null);

    const doc = schema.node('doc', null, [
      schema.node('paragraph', null, [schema.text('Hello, world!')]),
    ]);

    const selection = {
      ...EditorState.create({ doc }).selection,
      empty: false,
      $from: { depth: 0 },
    };
    const state = {
      schema: {
        marks: {
          [MARK_FONT_SIZE]: FontSizeMarkSpec,
        },
        nodes: {},
      },
      doc: schema.node('doc', null, [
        schema.node('paragraph', null, [schema.text('Hello World')]),
      ]),
      selection,
    } as unknown as EditorState;

    expect(findActiveFontSize(state)).toBe('11');
  });

  it('should returns default size if findParentNodeOfType is null', () => {
    (findActiveMark as Mock).mockReturnValue(null);
    (findParentNodeOfType as Mock).mockReturnValue(
      vi.fn().mockReturnValue(null)
    );

    const doc = schema.node('doc', null, [
      schema.node('paragraph', null, [schema.text('Hello, world!')]),
    ]);
    const state = createState({
      ...EditorState.create({ doc }).selection,
      empty: false,
    });
    expect(findActiveFontSize(state)).toBe('11');
  });

  it('returns font size based on heading level', () => {
    (findActiveMark as Mock).mockReturnValue(null);
    (findParentNodeOfType as Mock).mockReturnValue(
      vi.fn().mockReturnValue({
        node: { attrs: { level: '2' } },
      })
    );

    const doc = schema.node('doc', null, [
      schema.node('paragraph', null, [schema.text('Hello, world!')]),
    ]);
    const state = createState({
      ...EditorState.create({ doc }).selection,
      empty: false,
    });
    expect(findActiveFontSize(state)).toBe(18);
  });

  it('returns default size for an unmapped heading level', () => {
    (findActiveMark as Mock).mockReturnValue(null);
    (findParentNodeOfType as Mock).mockReturnValue(
      vi.fn().mockReturnValue({
        node: { attrs: { level: '7' } },
      })
    );

    const doc = schema.node('doc', null, [
      schema.node('paragraph', null, [schema.text('Hello, world!')]),
    ]);
    const state = createState({
      ...EditorState.create({ doc }).selection,
      empty: false,
    });
    expect(findActiveFontSize(state)).toBe('11');
  });

  it('returns default size if no heading or mark is found', () => {
    (findActiveMark as Mock).mockReturnValue(null);
    (findParentNodeOfType as Mock).mockReturnValue(null);

    const doc = schema.node('doc', null, [schema.node('paragraph', null, [])]);
    const state = createState(EditorState.create({ doc }).selection);
    expect(findActiveFontSize(state)).toBe('11');
  });
});
