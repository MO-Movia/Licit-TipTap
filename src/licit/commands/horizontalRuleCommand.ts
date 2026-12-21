/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { EditorState } from '@tiptap/pm/state';
import { Transform } from '@tiptap/pm/transform';
import { EditorView } from '@tiptap/pm/view';

import { UICommand } from '../../core';
import { Editor } from '@tiptap/core';
import { canNodeTypeReplaceBlockAt } from '../../utils/utils/canNodeTypeReplaceBlock';

class HorizontalRuleCommand extends UICommand {

  getEditor = (): Editor => {
    return UICommand.prototype.editor;
  };

  isEnabled = (state: EditorState): boolean => {
    // The schema may expose the node under the TipTap ('horizontalRule')
    // or legacy ('horizontal_rule') name.
    const nodeType =
      state.schema.nodes['horizontalRule'] ||
      state.schema.nodes['horizontal_rule'];
    if (!nodeType) {
      return false;
    }
    // Disable when the block containing the selection lives in a parent
    // that cannot hold a horizontal rule (e.g. enhanced_table_figure_notes),
    // so insertion cannot escape that boundary via replacement fitting.
    return canNodeTypeReplaceBlockAt(
      state.doc,
      state.selection.from,
      nodeType
    );
  };

  execute = (
    state: EditorState,
    _dispatch?: (tr: Transform) => void,
    _view?: EditorView
  ): boolean => {
    if (!this.isEnabled(state)) {
      return false;
    }
    return this.getEditor().commands.setHorizontalRule();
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
  isActive = (_state: EditorState): boolean => {
    return false;
  };
}

export default HorizontalRuleCommand;
