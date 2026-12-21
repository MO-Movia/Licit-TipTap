/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {Schema} from '@tiptap/pm/model';
import {EditorState} from '@tiptap/pm/state';
import {Transform} from '@tiptap/pm/transform';
import {EditorView} from '@tiptap/pm/view';

import { SetDocAttrStep, UICommand } from '../../core';
import { getUiHost } from '../uiHost';

import {Editor} from '@tiptap/core';

export interface DocLayoutEditorValue {
  width?: number;
  height?: number;
  layout?: string;
}

function setDocLayout(
  tr: Transform,
  _schema: Schema,
  width?: number,
  layout?: string
): Transform {
  const {doc} = tr;
  if (!doc) {
    return tr;
  }

  tr = tr.step(new SetDocAttrStep('width', width || null));
  tr = tr.step(new SetDocAttrStep('layout', layout || null));
  return tr;
}

class DocLayoutCommand extends UICommand {
  _pending = false;

  getEditor = (): Editor => {
    return UICommand.prototype.editor;
  };

  isEnabled = (_state: EditorState): boolean => {
    return true;
  };

  isActive = (_state: EditorState): boolean => {
    return this._pending;
  };

  waitForUserInput = (
    state: EditorState,
    _dispatch?: (tr: Transform) => void,
    view?: EditorView,
    _event?: Event
  ): Promise<DocLayoutEditorValue | undefined> => {
    if (this._pending) {
      return Promise.resolve(undefined);
    }

    const ui = getUiHost(view?.state ?? state);
    if (!ui?.promptDocLayout) {
      return Promise.resolve(undefined);
    }
    this._pending = true;
    return ui
      .promptDocLayout({initialValue: state.doc.attrs})
      .finally(() => {
        this._pending = false;
      });
  };

  executeWithUserInput = (
    state: EditorState,
    dispatch?: (tr: Transform) => void,
    view?: EditorView,
    inputs?: DocLayoutEditorValue
  ): boolean => {
    if (dispatch) {
      const {selection, schema} = state;
      let {tr} = state;
      tr = tr.setSelection(selection);

      if (inputs) {
        const {width, layout} = inputs;
        (tr as Transform) = setDocLayout(tr, schema, width, layout);
      }
      this.getEditor().view.dispatch(tr);
      if (view) view.focus();
    }

    return false;
  };

  cancel(): void {
    return null;
  }
  executeCustom(
    _state: EditorState,
    tr: Transform,
    _from: number,
    _to: number
  ): Transform {
    return tr;
  }
  executeCustomStyleForTable(_state: EditorState, tr: Transform): Transform {
    return tr;
  }
}

export default DocLayoutCommand;
