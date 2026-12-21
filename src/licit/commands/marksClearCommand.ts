/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { EditorState, AllSelection, TextSelection } from '@tiptap/pm/state';
import { Transform } from '@tiptap/pm/transform';
import { EditorView } from '@tiptap/pm/view';

import { clearMarks, clearHeading } from '../../commands';
import { UICommand } from '../../core';

class MarksClearCommand extends UICommand {

  isActive = (_state: EditorState): boolean => {
    return false;
  };

  isEnabled = (state: EditorState): boolean => {
    const { selection } = state;
    return (
      !selection.empty &&
      (selection instanceof TextSelection || selection instanceof AllSelection)
    );
  };

  execute = (
    state: EditorState,
    dispatch?: (tr: Transform) => void,
    _view?: EditorView
  ): boolean => {
    let tr = clearMarks(state.tr.setSelection(state.selection), state.schema);
    // [FS] IRAD-948 2021-02-22

    // Clear Header formatting
    tr = clearHeading(tr, state.schema);

    if (dispatch && tr.docChanged) {
      dispatch(tr);
      return true;
    }
    return false;
  };

  waitForUserInput(_state: EditorState, _dispatch?: (tr: Transform) => void, _view?: EditorView, _event?: Event): Promise<PromiseConstructor> {
    return Promise.resolve(null);
  }
  executeWithUserInput(_state: EditorState, _dispatch?: (tr: Transform) => void, _view?: EditorView, _inputs?: string): boolean {
    return false;
  }
  cancel(): void {
    return null;
  }
  executeCustom(_state: EditorState, tr: Transform, _from: number, _to: number): Transform {
    return tr;
  }

  executeCustomStyleForTable(_state: EditorState, tr: Transform): Transform {
    return tr;
  }

}

export default MarksClearCommand;
