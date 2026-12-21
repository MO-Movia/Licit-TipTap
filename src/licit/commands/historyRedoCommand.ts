/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { EditorState } from '@tiptap/pm/state';
import { Transform } from '@tiptap/pm/transform';
import { EditorView } from '@tiptap/pm/view';

import { UICommand } from '../../core';
import { Editor } from '@tiptap/core';

class HistoryRedoCommand extends UICommand {
  getEditor = (): Editor | null => {
    return UICommand.prototype.editor || null;
  };

  isEnabled = (_state): boolean => {
    const history = (_state).history$;
    return history?.undone?.eventCount > 0 || false;
  };

  execute = (
    _state: EditorState,
    _dispatch?: (tr: Transform) => void,
    _view?: EditorView
  ): boolean => {
    const editor = this.getEditor();
    if (!editor) {
      console.error('Editor instance is not available.');
      return false;
    }
    return editor.commands.redo();
  };

  waitForUserInput = (): Promise<null> => Promise.resolve(null);

  executeWithUserInput = (): boolean => false;

  cancel = (): void => {
    console.warn('Cancel called on HistoryRedoCommand.');
  };

  executeCustom = (_state: EditorState, tr: Transform): Transform => tr;

  executeCustomStyleForTable(_state: EditorState, tr: Transform): Transform {
    return tr;
  }
  
  isActive = (_state: EditorState): boolean => {
    return false;
  };
}

export default HistoryRedoCommand;
