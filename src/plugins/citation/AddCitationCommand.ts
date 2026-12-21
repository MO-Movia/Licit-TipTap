/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { UICommand } from '../../core';
import { EditorState, NodeSelection, Transaction } from '@tiptap/pm/state';
import { Transform } from '@tiptap/pm/transform';
import { EditorView } from '@tiptap/pm/view';
import { uuid } from '../../commands';
import { getUiHost } from '../../licit/uiHost';
import {
  CITATION_MARK,
  MODE,
  CapcoService,
  Marking,
} from './Constants';
import {
  applyMergeableMark,
  findMergeableMarks,
  removeMergeableMarkEntry,
} from '../overlapping-marks';
import { registerCitation } from './CitationRegistry';
import type { CitationEntry } from './CitationMarkSpec';
import { defaultCitationText } from './CitationBuilder';
import {
  citationBuilder,
  AddCitationCommandOptions,
  CitableMaterial,
  Citation,
  CitationProps,
} from './Types';
import { toISOString } from './utils';

export class AddCitationCommand extends UICommand {
  citationPositions: number[] = [];
  citationText = '';
  from = '0';
  _pending = false;
  _color?: string;
  citation: Citation;
  public capcoService: CapcoService<Marking>;
  public citationBuilder: citationBuilder;
  public citableMaterial?: CitableMaterial[];

  constructor(opt?: AddCitationCommandOptions) {
    super();
    this._color = opt?.color;
    this.capcoService = opt?.capcoService;
    this.citationBuilder = opt?.citationBuilder ?? defaultCitationText;
    this.citableMaterial = opt?.citableMaterial;
  }
  isEnabled = (state: EditorState): boolean => {
    return this._isEnabled(state);
  };

  waitForUserInput = (
    state: EditorState,
    _dispatch?: (tr: Transform) => void,
    view?: EditorView,
    _event?: Event
  ): Promise<unknown> => {
    if (this._pending) {
      return Promise.resolve(undefined);
    }
    const ui = getUiHost(view?.state ?? state);
    if (!ui?.promptCitation) {
      return Promise.resolve(undefined);
    }
    this._pending = true;
    return ui
      .promptCitation({
        mode: 'create',
        editorView: view,
        citation: this.createCitationObject(MODE.new, view),
        buildSourceText: this.citationBuilder,
        citableMaterial: this.citableMaterial,
        capcoService: this.capcoService,
      })
      .finally(() => {
        this._pending = false;
      });
  };

  executeWithUserInput = (
    state: EditorState,
    dispatch: ((tr: Transform) => void) | undefined,
    view: EditorView | undefined,
    citation: Citation
  ): boolean => {
    if (dispatch) {
      this.citation = citation; // Store the citation object
      const { selection } = state;
      let { tr } = state;
      tr = tr.setSelection(selection);
      if (citation) {
        this.showAlert(
          'Please Wait!!!',
          'Please wait, updating server...',
          state
        );
        tr = this.applyCitationMark(
          state,
          tr,
          citation
        ) as Transaction;
        dispatch(tr);
      }

      view?.focus();
    }

    return false;
  };

  /**
   * Applies the mergeable `citation` mark to the selected (cited) text
   * range, registering a thin `{id, referenceId}` entry. Full citation
   * metadata is kept in the session registry / provider.
   */
  applyCitationMark(
    state: EditorState,
    tr: Transform,
    citation: Citation
  ): Transform {
    if (state.selection.empty) {
      return tr;
    }
    const markType = state.schema.marks[CITATION_MARK];
    if (!markType) {
      return tr;
    }
    const { from, to } = state.selection;
    const entry: CitationEntry = {
      id: uuid(),
      referenceId: citation.referenceId ?? null,
    };
    tr = applyMergeableMark(
      tr as Transaction,
      from,
      to,
      markType,
      entry
    );
    registerCitation(entry.id, citation);
    this.showCitations(citation);
    return tr;
  }

  /**
   * Returns `true` when the selection range already contains at least one
   * `citation` mark entry.
   */
  hasCitationApplied(tr: Transaction): boolean {
    const { from, to } = tr.selection;
    let applied = false;
    tr.doc.nodesBetween(from, to, (node): boolean => {
      if (applied) {
        return false;
      }
      if (!node.isText) {
        return true;
      }
      if (node.marks.some((m) => m.type.name === CITATION_MARK)) {
        applied = true;
      }
      return false;
    });
    return applied;
  }

  // To show custom alert
  showAlert(title: string, content: string, state?: EditorState): void {
    const ui = getUiHost(state);
    if (!ui?.promptAlert) {
      return;
    }
    void ui.promptAlert({ title, content });
  }

  // [FS] IRAD-1340 2021-05-11
  // FIX: Disable Citation menu for Image
  _isEnabled = (state: EditorState): boolean => {
    const tr = state.tr;
    const { selection } = tr;
    return (selection as NodeSelection)?.node?.type.name !== 'image';
  };

  createCitationObject(mode: number, editorView?: EditorView): CitationProps {
    return {
      overallDocumentCapco: 'TBD',
      author: '',
      authorTitle: 'Author',
      referenceId: 'REF-1001',
      referenceType: '',
      publishedDate: '',
      publishedDateTitle: 'Published',
      icod: '',
      declassifyDateType: '',
      declassifyDate: '',
      declassifyPeriod: '25',
      documentTitleCapco: 'TBD',
      documentTitle: '',
      dateAccessed: toISOString(new Date()),
      hyperLink: '',
      overallCitationCAPCO: 'TBD',
      pageTitle: '',
      extractedInfoCAPCO: 'TBD',
      descriptionCAPCO: 'N/A',
      description: '',
      citableMaterial: this.citableMaterial,
      citationObjectRefId: '',
      pages: '',
      mode,
      editorView,
      isCitationObject: editorView ? editorView.state.selection.empty : 'true', // if text not selected, then citationObject else citationUseObject,
      capcoService: this.capcoService,
    } as CitationProps;
  }

  showCitations(citation: Citation) {
    this.citationText = this.citationBuilder(citation);
    this.from = citation.from;
  }

  renderLabel() {
    return;
  }

  isActive(): boolean {
    return false;
  }

  cancel(): void {
    return;
  }

  executeCustom(_state: EditorState, tr: Transform): Transform {
    return tr;
  }

  executeCustomStyleForTable(_state: EditorState, tr: Transform): Transform {
    return tr;
  }
}

/**
 * Removes citation entries from the `citation` mark at the current
 * selection.
 *
 * When `entryId` is provided, only that entry is stripped from the mark's
 * `entries` array — across every marked text node that carries it (the mark
 * itself disappears when no entries remain). Otherwise all citation entries
 * intersecting the selection are removed.
 */
export function removeCitation(
  tr: Transform,
  state: EditorState,
  entryId?: string
): Transform {
  const markType = state.schema.marks[CITATION_MARK];
  if (!markType) {
    return tr;
  }
  const { from, to } = state.selection;
  const entryIds = new Set<string>();
  const ranges: { from: number; to: number }[] = [];
  for (const markRange of findMergeableMarks<CitationEntry>(
    tr.doc,
    CITATION_MARK
  )) {
    for (const entry of markRange.entries) {
      if (entryId ? entry.id === entryId : markRange.to >= from && markRange.from <= to) {
        entryIds.add(entry.id);
        ranges.push({ from: markRange.from, to: markRange.to });
      }
    }
  }
  for (const range of ranges) {
    for (const id of entryIds) {
      tr = removeMergeableMarkEntry(
        tr as Transaction,
        range.from,
        range.to,
        markType,
        id
      );
    }
  }
  return tr;
}
