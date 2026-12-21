/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {EditorState} from '@tiptap/pm/state';
import {EditorView} from '@tiptap/pm/view';

import {ImageSourceCommand} from './ImageSourceCommand';
import { getUiHost } from '../../licit/uiHost';

export class ImageUploadCommand extends ImageSourceCommand {
  isEnabled = (state: EditorState, view: EditorView | null): boolean => {
    return this.__isEnabled(state, view);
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
}
