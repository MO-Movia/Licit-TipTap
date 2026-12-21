/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Schema } from '@tiptap/pm/model';
import type { MarkSpec } from '@tiptap/pm/model';
import { EditorState, TextSelection, Transaction } from '@tiptap/pm/state';
import {
  applyMergeableMark,
  removeMergeableMarkEntry,
  updateMergeableMarkEntry,
  findMergeableMarks,
  createMergeableMark,
} from './MergeableMark';
import { createOverlappingMarkPlugin } from './OverlappingMarkPlugin';
import type { Entry } from './types';

interface TestEntry extends Entry {
  id: string;
}

const TEST_OPTIONS = {
  name: 'testMark',
  markClass: 'test-mark',
  hoverClass: 'test-hover',
};

function makeSchema() {
  const citationLike: MarkSpec = {
    attrs: { entries: { default: [] } },
    toDOM: () => ['span', { class: 'test-mark' }, 0],
    parseDOM: [{ tag: 'span[data-testMark]' }],
  };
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
      [TEST_OPTIONS.name]: citationLike,
    },
  });
}

function makeState(schema: Schema, text = 'hello world') {
  const doc = schema.node('doc', null, [
    schema.node('paragraph', null, schema.text(text)),
  ]);
  const state = EditorState.create({ schema, doc });
  return state;
}

function selectAll(state: EditorState): Transaction {
  return state.tr.setSelection(
    TextSelection.create(state.doc, 0, state.doc.content.size - 1)
  );
}

describe('mergeable marks', () => {
  it('creates a mark with entries attr', () => {
    const mark = createMergeableMark<TestEntry>(TEST_OPTIONS);
    expect(mark.name).toBe(TEST_OPTIONS.name);
  });

  it('applyMergeableMark adds an entry to text in range', () => {
    const schema = makeSchema();
    const state = makeState(schema);
    const markType = schema.marks[TEST_OPTIONS.name];
    const tr = selectAll(state);
    applyMergeableMark(tr, 0, 5, markType, { id: 'e1' });
    const doc = tr.doc;
    const marks = findMergeableMarks<TestEntry>(doc, TEST_OPTIONS.name);
    expect(marks.length).toBe(1);
    expect(marks[0].entries.map((e) => e.id)).toEqual(['e1']);
  });

  it('applyMergeableMark merges a second entry without replacing the first', () => {
    const schema = makeSchema();
    const state = makeState(schema);
    const markType = schema.marks[TEST_OPTIONS.name];
    let tr = selectAll(state);
    applyMergeableMark(tr, 0, 5, markType, { id: 'e1' });
    const newState = state.apply(tr);
    tr = newState.tr;
    applyMergeableMark(tr, 0, 5, markType, { id: 'e2' });
    const marks = findMergeableMarks<TestEntry>(tr.doc, TEST_OPTIONS.name);
    const entries = marks[0].entries.map((e) => e.id);
    expect(entries).toContain('e1');
    expect(entries).toContain('e2');
  });

  it('applyMergeableMark deduplicates entries by id', () => {
    const schema = makeSchema();
    const state = makeState(schema);
    const markType = schema.marks[TEST_OPTIONS.name];
    let tr = selectAll(state);
    applyMergeableMark(tr, 0, 5, markType, { id: 'e1' });
    const newState = state.apply(tr);
    tr = newState.tr;
    applyMergeableMark(tr, 0, 5, markType, { id: 'e1' });
    const marks = findMergeableMarks<TestEntry>(tr.doc, TEST_OPTIONS.name);
    expect(marks[0].entries.map((e) => e.id)).toEqual(['e1']);
  });

  it('removeMergeableMarkEntry removes one entry, keeps others', () => {
    const schema = makeSchema();
    const state = makeState(schema);
    const markType = schema.marks[TEST_OPTIONS.name];
    let tr = selectAll(state);
    applyMergeableMark(tr, 0, 5, markType, { id: 'e1' });
    let newState = state.apply(tr);
    tr = newState.tr;
    applyMergeableMark(tr, 0, 5, markType, { id: 'e2' });
    newState = newState.apply(tr);
    tr = newState.tr;
    removeMergeableMarkEntry(tr, 0, 5, markType, 'e1');
    const marks = findMergeableMarks<TestEntry>(tr.doc, TEST_OPTIONS.name);
    expect(marks[0].entries.map((e) => e.id)).toEqual(['e2']);
  });

  it('removeMergeableMarkEntry removes the mark when last entry removed', () => {
    const schema = makeSchema();
    const state = makeState(schema);
    const markType = schema.marks[TEST_OPTIONS.name];
    let tr = selectAll(state);
    applyMergeableMark(tr, 0, 5, markType, { id: 'e1' });
    const newState = state.apply(tr);
    tr = newState.tr;
    removeMergeableMarkEntry(tr, 0, 5, markType, 'e1');
    const marks = findMergeableMarks<TestEntry>(tr.doc, TEST_OPTIONS.name);
    expect(marks.length).toBe(0);
  });

  it('updateMergeableMarkEntry patches an entry by id', () => {
    interface PatchedEntry extends Entry {
      id: string;
      flag?: boolean;
    }
    const schema = makeSchema();
    const state = makeState(schema);
    const markType = schema.marks[TEST_OPTIONS.name];
    let tr = selectAll(state);
    applyMergeableMark<PatchedEntry>(tr, 0, 5, markType, {
      id: 'e1',
      flag: false,
    });
    const newState = state.apply(tr);
    tr = newState.tr;
    updateMergeableMarkEntry<PatchedEntry>(tr, 0, 5, markType, 'e1', {
      flag: true,
    });
    const marks = findMergeableMarks<PatchedEntry>(tr.doc, TEST_OPTIONS.name);
    expect(marks[0].entries[0].flag).toBe(true);
  });
});

