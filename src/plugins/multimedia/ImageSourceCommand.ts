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
import { UICommand } from '../../core';
import { getUiHost } from '../../licit/uiHost';

import type {ImageLike} from './Types';

interface ImageAttrs {
  src: string;
  alt: string;
  title?: string;
  width?: number;
  height?: number;
}

export function insertImage(
  tr: Transform,
  schema: Schema,
  src: string,
  width?: number,
  height?: number
): Transform {
  const {selection} = tr as Transaction;
  if (!selection) return tr;
  const {from, to} = selection;
  if (from !== to) return tr;

  const image = schema.nodes['image'];
  if (!image) return tr;

  const attrs: ImageAttrs = {
    src: src || '',
    alt: '',
    title: '',
  };

  if (width && height) {
    attrs.width = width;
    attrs.height = height;
  }

  const node = image.create(attrs, null);
  const frag = Fragment.from(node);
  return tr.insert(from, frag);
}

export function getImageSize(
  src: string
): Promise<{width: number; height: number}> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      resolve({width: img.width, height: img.height});
    };
    img.onerror = reject;
    img.src = src;
  });
}

export class ImageSourceCommand extends UICommand {
  _pending = false;

  /**
   * Runs the host prompt that collects the image input. Subclasses provide
   * the concrete host method (URL entry, upload, ...).
   * @param _view - The editor view, when available.
   * @returns The prompt result, or `undefined` on cancel.
   */
  promptUserInput(_view?: EditorView): Promise<unknown> {
    throw new Error('Not implemented');
  }

  isEnabled = (state: EditorState): boolean => {
    return this.__isEnabled(state);
  };

  waitForUserInput = (
    state: EditorState,
    dispatch: (tr: Transform) => void,
    view: EditorView,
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
    dispatch: (tr: Transform) => void,
    view: EditorView,
    inputs: ImageLike
  ): boolean => {
    if (dispatch && inputs?.src) {
      getImageSize(inputs.src)
        .then(({width, height}) => {
          const {selection, schema} = state;
          let {tr} = state;
          tr = view ? (hideCursorPlaceholder(view.state) as Transaction) : tr;
          tr = tr.setSelection(selection);

          tr = insertImage(tr, schema, inputs.src, width, height) as Transaction;

          dispatch(tr);
          view?.focus();
        })
        .catch(console.warn);
    }
    return false;
  };

  __isEnabled = (state: EditorState): boolean => {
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
