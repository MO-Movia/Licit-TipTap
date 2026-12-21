/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { resolvePromptAnchor, UICommand } from '../core';
import { applyMark, updateMarksAttrs } from './applyMark';
import { findNodesWithSameMark } from './findNodesWithSameMark';
import { isTextStyleMarkCommandEnabled } from './isTextStyleMarkCommandEnabled';
import { EditorState, TextSelection, Transaction } from '@tiptap/pm/state';
import { EditorView } from '@tiptap/pm/view';
import { MARK_TEXT_COLOR } from './MarkNames';
import { Transform } from '@tiptap/pm/transform';
import { getUiHost } from '../licit/uiHost';

export class TextColorCommand extends UICommand {
  _pending = false;
  _color = '';

  constructor(color?: string) {
    super();
    this._color = color;
  }
  isEnabled = (state: EditorState): boolean => {
    return isTextStyleMarkCommandEnabled(state, MARK_TEXT_COLOR);
  };

  waitForUserInput = (
    state: EditorState,
    _dispatch?: (tr: Transform) => void,
    view?: EditorView,
    event?: Event
  ): Promise<unknown> => {
    if (this._pending) {
      return Promise.resolve(undefined);
    }
    const anchor = resolvePromptAnchor(event);
    if (!anchor) {
      return Promise.resolve(undefined);
    }

    const { doc, selection, schema } = state;
    const markType = schema.marks[MARK_TEXT_COLOR];
    const { from, to } = selection;
    const result = findNodesWithSameMark(doc, from, to, markType);
    const hex = result ? result.mark.attrs.color : null;
    const node = state.tr.doc.nodeAt(from);
    const Textmark = node?.marks.find(mark => mark?.attrs?.color);

    const ui = getUiHost(view?.state ?? state);
    if (!ui?.promptColor) {
      return Promise.resolve(undefined);
    }
    this._pending = true;
    return ui
      .promptColor({
        anchor,
        hex,
        textColor: Textmark?.attrs?.color,
        variant: 'text',
      })
      .finally(() => {
        this._pending = false;
      });
  };

  executeWithUserInput = (
    state: EditorState,
    dispatch?: (tr: Transform) => void,
    _view?: EditorView,
    color?: { color, selectedOption }
  ): boolean => {
    if (dispatch && color?.color !== undefined) {
      const { schema } = state;
      const markType = schema?.marks?.[MARK_TEXT_COLOR];
      const attrs = { color: color.color };
      const tr = applyMark(state.tr, schema, markType, attrs);
      updateMarksAttrs(markType, tr, state, color.color);
      if (tr.docChanged || (tr as Transaction).storedMarksSet) {
        // If selection is empty, the color is added to `storedMarks`, which
        // works like `toggleMark`
        // (see https://prosemirror.net/docs/ref/#commands.toggleMark).
        dispatch(tr);
        return true;
      }
    }
    return false;
  };
  // [FS] IRAD-1087 2020-09-30
  // Method to execute custom styling implementation of Text color
  executeCustom = (
    state: EditorState,
    tr: Transform,
    from: number,
    to: number
  ): Transform => {
    const { schema } = state;
    const markType = schema.marks[MARK_TEXT_COLOR];
    const attrs = { color: this._color };
    const storedmarks = (tr as Transaction).storedMarks;
    // [FS] IRAD-1043 2020-10-27
    // Issue fix on removing the  custom style if user click on the same style menu multiple times
    tr = applyMark(
      (tr as Transaction).setSelection(TextSelection.create(tr.doc, from, to)),
      schema,
      markType,
      attrs,
      true
    );

    (tr as Transaction).storedMarks = storedmarks;
    return tr;
  };

  executeCustomStyleForTable = (
    state: EditorState,
    tr: Transform,
    from: number,
    to: number
  ): Transform => {
    const { schema } = state;
    const markType = schema.marks[MARK_TEXT_COLOR];
    const attrs = { color: this._color };
    const storedmarks = (tr as Transaction).storedMarks;
    // [FS] IRAD-1043 2020-10-27
    // Issue fix on removing the  custom style if user click on the same style menu multiple times
    tr = applyMark(
      (tr as Transaction).setSelection(TextSelection.create(tr.doc, from, to)),
      schema,
      markType,
      attrs,
      true
    );

    (tr as Transaction).storedMarks = storedmarks;
    return tr;
  };

  cancel(): void {
    return null;
  }

  isActive(): boolean {
    return false;
  }

  renderLabel() {
    return null;
  }
}
