/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {EditorState} from '@tiptap/pm/state';
import {EditorView} from '@tiptap/pm/view';

import {VideoSourceCommand} from './VideoSourceCommand';
import type {EditorVideoRuntime} from './Types';
import {Transform} from '@tiptap/pm/transform';
import {getEditorRuntime} from '../../commands/runtimePlugin';
import { getUiHost } from '../../licit/uiHost';

export class VideoUploadCommand extends VideoSourceCommand {
  runtime: EditorVideoRuntime;
  isEnabled = (state: EditorState, view?: EditorView): boolean => {
    if (!view) {
      return false;
    }

    this.runtime = getEditorRuntime(view.state) as EditorVideoRuntime | undefined;
    if (!this.runtime) {
      return false;
    }

    const {canUploadVideo, uploadVideo} = this.runtime;
    if (!canUploadVideo || !uploadVideo) {
      return false;
    }
    if (!canUploadVideo()) {
      return false;
    }

    return this.__isEnabled(state, view);
  };

  /**
   * Prompts for a video upload through the host UI.
   * @param view - The editor view.
   * @returns The prompt result.
   */
  promptUserInput(view?: EditorView): Promise<unknown> {
    return (
      getUiHost(view?.state)?.promptVideoUpload?.({}) ??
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
