/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import type { EditorState, Transaction } from '@tiptap/pm/state';
import type { Transform } from '@tiptap/pm/transform';
import type { EditorView } from '@tiptap/pm/view';
import { UICommand } from '../../core';
import {
  CUSTOMSTYLE_PLUGIN_KEY,
  normalizeCustomStyles,
} from './customStyle';
import type { Style } from './StyleRuntime';

/** Transaction action consumed by {@link CustomstylePlugin}. */
export const SET_CUSTOM_STYLES_ACTION = 'set-custom-styles';

/** Plugin transaction metadata carrying a replacement style list. */
export type SetCustomStylesMeta = {
  type: typeof SET_CUSTOM_STYLES_ACTION;
  styles: Style[];
};

/**
 * Build the transaction that replaces the custom-style list in plugin state.
 * The transaction intentionally carries metadata only: style definitions are
 * editor configuration, not document content.
 *
 * @param state The current editor state.
 * @param styles The complete replacement style list.
 * @returns A transaction tagged for the custom-styles plugin.
 */
export function createSetCustomStylesTransaction(
  state: EditorState,
  styles: readonly Style[]
): Transaction {
  const meta: SetCustomStylesMeta = {
    type: SET_CUSTOM_STYLES_ACTION,
    styles: normalizeCustomStyles(styles),
  };
  return state.tr.setMeta(CUSTOMSTYLE_PLUGIN_KEY, meta);
}

/**
 * Command that replaces the editor's custom-style list. This is the only
 * supported mutation path after the initial synchronous list is supplied in
 * the plugin configuration; the plugin no longer fetches or persists styles
 * through a runtime.
 */
export class SetCustomStylesCommand extends UICommand {
  private readonly styles: readonly Style[];

  constructor(styles: readonly Style[]) {
    super();
    this.styles = styles;
  }

  execute = (
    state: EditorState,
    dispatch?: (tr: Transform) => void,
    _view?: EditorView
  ): boolean => {
    if (dispatch) {
      dispatch(createSetCustomStylesTransaction(state, this.styles));
    }
    return true;
  };

  waitForUserInput(): Promise<undefined> {
    return Promise.resolve(undefined);
  }

  executeWithUserInput(): boolean {
    return false;
  }

  cancel(): void {
    // This command has no cancellable asynchronous input flow.
  }

  executeCustom(_state: EditorState, tr: Transform): Transform {
    return tr;
  }

  executeCustomStyleForTable(_state: EditorState, tr: Transform): Transform {
    return tr;
  }
}
