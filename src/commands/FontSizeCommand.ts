/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { UICommand } from '../core';
import { applyMark, updateMarksAttrs } from './applyMark';
import { isTextStyleMarkCommandEnabled } from './isTextStyleMarkCommandEnabled';
import { Transaction, EditorState, TextSelection } from '@tiptap/pm/state';
import { MARK_FONT_SIZE } from './MarkNames';
import { Schema } from '@tiptap/pm/model';
import { Transform } from '@tiptap/pm/transform';
import { EditorView } from '@tiptap/pm/view';
import findActiveFontSize from './findActiveFontSize';

function setFontSize(tr: Transform, state: EditorState, schema: Schema, pt: number, isCustomStyleApplied?: boolean): Transform {
  const markType = schema.marks[MARK_FONT_SIZE];
  if (!markType) {
    return tr;
  }

  const attrs = pt ? { pt: pt } : null;

  tr = applyMark(tr, schema, markType, attrs, isCustomStyleApplied);
  if (undefined === isCustomStyleApplied) {
    updateMarksAttrs(markType, tr, state, pt);
  }
  return tr;
}

export class FontSizeCommand extends UICommand {
  _popUp = null;
  _pt = 0;

  constructor(pt: number) {
    super();
    this._pt = pt;
  }

  isEnabled = (state: EditorState): boolean => {
    return isTextStyleMarkCommandEnabled(state, MARK_FONT_SIZE);
  };

  waitForUserInput = (
    _state: EditorState,
    _dispatch?: (tr: Transform) => void,
    _view?: EditorView,
    _event?: Event
  ): Promise<undefined> => {
    return Promise.resolve(undefined);
  };

  executeWithUserInput = (
    _state: EditorState,
    _dispatch?: (tr: Transform) => void,
    _view?: EditorView,
    _inputs?: string
  ): boolean => {
    return false;
  };

  cancel(): void {
    return null;
  }

  execute = (
    state: EditorState,
    dispatch?: (tr: Transform) => void
    // view?: EditorView
  ): boolean => {
    const { schema } = state;
    // commnted selection because selection removes the storedMarks;
    // {selection}
    // const tr = setFontSize(state.tr.setSelection(selection) as Transform, schema, this._pt);
    const tr = setFontSize(state.tr, state, schema, this._pt);
    if (tr.docChanged || (tr as Transaction).storedMarksSet) {
      // If selection is empty, the color is added to `storedMarks`, which
      // works like `toggleMark`
      // (see https://prosemirror.net/docs/ref/#commands.toggleMark).
      dispatch?.(tr);
      return true;
    }
    return false;
  };
  // [FS] IRAD-1087 2020-10-01
  // Method to execute custom styling implementation of font size
  executeCustom = (
    state: EditorState,
    tr: Transform,
    from: number,
    to: number
  ): Transform => {
    const { schema } = state;
    tr = setFontSize(
      (tr as Transaction).setSelection(TextSelection.create(tr.doc, from, to)),
      state,
      schema,
      this._pt,
      true
    );
    return tr;
  };

  executeCustomStyleForTable = (
    state: EditorState,
    tr: Transform,
    from: number,
    to: number
  ): Transform => {
    const { schema } = state;
    tr = setFontSize(
      (tr as Transaction).setSelection(TextSelection.create(tr.doc, from, to)),
      state,
      schema,
      this._pt,
      true
    );
    return tr;
  };

  isActive(state?: EditorState): boolean {
    if (!state || this._pt === 0) return false;
    const activeSize = findActiveFontSize(state);
    return String(this._pt) === activeSize;
  }

  // Word-style live label: the toolbar button shows the font size at the
  // cursor's current location (stored marks, selection, table cells and
  // headings are all resolved by findActiveFontSize). 'Mixed' renders no
  // label — matching Word's blank size box for mixed selections.
  renderLabel = (state?: EditorState): string | null => {
    if (!state) {
      return null;
    }
    const size = findActiveFontSize(state);
    return size === 'Mixed' ? null : size;
  };
}
