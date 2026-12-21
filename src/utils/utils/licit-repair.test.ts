/**
 * @license MIT
 * @copyright Copyright 2025 Modus Operandi Inc. All Rights Reserved.
 */

import type { LicitDocument } from '../models/licit-document';
import { attrsNode, blankDocument, blankNode, textNode } from './licit-gen-json';
import { repairDoc } from './licit-repair';

describe('Doc Repair', () => {
  beforeAll(() => {
    Object.defineProperty(global, 'structuredClone', {
      value: (value: unknown): unknown =>
        JSON.parse(JSON.stringify(value)) as unknown,
      writable: true,
    });
  });
  it('should clone the input document and modify it', () => {
    const inputDoc: LicitDocument = {
      ...blankDocument(),
      content: [
        {
          ...blankNode('paragraph'),
          content: [textNode()],
        },
      ],
    };

    const expectedDoc: LicitDocument = {
      ...blankDocument(),
      content: [
        {
          ...blankNode('paragraph'),
          content: [textNode()],
        },
      ],
    };

    const result = repairDoc(inputDoc);
    expect(result).toEqual(expectedDoc);
    expect(result).not.toBe(inputDoc);
  });

  it('should handle nested content correctly', () => {
    const inputDoc: LicitDocument = {
      ...blankDocument(),
      content: [
        {
          ...blankNode('paragraph'),
          content: [
            {
              ...blankNode('nested'),
              content: [textNode(null!), textNode('hello')],
            },
            {
              ...blankNode('table_cell'),
              attrs: {
                colwidth: [null!],
              },
              content: [],
            },
            {
              ...blankNode('noContent'),
              content: undefined,
            },
          ],
        },
      ],
    };

    const expectedDoc: LicitDocument = {
      ...blankDocument(),
      content: [
        {
          ...blankNode('paragraph'),
          content: [
            {
              ...blankNode('nested'),
              content: [textNode(' '), textNode('hello')],
            },
            {
              ...blankNode('table_cell'),
              attrs: {
                colwidth: null,
              },
              content: [{ ...blankNode('paragraph'), content: [textNode()] }],
              type: 'tableCell',
            },
            {
              type: 'noContent',
              attrs: {},
            },
          ],
        },
      ],
    };

    const result = repairDoc(inputDoc);
    expect(result).toEqual(expectedDoc);
  });

  it('should return the original document if there is no content', () => {
    const inputDoc: LicitDocument = blankDocument();

    const result = repairDoc(inputDoc);
    expect(result).toEqual(inputDoc);
  });

  it('should normalize table header, row, and rule types', () => {
    const inputDoc: LicitDocument = blankDocument(
      {
        ...blankNode('table_header'),
        attrs: { background: 'red', colwidth: [null] },
        content: [],
      },
      {
        ...blankNode('table_row'),
        content: [],
      },
      blankNode('hard_break'),
      blankNode('horizontal_rule')
    );

    const result = repairDoc(inputDoc);
    const [header, row, hardBreak, horizontalRule] = result.content;

    expect(header.type).toBe('tableHeader');
    expect(header.attrs?.backgroundColor).toBe('red');
    expect(header.attrs?.background).toBeUndefined();
    expect(header.attrs?.colwidth).toBeNull();
    expect(header.content?.length).toBe(1);

    expect(row.type).toBe('tableRow');
    expect(hardBreak.type).toBe('hardBreak');
    expect(horizontalRule.type).toBe('horizontalRule');
  });

  it('fills empty cells emitted under the tiptap node names', () => {
    const inputDoc: LicitDocument = blankDocument(
      {
        ...blankNode('tableCell'),
        attrs: { colwidth: [null] },
        content: [],
      },
      {
        ...blankNode('tableHeader'),
        content: [],
      }
    );

    const result = repairDoc(inputDoc);
    const [cell, header] = result.content;

    expect(cell.type).toBe('tableCell');
    expect(cell.attrs?.colwidth).toBeNull();
    expect(cell.content?.length).toBe(1);
    expect(cell.content?.[0]?.type).toBe('paragraph');

    expect(header.type).toBe('tableHeader');
    expect(header.content?.length).toBe(1);
    expect(header.content?.[0]?.type).toBe('paragraph');
  });

  it('fills an empty tableRow with a blank cell', () => {
    const inputDoc: LicitDocument = blankDocument({
      ...blankNode('tableRow'),
      content: [],
    });

    const result = repairDoc(inputDoc);
    const row = result.content[0];

    expect(row.content?.length).toBe(1);
    expect(row.content?.[0]?.type).toBe('tableCell');
    expect(row.content?.[0]?.content?.[0]?.type).toBe('paragraph');
  });

  it('fills an empty table with a blank row and cell', () => {
    const inputDoc: LicitDocument = blankDocument({
      ...blankNode('table'),
      content: [],
    });

    const result = repairDoc(inputDoc);
    const table = result.content[0];

    expect(table.content?.length).toBe(1);
    expect(table.content?.[0]?.type).toBe('tableRow');
    expect(table.content?.[0]?.content?.[0]?.type).toBe('tableCell');
  });

  it('keeps existing cell content and respects existing backgroundColor', () => {
    const inputDoc: LicitDocument = blankDocument({
      ...blankNode('table_cell'),
      attrs: {
        colwidth: [120],
        background: 'blue',
        backgroundColor: 'green',
      },
      content: [{ ...blankNode('paragraph'), content: [textNode('x')] }],
    });

    const result = repairDoc(inputDoc);
    const cell = result.content[0];

    expect(cell.type).toBe('tableCell');
    expect(cell.attrs?.colwidth).toEqual([120]);
    expect(cell.attrs?.backgroundColor).toBe('green');
    expect(cell.attrs?.background).toBeUndefined();
    expect(cell.content?.length).toBe(1);
  });

  it('wraps a legacy direct EIC image in enhanced_table_figure_image', () => {
    const image = {
      ...blankNode('image'),
      attrs: {
        alt: 'Imported figure',
        height: 180,
        src: '/figure.png',
        width: 320,
      },
    };
    const inputDoc = blankDocument(
      {
        ...blankNode('enhanced_table_figure'),
        content: [
          {
            ...blankNode('enhanced_table_figure_body'),
            content: [image],
          },
          blankNode('enhanced_table_figure_capco', textNode(' ')),
        ],
      },
      blankNode('paragraph', textNode('Following content'))
    );

    const result = repairDoc(inputDoc);
    const body = result.content[0].content?.[0];

    expect(body?.content?.[0]?.type).toBe('enhanced_table_figure_image');
    expect(body?.content?.[0]?.content?.[0]).toEqual(image);
    expect(result.content[1]).toEqual(
      blankNode('paragraph', textNode('Following content'))
    );
    expect(inputDoc.content[0].content?.[0].content).toEqual([image]);
  });

  it('wraps a legacy paragraph-wrapped EIC image in enhanced_table_figure_image', () => {
    const image = blankNode('image');
    const inputDoc = blankDocument(
      blankNode(
        'enhanced_table_figure',
        blankNode('enhanced_table_figure_body', blankNode('paragraph', image)),
        blankNode('enhanced_table_figure_capco', textNode(' '))
      )
    );

    const result = repairDoc(inputDoc);
    const body = result.content[0].content?.[0];

    expect(body?.content?.[0]?.type).toBe('enhanced_table_figure_image');
    expect(body?.content?.[0]?.content?.[0]).toEqual(image);
  });

  it('wraps a legacy bare EIC table in enhanced_table_figure_table', () => {
    const table = blankNode('table');
    const inputDoc = blankDocument(
      blankNode(
        'enhanced_table_figure',
        blankNode('enhanced_table_figure_body', table),
        blankNode('enhanced_table_figure_capco', textNode(' '))
      )
    );

    const result = repairDoc(inputDoc);
    const body = result.content[0].content?.[0];

    expect(body?.content?.[0]?.type).toBe('enhanced_table_figure_table');
    // The empty table fixture is filled with a blank row by the
    // empty-table repair.
    const wrapped = body?.content?.[0]?.content?.[0];
    expect(wrapped?.type).toBe('table');
    expect(wrapped?.content?.[0]?.type).toBe('tableRow');
  });

  it('recovers displaced notes from legacy EIC body', () => {
    const table = blankNode('table');
    const noteText = textNode('Note text');
    const inputDoc = blankDocument(
      blankNode(
        'enhanced_table_figure',
        blankNode(
          'enhanced_table_figure_body',
          table,
          blankNode('paragraph', noteText)
        ),
        blankNode('enhanced_table_figure_capco', textNode(' '))
      )
    );

    const result = repairDoc(inputDoc);
    const figure = result.content[0];
    // Body should only have the table wrapper
    const body = figure.content?.[0];
    expect(body?.content?.length).toBe(1);
    expect(body?.content?.[0]?.type).toBe('enhanced_table_figure_table');
    // A notes node should be inserted after the body
    const notes = figure.content?.[1];
    expect(notes?.type).toBe('enhanced_table_figure_notes');
    expect(notes?.content?.[0]?.content?.[0]).toEqual(noteText);
  });

  it('appends displaced notes to existing EIC notes node', () => {
    const image = blankNode('image');
    const inputDoc = blankDocument(
      blankNode(
        'enhanced_table_figure',
        blankNode(
          'enhanced_table_figure_body',
          image,
          blankNode('paragraph', textNode('Recovered'))
        ),
        blankNode(
          'enhanced_table_figure_notes',
          blankNode('paragraph', textNode('Existing'))
        ),
        blankNode('enhanced_table_figure_capco', textNode(' '))
      )
    );

    const result = repairDoc(inputDoc);
    const figure = result.content[0];
    const notes = figure.content?.[1];
    expect(notes?.type).toBe('enhanced_table_figure_notes');
    expect(notes?.content?.length).toBe(2);
    expect(notes?.content?.[0]?.content?.[0]?.text).toBe('Existing');
    expect(notes?.content?.[1]?.content?.[0]?.text).toBe('Recovered');
  });

  it('does not alter EIC body that already has wrapper nodes', () => {
    const inputDoc = blankDocument(
      blankNode(
        'enhanced_table_figure',
        blankNode(
          'enhanced_table_figure_body',
          blankNode('enhanced_table_figure_table', blankNode('table'))
        ),
        blankNode('enhanced_table_figure_capco', textNode(' '))
      )
    );

    const result = repairDoc(inputDoc);
    const body = result.content[0].content?.[0];
    expect(body?.content?.[0]?.type).toBe('enhanced_table_figure_table');
    expect(body?.content?.length).toBe(1);
  });

  // Mark name/format migration (bold/italic → combinedStyle, etc.) is the
  // consuming app's job — repairDoc leaves marks untouched.
  it('leaves marks unchanged', () => {
    const inputDoc: LicitDocument = blankDocument(
      blankNode('paragraph', {
        ...textNode('underlined'),
        marks: ['underline'],
      })
    );

    const result = repairDoc(inputDoc);
    const text = result.content[0].content?.[0];
    expect(text?.marks).toEqual(['underline']);
  });

  it('remints duplicated objectIds so all ids are unique', () => {
    const inputDoc: LicitDocument = blankDocument(
      attrsNode('paragraph', { objectId: 'dup-1' }, textNode()),
      attrsNode('paragraph', { objectId: 'dup-1' }, textNode()),
      attrsNode('paragraph', { objectId: 'uniq-1' }, textNode())
    );

    const result = repairDoc(inputDoc);
    const ids = result.content.map((node) => node.attrs?.objectId);
    expect(ids[0]).toBe('dup-1');
    expect(ids[2]).toBe('uniq-1');
    expect(ids[1]).toBeTruthy();
    expect(ids[1]).not.toBe('dup-1');
    expect(new Set(ids).size).toBe(3);
  });

  it('remints duplicated objectIds on nested nodes', () => {
    const inputDoc: LicitDocument = blankDocument(
      attrsNode(
        'section',
        { objectId: 'sec-1' },
        attrsNode('paragraph', { objectId: 'dup-2' }, textNode())
      ),
      attrsNode(
        'section',
        { objectId: 'sec-2' },
        attrsNode('paragraph', { objectId: 'dup-2' }, textNode())
      )
    );

    const result = repairDoc(inputDoc);
    const first = result.content[0].content?.[0].attrs?.objectId;
    const second = result.content[1].content?.[0].attrs?.objectId;
    expect(first).toBe('dup-2');
    expect(second).toBeTruthy();
    expect(second).not.toBe('dup-2');
    expect(result.content[0].attrs?.objectId).toBe('sec-1');
    expect(result.content[1].attrs?.objectId).toBe('sec-2');
  });
});
