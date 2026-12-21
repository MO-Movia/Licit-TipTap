/**
 * @license MIT
 * @copyright Copyright 2025 Modus Operandi Inc. All Rights Reserved.
 */

import {
  EditorState,
  NodeSelection,
  TextSelection,
  Transaction,
} from '@tiptap/pm/state';
import { EditorView } from '@tiptap/pm/view';
import { Transform } from '@tiptap/pm/transform';
import { Schema } from '@tiptap/pm/model';
import { schema as baseSchema } from 'prosemirror-test-builder';
import { AddCitationCommand, removeCitation } from './AddCitationCommand';
import { AddCitationCommandOptions, Citation } from './Types';
import { CitationMarkSpec, CitationEntry } from './CitationMarkSpec';
import { CITATION_MARK } from './Constants';
import { findMergeableMarks } from '../overlapping-marks';
import { getRegisteredCitation } from './CitationRegistry';

const citation: Citation = {
  overallDocumentCapco: 'TBD',
  author: 'Jerry Rodgers',
  authorTitle: 'Author',
  referenceId: '8900098',
  publishedDate: '2022-07-22',
  publishedDateTitle: 'Published',
  icod: '2022-07-22',
  documentTitleCapco: 'TBD',
  documentTitle: 'Second document title',
  dateAccessed: '2022-07-21',
  hyperLink: 'www.google.com',
  citationObjectRefId: '',
  description: 'test description',
  descriptionCAPCO: 'N/A',
  extractedInfoCAPCO: 'TBD',
  overallCitationCAPCO: 'TBD',
  pageTitle: '',
  isCitationObject: false,
};

const testSchema = new Schema({
  nodes: baseSchema.spec.nodes,
  marks: baseSchema.spec.marks.addToEnd(CITATION_MARK, CitationMarkSpec),
});

function createDoc(text = 'Hello world') {
  return testSchema.node('doc', null, [
    testSchema.node('paragraph', null, [testSchema.text(text)]),
  ]);
}

function createState(from = 1, to = 6, text = 'Hello world'): EditorState {
  const doc = createDoc(text);
  let state = EditorState.create({ schema: testSchema, doc });
  state = state.apply(
    state.tr.setSelection(TextSelection.create(state.doc, from, to))
  );
  return state;
}

function citationEntries(state: EditorState): CitationEntry[] {
  return findMergeableMarks<CitationEntry>(state.doc, CITATION_MARK).flatMap(
    (m) => m.entries
  );
}

function applyMark(
  cmd: AddCitationCommand,
  state: EditorState,
  cit: Citation
): Transaction {
  return cmd.applyCitationMark(state, state.tr, cit) as unknown as Transaction;
}

function removeCit(state: EditorState, entryId?: string): Transaction {
  return removeCitation(state.tr, state, entryId) as unknown as Transaction;
}

