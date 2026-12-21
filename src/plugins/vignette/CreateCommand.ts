/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {EditorState, Transaction} from '@tiptap/pm/state';
import {Transform} from '@tiptap/pm/transform';
import {EditorView} from '@tiptap/pm/view';
import { UICommand } from '../../core';

type ExecuteCall = (
  state: EditorState,
  dispatch?: (tr: Transform) => void,
  view?: EditorView
) => boolean;

export function createCommand(execute: ExecuteCall): UICommand {
  class CustomCommand extends UICommand {
    isEnabled = (state: EditorState): boolean => {
      return this.execute(state);
    };

    execute = (
      state: EditorState,
      dispatch?: (tr: Transform) => void,
      view?: EditorView
    ): boolean => {
      const tr = state.tr;
      let endTr = tr;
      execute(
        state,
        (nextTr) => {
          endTr = nextTr as Transaction;
          dispatch?.(endTr);
        },
        view
      );
      return endTr.docChanged || tr !== endTr;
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

    executeCustomStyleForTable(
      _state: EditorState,
      tr: Transform,
      _from: number,
      _to: number
    ): Transform {
      return tr;
    }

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
  }
  return new CustomCommand();
}
