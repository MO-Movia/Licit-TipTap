/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { EditorState, TextSelection } from '@tiptap/pm/state';
import { Transform } from '@tiptap/pm/transform';
import { EditorView } from '@tiptap/pm/view';
import { getUiHost } from '../uiHost';
import { resolvePromptAnchor, UICommand } from '../../core';
import { canNodeTypeReplaceBlockAt } from '../../utils/utils/canNodeTypeReplaceBlock';
import { Editor } from '@tiptap/core';

export interface TableGridSizeEditorState {
  rows: number;
  cols: number;
}

class TableInsertCommand extends UICommand {
  cancel(): void {
    return null;
  }
  executeCustom(_state: EditorState, tr: Transform, _from: number, _to: number): Transform {
    return tr;
  }
  executeCustomStyleForTable(_state: EditorState, tr: Transform): Transform {
    return tr;
  }
  _pending = false;

  shouldRespondToUIEvent = (e: Event | MouseEvent): boolean => {
    return e.type === UICommand.EventType.MOUSEENTER;
  };

  isEnabled = (state: EditorState): boolean => {
    const tr = state;
    let bOK = false;
    const { selection } = tr;
    if (selection instanceof TextSelection) {
      bOK = selection.from === selection.to;
      // [FS] IRAD-1065 2020-09-18
      // Disable create table menu if the selection is inside a table.
      if (bOK) {
        const $head = selection.$head;
        for (let d = $head.depth; d > 0; d--) {
          if ($head.node(d).type.spec.tableRole == 'row') {
            return false;
          }
        }
        // Disable when the block containing the selection lives in a
        // parent that cannot hold a table (e.g. enhanced_table_figure_notes).
        const table = state.schema.nodes.table;
        if (
          table &&
          !canNodeTypeReplaceBlockAt(state.doc, selection.from, table)
        ) {
          return false;
        }
      }
      return bOK;
    }
    return bOK;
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
    const ui = getUiHost(view?.state ?? state);
    if (!ui?.promptTableGrid) {
      return Promise.resolve(undefined);
    }
    this._pending = true;
    return ui.promptTableGrid({ anchor }).finally(() => {
      this._pending = false;
    });
  };

  getEditor = (): Editor => {
    return UICommand.prototype.editor;
  };

  isActive = (_state: EditorState): boolean => {
    return false;
  };

  executeWithUserInput = (
    _state: EditorState,
    _dispatch?: (tr: Transform) => void,
    _view?: EditorView,
    inputs?: TableGridSizeEditorState
  ): boolean => {
    if (inputs) {
      const { rows, cols } = inputs;
      return this.getEditor().commands.insertTable({ rows, cols });
    }
    return false;
  };
}
export default TableInsertCommand;
