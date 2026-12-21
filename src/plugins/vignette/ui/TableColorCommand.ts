/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { EditorState } from '@tiptap/pm/state';
import { setCellAttr } from '@tiptap/pm/tables';
import { Transform } from '@tiptap/pm/transform';
import { EditorView } from '@tiptap/pm/view';

import {
  findNodesWithSameMark,
  MARK_TEXT_COLOR,
} from '../../../commands';
import { getUiHost } from '../../../licit/uiHost';
import { resolvePromptAnchor, UICommand } from '../../../core';

export class TableColorCommand extends UICommand {
  executeCustomStyleForTable(
    _state: EditorState,
    tr: Transform,
    _from: number,
    _to: number
  ): Transform {
    return tr;
  }
  _pending = false;

  getAttrName = (): string => {
    return '';
  };

  isEnabled = (_state: EditorState): boolean => {
    return true;
  };

  shouldRespondToUIEvent = (e: Event): boolean => {
    return e.type === UICommand.EventType.MOUSEENTER;
  };

  waitForUserInput = (
    _state: EditorState,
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
    const { doc, selection, schema } = _state;
    const { from, to } = selection;
    const markType = schema.marks[MARK_TEXT_COLOR];
    const result = findNodesWithSameMark(doc, from, to, markType);
    const hex = result?.mark.attrs.color ?? null;

    const node = _state.tr.doc.nodeAt(from);
    const Textmark = node?.marks.find((mark) => mark?.attrs?.color);
    const Textcolor = Textmark?.attrs?.color;
    const ui = getUiHost(view?.state ?? _state);
    if (!ui?.promptColor) {
      return Promise.resolve(undefined);
    }
    // [FS] KNITE-1489 2024-12-25
    // Fix:VIgnette Color and Border Palette GUIs should match GUIs of Font and Background tools in Doc Edit View
    this._pending = true;
    return ui
      .promptColor({
        anchor,
        hex,
        textColor: Textcolor,
        variant: 'table',
      })
      .finally(() => {
        this._pending = false;
      });
  };

  executeWithUserInput = (
    state: EditorState,
    dispatch?: (tr: Transform) => void,
    view?: EditorView,
    color?: { color; selectedOption }
  ): boolean => {
    if (dispatch && color?.color !== undefined) {
      const cmd = setCellAttr(this.getAttrName(), color.color);
      cmd(state, dispatch, view);
      return true;
    }
    return false;
  };

  cancel(): void {
    this._pending = false;
  }

  renderLabel() {
    return null;
  }
  isActive(): boolean {
    return true;
  }
  executeCustom(_state: EditorState, tr: Transform): Transform {
    return tr;
  }
}