describe('OverlappingMarkPlugin', () => {
  it('reuses the decoration set for non-doc transactions with unchanged hover', () => {
    const schema = makeSchema();
    const plugin = createOverlappingMarkPlugin<TestEntry>(
      TEST_OPTIONS.name,
      TEST_OPTIONS
    );
    const markType = schema.marks[TEST_OPTIONS.name];
    let state = makeState(schema);
    const tr0 = selectAll(state);
    applyMergeableMark(tr0, 0, 5, markType, { id: 'e1' });
    state = EditorState.create({ schema, doc: tr0.doc, plugins: [plugin] });

    const before = plugin.getState(state);
    // A selection-only transaction must not rebuild the O(doc) set.
    state = state.apply(
      state.tr.setSelection(TextSelection.create(state.doc, 1))
    );
    expect(plugin.getState(state)).toBe(before);
    // A hover-meta transaction that resolves to the same id also bails.
    state = state.apply(state.tr.setMeta(`${TEST_OPTIONS.name}Hover`, null));
    expect(plugin.getState(state)).toBe(before);
  });

  it('rebuilds decorations on doc changes and hover changes', () => {
    const schema = makeSchema();
    const plugin = createOverlappingMarkPlugin<TestEntry>(
      TEST_OPTIONS.name,
      TEST_OPTIONS
    );
    const markType = schema.marks[TEST_OPTIONS.name];
    let state = makeState(schema);
    const tr0 = selectAll(state);
    applyMergeableMark(tr0, 0, 5, markType, { id: 'e1' });
    state = EditorState.create({ schema, doc: tr0.doc, plugins: [plugin] });
    const before = plugin.getState(state);

    // Hovering a new id rebuilds with the hover class applied.
    state = state.apply(state.tr.setMeta(`${TEST_OPTIONS.name}Hover`, 'e1'));
    const hovered = plugin.getState(state);
    expect(hovered).not.toBe(before);
    expect(hovered.hoveredEntryId).toBe('e1');

    // Doc change rebuilds too.
    state = state.apply(state.tr.insertText('!', 1, 1));
    expect(plugin.getState(state).decorations).not.toBe(before.decorations);
  });
});
