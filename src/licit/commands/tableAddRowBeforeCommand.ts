/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {EditorState} from '@tiptap/pm/state';
import {Transform} from '@tiptap/pm/transform';
import {EditorView} from '@tiptap/pm/view';

import { UICommand } from '../../core';
import {Editor} from '@tiptap/core';

class TableAddRowBeforeCommand extends UICommand {
  waitForUserInput(
    _state: EditorState,
    _dispatch?: (tr: Transform) => void,
    _view?: EditorView,
    _event?: Event
  ): Promise<PromiseConstructor> {
    return Promise.resolve(null);
  }
  executeWithUserInput(
    _state: EditorState,
    _dispatch?: (tr: Transform) => void,
    _view?: EditorView,
    _inputs?: string
  ): boolean {
    return false;
  }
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
  getEditor = (): Editor => {
    return UICommand.prototype?.editor;
  };

  isEnabled = (state: EditorState): boolean => {
    const {$from} = state.selection;

    for (let depth = $from.depth; depth > 0; depth--) {
      if ($from.node(depth).type.name === 'table') {
        return true;
      }
    }

    return false;
  };

  isActive = (_state: EditorState): boolean => {
    return false;
  };

  execute = (
    _state: EditorState,
    _dispatch?: (tr: Transform) => void,
    _view?: EditorView
  ): boolean => {
    return this.getEditor().commands.addRowBefore();
  };
}

export default TableAddRowBeforeCommand;
