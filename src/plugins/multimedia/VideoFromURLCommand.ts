/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import type { EditorView } from '@tiptap/pm/view';

import {VideoSourceCommand} from './VideoSourceCommand';
import { getUiHost } from '../../licit/uiHost';
import {EditorState} from '@tiptap/pm/state';
import {Transform} from '@tiptap/pm/transform';

export class VideoFromURLCommand extends VideoSourceCommand {
  renderLabel() {
    return null;
  }

  isActive(): boolean {
    return true;
  }

  executeCustom(_state: EditorState, tr: Transform): Transform {
    return tr;
  }

  /**
   * Prompts for a video id/src through the host UI.
   * @param view - The editor view.
   * @returns The prompt result.
   */
  promptUserInput(view?: EditorView): Promise<unknown> {
    return (
      getUiHost(view?.state)?.promptVideo?.({}) ??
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
