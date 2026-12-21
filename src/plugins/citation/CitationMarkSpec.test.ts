/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { DOMSerializer, Schema } from '@tiptap/pm/model';
import { schema as baseSchema } from 'prosemirror-test-builder';
import {
  CitationMarkSpec,
  citationMarkOptions,
  CitationEntry,
} from './CitationMarkSpec';
import { CITATION_MARK, CITATION_MARK_CLASS } from './Constants';
import { findMergeableMarks } from '../overlapping-marks';

const testSchema = new Schema({
  nodes: baseSchema.spec.nodes,
  marks: baseSchema.spec.marks.addToEnd(CITATION_MARK, CitationMarkSpec),
});

describe('CitationMarkSpec', () => {
  it('should configure the mergeable mark options', () => {
    expect(citationMarkOptions.name).toBe('citation');
    expect(citationMarkOptions.markClass).toBe('citation-mark');
    expect(citationMarkOptions.hoverClass).toBe('citation-hover');
    expect(citationMarkOptions.inclusive).toBe(false);
    expect(
      citationMarkOptions.renderEntryText?.({
        id: 'e1',
        referenceId: 'r1',
      })
    ).toBe('r1');
  });

  it('should render a span.citation-mark with data-entries', () => {
    const markType = testSchema.marks[CITATION_MARK];
    const entries: CitationEntry[] = [{ id: 'e1', referenceId: 'ref-1' }];
    const mark = markType.create({ entries });
    const spec = CitationMarkSpec.toDOM?.(mark, true) as [
      string,
      Record<string, string>,
      number,
    ];
    expect(spec[0]).toBe('span');
    expect(spec[1].class).toBe(CITATION_MARK_CLASS);
    expect(spec[1]['data-citation']).toBe('');
    expect(JSON.parse(spec[1]['data-entries'])).toEqual(entries);
    expect(spec[2]).toBe(0);
  });

  it('should parse entries back from data-entries', () => {
    const parseRule = CitationMarkSpec.parseDOM?.[0];
    expect(parseRule?.tag).toBe('span[data-citation]');
    const getAttrs = parseRule?.getAttrs as (
      dom: unknown
    ) => { entries: CitationEntry[] } | false;

    const dom = document.createElement('span');
    dom.setAttribute('data-citation', '');
    dom.setAttribute(
      'data-entries',
      JSON.stringify([{ id: 'e1', referenceId: 'ref-1' }])
    );
    const attrs = getAttrs(dom) as { entries: CitationEntry[] };
    expect(attrs.entries).toEqual([{ id: 'e1', referenceId: 'ref-1' }]);
  });

  it('should return empty entries for missing or invalid data-entries', () => {
    const parseRule = CitationMarkSpec.parseDOM?.[0];
    const getAttrs = parseRule?.getAttrs as (
      dom: unknown
    ) => { entries: CitationEntry[] } | false;
    const dom = document.createElement('span');
    expect((getAttrs(dom) as { entries: [] }).entries).toEqual([]);

    dom.setAttribute('data-entries', '{not-json');
    expect((getAttrs(dom) as { entries: [] }).entries).toEqual([]);

    expect(getAttrs('text')).toBe(false);
  });

  it('should round-trip a marked doc through DOM serialization', () => {
    const markType = testSchema.marks[CITATION_MARK];
    const entries: CitationEntry[] = [
      { id: 'e1', referenceId: 'ref-1' },
      { id: 'e2', referenceId: null },
    ];
    const mark = markType.create({ entries });
    const doc = testSchema.node('doc', null, [
      testSchema.node('paragraph', null, [
        testSchema.text('plain '),
        testSchema.text('cited', [mark]),
      ]),
    ]);

    const found = findMergeableMarks<CitationEntry>(doc, CITATION_MARK);
    expect(found.length).toBe(1);
    expect(found[0].entries).toEqual(entries);

    const dom = DOMSerializer.fromSchema(testSchema).serializeNode(
      doc.child(0).child(1)
    ) as HTMLElement;
    expect(dom.getAttribute('data-entries')).toBe(JSON.stringify(entries));
  });
});
