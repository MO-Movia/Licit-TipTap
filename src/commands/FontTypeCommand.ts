/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import type { Schema } from '@tiptap/pm/model';
import { TextSelection, EditorState, Transaction } from '@tiptap/pm/state';

import type { Transform } from '@tiptap/pm/transform';
import type { EditorView } from '@tiptap/pm/view';

import { MARK_FONT_TYPE } from './MarkNames';
import { applyMark, updateMarksAttrs } from './applyMark';
import { UICommand } from '../core';
import findActiveFontType from './findActiveFontType';

function setFontType(
  tr: Transform,
  state: EditorState,
  schema: Schema,
  name: string,
  isCustomStyleApplied?: boolean
): Transform {
  const markType = schema.marks[MARK_FONT_TYPE];
  if (!markType) {
    return tr;
  }

  const attrs = name ? { name: name } : null;
  tr = applyMark(tr, schema, markType, attrs, isCustomStyleApplied);
  if (undefined === isCustomStyleApplied) {
    updateMarksAttrs(markType, tr, state, name);
  }
  return tr;
}

export class FontTypeCommand extends UICommand {
  _label: HTMLElement | null = null;
  _name = '';
  _popUp = null;

  constructor(name: string) {
    super();
    this._name = name;
    if (name) {
      const label = document.createElement('span');
      label.style.fontFamily = name;
      label.textContent = name;
      this._label = label;
    } else {
      this._label = null;
    }
  }

  // Word-style live label: the toolbar button shows the font family at
  // the cursor's current location (stored marks, selection and table
  // cells are all resolved by findActiveFontType; falls back to the
  // default font name).
  renderLabel = (state?: EditorState): string | null => {
    if (!state) {
      return null;
    }
    return findActiveFontType(state);
  };

  isEnabled = (state: EditorState): boolean => {
    const { schema, selection, tr } = state;

    const markType = schema.marks[MARK_FONT_TYPE];
    if (!markType) {
      return false;
    }

    const { from, to } = selection;
    if (to === from + 1) {
      const node = tr.doc.nodeAt(from);
      if (node.isAtom && !node.isText && node.isLeaf) {
        // An atomic node (e.g. Image) is selected.
        return false;
      }
    }

    return true;
  };

  execute = (
    state: EditorState,
    dispatch?: (tr: Transform) => void,
    _view?: EditorView
  ): boolean => {
    const { schema } = state;
    // commnted selection because selection removes the storedMarks;
    // {selection}

    const tr = setFontType(state.tr, state, schema, this._name);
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
  // Method to execute custom styling implementation of font type
  executeCustom = (
    state: EditorState,
    tr: Transform,
    from: number,
    to: number
  ): Transform => {
    const { schema } = state;
    tr = setFontType(
      (tr as Transaction).setSelection(TextSelection.create(tr.doc, from, to)),
      state,
      schema,
      this._name,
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
    tr = setFontType(
      (tr as Transaction).setSelection(TextSelection.create(tr.doc, from, to)),
      state,
      schema,
      this._name,
      true
    );
    return tr;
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

  isActive(state?: EditorState): boolean {
    if (!state || !this._name) return false;
    const activeFontType = findActiveFontType(state);
    return this._name === activeFontType;
  }
}
