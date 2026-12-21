/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {Fragment, Schema} from '@tiptap/pm/model';
import {EditorState, Transaction, TextSelection} from '@tiptap/pm/state';
import {Transform} from '@tiptap/pm/transform';
import {EditorView} from '@tiptap/pm/view';
import {
  hideCursorPlaceholder,
  showCursorPlaceholder,
} from './CursorPlaceholderPlugin';
import {VIDEO} from './Constants';
import { UICommand } from '../../core';
import { getUiHost } from '../../licit/uiHost';
import type {VideoEditorState} from './Types';

export function insertIFrame(
  tr: Transform,
  schema: Schema,
  config?: VideoEditorState
): Transform {
  const {selection} = tr as Transaction;
  if (!selection) {
    return tr;
  }
  const {from, to} = selection;
  if (from !== to) {
    return tr;
  }

  const video = schema.nodes[VIDEO];
  if (!video) {
    return tr;
  }

  const attrs = {
    id: config.id || '',
    src: config.src || '',
    alt: '',
    title: '',
    width: config.width,
    height: config.height,
    frameBorder: 0,
  };

  const node = video.create(attrs, null, null);
  const frag = Fragment.from(node);
  tr = tr.insert(from, frag);
  return tr;
}

export class VideoSourceCommand extends UICommand {
  _pending = false;

  /**
   * Runs the host prompt that collects the video input. Subclasses provide
   * the concrete host method (URL entry, upload, ...).
   * @param _view - The editor view, when available.
   * @returns The prompt result, or `undefined` on cancel.
   */
  promptUserInput(_view?: EditorView): Promise<unknown> {
    throw new Error('Not implemented');
  }

  isEnabled = (state: EditorState, view?: EditorView): boolean => {
    return this.__isEnabled(state, view);
  };

  waitForUserInput = (
    state: EditorState,
    dispatch?: (tr: Transform) => void,
    view?: EditorView,
    _event?: Event
  ): Promise<unknown> => {
    if (this._pending) {
      return Promise.resolve(undefined);
    }

    if (!getUiHost(view?.state ?? state)) {
      return Promise.resolve(undefined);
    }

    if (dispatch) {
      dispatch(showCursorPlaceholder(state));
    }

    this._pending = true;
    return this.promptUserInput(view).finally(() => {
      this._pending = false;
    });
  };

  executeWithUserInput = (
    state: EditorState,
    dispatch?: (tr: Transform) => void,
    view?: EditorView,
    config?: VideoEditorState
  ): boolean => {
    if (dispatch) {
      const {selection, schema} = state;
      let {tr} = state;
      tr = (view ? hideCursorPlaceholder(view.state) : tr) as Transaction;
      tr = tr.setSelection(selection);
      if (config) {
        tr = insertIFrame(tr, schema, config) as Transaction;
      }
      dispatch(tr);
      view?.focus();
    }

    return false;
  };

  __isEnabled = (state: EditorState, _view?: EditorView): boolean => {
    const tr = state;
    const {selection} = tr;
    if (selection instanceof TextSelection) {
      return selection.from === selection.to;
    }
    return true;
  };

  cancel(): void {
    return null;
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

  executeCustomStyleForTable(_state: EditorState, tr: Transform): Transform {
    return tr;
  }
}