describe('AddCitationCommand', () => {
  const addctcomd = new AddCitationCommand({
    color: 'blue',
  } as AddCitationCommandOptions);

  it('should apply the citation mark to the selected range', () => {
    const state = createState(1, 6);
    const tr = applyMark(addctcomd, state, citation);
    const newState = state.apply(tr);

    const marks = findMergeableMarks<CitationEntry>(
      newState.doc,
      CITATION_MARK
    );
    expect(marks.length).toBe(1);
    // Mergeable marks apply per text node, so the mark covers the whole
    // text node intersecting the selection ("Hello world" spans 1-12).
    expect(marks[0].from).toBe(1);
    expect(marks[0].to).toBe(12);
    expect(marks[0].entries.length).toBe(1);
    expect(marks[0].entries[0].id).toBeTruthy();
    expect(marks[0].entries[0].referenceId).toBe('8900098');
    expect(getRegisteredCitation(marks[0].entries[0].id)).toBe(citation);
    expect(addctcomd.citationText).toBeTruthy();
  });

  it('should not apply the citation mark to an empty selection', () => {
    const state = createState(2, 2);
    const tr = applyMark(addctcomd, state, citation);
    expect(citationEntries(state.apply(tr))).toEqual([]);
  });

  it('should merge a second citation entry over the same range', () => {
    const state = createState(1, 6);
    let tr = applyMark(addctcomd, state, citation);
    const midState = state.apply(tr);
    tr = applyMark(addctcomd, midState, citation);
    const newState = midState.apply(tr);

    const marks = findMergeableMarks<CitationEntry>(
      newState.doc,
      CITATION_MARK
    );
    expect(marks[0].entries.length).toBe(2);
    expect(marks[0].entries[0].id).not.toBe(marks[0].entries[1].id);
  });

  it('should return tr unchanged when schema lacks the citation mark', () => {
    const noMarkSchema = new Schema({
      nodes: baseSchema.spec.nodes,
      marks: baseSchema.spec.marks,
    });
    const doc = noMarkSchema.node('doc', null, [
      noMarkSchema.node('paragraph', null, [noMarkSchema.text('Hello')]),
    ]);
    let state = EditorState.create({ schema: noMarkSchema, doc });
    state = state.apply(
      state.tr.setSelection(TextSelection.create(state.doc, 1, 4))
    );
    const tr = applyMark(addctcomd, state, citation);
    expect(citationEntries(state.apply(tr))).toEqual([]);
  });

  it('should detect an applied citation via hasCitationApplied', () => {
    const state = createState(1, 6);
    const tr = applyMark(addctcomd, state, citation);
    const newState = state.apply(tr);
    const checkTr = newState.tr.setSelection(
      TextSelection.create(newState.doc, 2, 4)
    );
    expect(addctcomd.hasCitationApplied(checkTr)).toBe(true);
  });

  it('should return false from hasCitationApplied when no citation exists', () => {
    const state = createState(1, 6);
    expect(addctcomd.hasCitationApplied(state.tr)).toBe(false);
  });

  it('should handle executeWithUserInput when dispatch undefined', () => {
    expect(
      addctcomd.executeWithUserInput(
        {
          tr: {
            setSelection: () => {
              return {};
            },
          },
          selection: {},
        } as unknown as EditorState,
        undefined as unknown as () => undefined,
        {} as unknown as EditorView,
        citation
      )
    ).toBeFalsy();
  });

  it('should handle executeWithUserInput when citation null', () => {
    expect(
      addctcomd.executeWithUserInput(
        {
          tr: {
            setSelection: () => {
              return {};
            },
          },
          selection: {},
        } as unknown as EditorState,
        () => undefined,
        {
          focus: () => undefined,
        } as unknown as EditorView,
        null
      )
    ).toBeDefined();
  });

  it('should apply the citation mark through executeWithUserInput', () => {
    const state = createState(1, 6);
    let dispatched: Transform | null = null;
    addctcomd.executeWithUserInput(
      state,
      (tr) => {
        dispatched = tr;
      },
      { focus: () => undefined } as unknown as EditorView,
      citation
    );
    expect(dispatched).toBeTruthy();
    const newState = state.apply(dispatched as unknown as Transaction);
    expect(citationEntries(newState).length).toBe(1);
  });

  it('should handle _isEnabled', () => {
    expect(
      addctcomd._isEnabled({
        tr: {
          selection: {
            node: { type: { name: 'image' } },
          } as unknown as NodeSelection,
        },
      } as unknown as EditorState)
    ).toBe(false);
  });

  it('should handle createCitationObject 1 arg', () => {
    expect(addctcomd.createCitationObject(0)).toBeDefined();
  });

  it('should handle createCitationObject 2 arg', () => {
    expect(
      addctcomd.createCitationObject(0, {
        state: { selection: { empty: false } },
      } as unknown as EditorView)
    ).toBeDefined();
  });

  it('should handle createCitationObject with citable material', () => {
    addctcomd.citableMaterial = [
      {
        id: '1',
        title: 'foobar',
      },
    ];
    const result = addctcomd.createCitationObject(0) as unknown as Record<
      string,
      string
    >;
    expect(result.citableMaterial).toEqual(addctcomd.citableMaterial);
  });

  it('should handle waitForUserInput', () => {
    expect(
      addctcomd.waitForUserInput(
        {} as unknown as EditorState,
        () => {
          return {};
        },
        {} as unknown as EditorView
      )
    ).toBeDefined();
    expect(
      addctcomd.waitForUserInput(
        {} as unknown as EditorState,
        () => {
          return {};
        },
        {} as unknown as EditorView
      )
    ).toBeDefined();
  });

  it('should render label', () => {
    expect(addctcomd.renderLabel()).toBeFalsy();
  });
  it('should cancel', () => {
    expect(addctcomd.cancel()).toBeFalsy();
  });
  it('should be active', () => {
    expect(addctcomd.isActive()).toBeFalsy();
  });
  it('should execute Custom', () => {
    const state = {} as unknown as EditorState;
    const tr = {} as unknown as Transform;
    expect(addctcomd.executeCustom(state, tr)).toBe(tr);
  });
  it('should handle showCitations correctly', () => {
    addctcomd.citationBuilder = vi.fn().mockReturnValue('Mock citation text');
    addctcomd.showCitations(citation);

    expect(addctcomd.citationBuilder).toHaveBeenCalledWith(citation);
    expect(addctcomd.citationText).toBe('Mock citation text');
  });

  describe('removeCitation', () => {
    it('should remove a single entry by id from the mark', () => {
      const state = createState(1, 6);
      const tr = applyMark(addctcomd, state, citation);
      let newState = state.apply(tr);
      const entryId = citationEntries(newState)[0].id;

      newState = newState.apply(
        newState.tr.setSelection(TextSelection.create(newState.doc, 1, 6))
      );
      const rmTr = removeCit(newState, entryId);
      const finalState = newState.apply(rmTr);
      expect(findMergeableMarks(finalState.doc, CITATION_MARK)).toEqual([]);
    });

    it('should remove the whole mark when no entry id is given', () => {
      const state = createState(1, 6);
      const tr = applyMark(addctcomd, state, citation);
      let newState = state.apply(tr);
      newState = newState.apply(
        newState.tr.setSelection(TextSelection.create(newState.doc, 1, 6))
      );
      const rmTr = removeCit(newState);
      const finalState = newState.apply(rmTr);
      expect(findMergeableMarks(finalState.doc, CITATION_MARK)).toEqual([]);
    });

    it('should keep other entries when removing one entry by id', () => {
      const state = createState(1, 6);
      let tr = applyMark(addctcomd, state, citation);
      const s1 = state.apply(tr);
      tr = applyMark(addctcomd, s1, citation);
      let newState = s1.apply(tr);
      const entries = citationEntries(newState);
      expect(entries.length).toBe(2);

      newState = newState.apply(
        newState.tr.setSelection(TextSelection.create(newState.doc, 1, 6))
      );
      const rmTr = removeCit(newState, entries[0].id);
      const finalState = newState.apply(rmTr);
      const remaining = citationEntries(finalState);
      expect(remaining.length).toBe(1);
      expect(remaining[0].id).toBe(entries[1].id);
    });

    it('should return tr unchanged when schema lacks the citation mark', () => {
      const noMarkSchema = new Schema({
        nodes: baseSchema.spec.nodes,
        marks: baseSchema.spec.marks,
      });
      const doc = noMarkSchema.node('doc', null, [
        noMarkSchema.node('paragraph', null, [noMarkSchema.text('Hello')]),
      ]);
      let state = EditorState.create({ schema: noMarkSchema, doc });
      state = state.apply(
        state.tr.setSelection(TextSelection.create(state.doc, 1, 4))
      );
      const tr = removeCit(state, 'x');
      expect(tr).toBeDefined();
    });
  });
});
