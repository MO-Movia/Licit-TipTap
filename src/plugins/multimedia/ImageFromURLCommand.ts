/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import type { EditorView } from '@tiptap/pm/view';

import {ImageSourceCommand} from './ImageSourceCommand';
import { getUiHost } from '../../licit/uiHost';

export class ImageFromURLCommand extends ImageSourceCommand {
  /**
   * Prompts for an image URL through the host UI.
   * @param view - The editor view.
   * @returns The prompt result.
   */
  promptUserInput(view?: EditorView): Promise<unknown> {
    return (
      getUiHost(view?.state)?.promptImageUrl?.({}) ??
      Promise.resolve(undefined)
    );
  }
}

export default ImageFromURLCommand;
