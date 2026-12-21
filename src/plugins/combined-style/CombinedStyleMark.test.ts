/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { DOMSerializer, Schema } from '@tiptap/pm/model';
import { EditorState, Transaction } from '@tiptap/pm/state';
import {
  applyCombinedStyle,
  readCombinedAttrs,
  createCombinedStyleSpec,
} from './CombinedStyleMark';

const MARK_NAME = 'combinedStyle';

function makeSchema(): Schema {
  return new Schema({
    nodes: {
      doc: { content: 'paragraph+' },
      paragraph: {
        content: 'text*',
        group: 'block',
        toDOM: () => ['p', 0],
      },
      text: {},
    },
    marks: {
      [MARK_NAME]: createCombinedStyleSpec(MARK_NAME),
    },
  });
}

function makeState(schema: Schema, text = 'hello world'): EditorState {
  const doc = schema.node('doc', null, [
    schema.node('paragraph', null, schema.text(text)),
  ]);
  return EditorState.create({ schema, doc });
}

describe('applyCombinedStyle', () => {
  it('adds a flag to unmarked text', () => {
    const schema = makeSchema();
    const state = makeState(schema);
    const markType = schema.marks[MARK_NAME];
    const tr = state.tr;
    applyCombinedStyle(tr, 0, 11, markType, { bold: true });
    expect(tr.steps.length).toBeGreaterThan(0);
    const text = tr.doc.nodeAt(1);
    expect(readCombinedAttrs(text, markType)).toEqual({ bold: true });
  });

  it('emits no steps when the resulting mark is identical', () => {
    const schema = makeSchema();
    const state = makeState(schema);
    const markType = schema.marks[MARK_NAME];
    const tr: Transaction = state.tr;
    applyCombinedStyle(tr, 0, 11, markType, { bold: true });
    const next = state.apply(tr);

    // Second pass with the same patch must be a no-op — otherwise
    // appendTransaction-driven style re-application loops forever.
    const tr2 = next.tr;
    applyCombinedStyle(tr2, 0, 11, markType, { bold: true });
    expect(tr2.steps.length).toBe(0);
    expect(tr2.docChanged).toBe(false);
  });

  it('emits no steps when clearing a flag that is not set', () => {
    const schema = makeSchema();
    const state = makeState(schema);
    const markType = schema.marks[MARK_NAME];
    const tr = state.tr;
    applyCombinedStyle(tr, 0, 11, markType, { bold: null });
    expect(tr.steps.length).toBe(0);
    expect(tr.docChanged).toBe(false);
  });

  it('merges into existing mark attrs instead of replacing', () => {
    const schema = makeSchema();
    const state = makeState(schema);
    const markType = schema.marks[MARK_NAME];
    let tr = state.tr;
    applyCombinedStyle(tr, 0, 11, markType, { bold: true });
    const next = state.apply(tr);

    tr = next.tr;
    applyCombinedStyle(tr, 0, 11, markType, { italic: true });
    const text = tr.doc.nodeAt(1);
    expect(readCombinedAttrs(text, markType)).toEqual({
      bold: true,
      italic: true,
    });
  });

  it('keeps flag:false as an explicit-off attr', () => {
    const schema = makeSchema();
    const state = makeState(schema);
    const markType = schema.marks[MARK_NAME];
    const tr = state.tr;
    applyCombinedStyle(tr, 0, 11, markType, { bold: false });
    const text = tr.doc.nodeAt(1);
    expect(readCombinedAttrs(text, markType)).toEqual({ bold: false });
  });

  it('removes the mark when all flags are cleared', () => {
    const schema = makeSchema();
    const state = makeState(schema);
    const markType = schema.marks[MARK_NAME];
    let tr = state.tr;
    applyCombinedStyle(tr, 0, 11, markType, { bold: true });
    const next = state.apply(tr);

    tr = next.tr;
    applyCombinedStyle(tr, 0, 11, markType, { bold: null });
    const text = tr.doc.nodeAt(1);
    expect(readCombinedAttrs(text, markType)).toEqual({});
    expect(text.marks.length).toBe(0);
  });

  it('does not bleed onto the sibling text node', () => {
    const schema = makeSchema();
    const markType = schema.marks[MARK_NAME];
    const bold = markType.create({ underline: true });
    const doc = schema.node('doc', null, [
      schema.node('paragraph', null, [
        schema.text('abc', [bold]),
        schema.text('def'),
      ]),
    ]);
    const state = EditorState.create({ schema, doc });
    const tr = state.tr;
    // 'abc' spans positions 1..4; patch only it.
    applyCombinedStyle(tr, 1, 4, markType, { bold: true });
    const para = tr.doc.firstChild;
    expect(readCombinedAttrs(para.child(0), markType)).toEqual({
      underline: true,
      bold: true,
    });
    expect(readCombinedAttrs(para.child(1), markType)).toEqual({});
  });
});


describe('combined style serialization', () => {
  function serialize(text: Parameters<Schema['text']>[0], attrs: Record<string, boolean | null>): string {
    const schema = makeSchema();
    const markType = schema.marks[MARK_NAME];
    const mark = markType.create(attrs);
    const doc = schema.node('doc', null, [
      schema.node('paragraph', null, schema.text(text, [mark])),
    ]);
    const host = document.createElement('div');
    host.appendChild(DOMSerializer.fromSchema(schema).serializeFragment(doc.content));
    const styled = host.querySelector('span');
    return styled?.getAttribute('style') ?? '';
  }

  it('serializes underline and strike in one text-decoration declaration', () => {
    const style = serialize('styled', { underline: true, strike: true });
    expect(style).toContain('text-decoration: underline line-through');
    expect((style.match(/text-decoration:/g) ?? []).length).toBe(1);
  });

  it('serializes other font combinations independently of decoration', () => {
    const style = serialize('styled', {
      underline: true,
      strike: true,
      bold: true,
      italic: true,
    });
    expect(style).toContain('font-weight: 700');
    expect(style).toContain('font-style: italic');
    expect(style).toContain('text-decoration: underline line-through');
  });

  it('keeps explicit underline-off and strike-off in one neutral declaration', () => {
    const style = serialize('styled', { underline: false, strike: false });
    expect((style.match(/text-decoration:/g) ?? []).length).toBe(1);
    expect(style).toContain('text-decoration: none');
  });
});
