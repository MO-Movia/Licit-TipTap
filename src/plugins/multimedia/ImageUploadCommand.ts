/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {EditorState} from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';

import {ImageSourceCommand} from './ImageSourceCommand';
import { getUiHost } from '../../licit/uiHost';
import {Transform} from '@tiptap/pm/transform';

export class ImageUploadCommand extends ImageSourceCommand {
  isEnabled = (state: EditorState): boolean => {
       return this.__isEnabled(state);
  };

  isActive = (): boolean => {
    return false;
  };

  /**
   * Prompts for an image upload through the host UI.
   * @param view - The editor view.
   * @returns The prompt result.
   */
  promptUserInput(view?: EditorView): Promise<unknown> {
    return (
      getUiHost(view?.state)?.promptImageUpload?.({}) ??
      Promise.resolve(undefined)
    );
  }

  executeCustomStyleForTable(
    _state: EditorState,
    tr: Transform,
  ): Transform {
    return tr;
  }
}
