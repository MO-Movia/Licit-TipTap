/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {Plugin, PluginKey, type EditorState} from '@tiptap/pm/state';
import type {EditorRuntime} from '../licit/types';

/**
 * Plugin key for the {@link RuntimePlugin}. Stores the per-editor
 * {@link EditorRuntime} instance in ProseMirror plugin state so that commands
 * and plugins can read it from `editorState` via {@link getEditorRuntime}
 * instead of relying on a global singleton or a mutated `EditorView`.
 */
export const RUNTIME_PLUGIN_KEY = new PluginKey<EditorRuntime | undefined>(
  'RuntimePlugin'
);

/**
 * Create a ProseMirror plugin that carries the shared {@link EditorRuntime}
 * in plugin state. The runtime is captured once at plugin construction and
 * preserved across transactions (it is not transaction-derived state).
 *
 * @param runtime The editor runtime to store, or `undefined` when none is
 *   configured.
 * @returns A ProseMirror plugin whose state holds the runtime.
 */
export function createRuntimePlugin(
  runtime: EditorRuntime | undefined
): Plugin<EditorRuntime | undefined> {
  return new Plugin<EditorRuntime | undefined>({
    key: RUNTIME_PLUGIN_KEY,
    state: {
      init() {
        return runtime;
      },
      apply(_tr, prev) {
        return prev;
      },
    },
  });
}

/**
 * Read the shared {@link EditorRuntime} from editor state.
 *
 * @param state The current editor state.
 * @returns The runtime configured on the editor, or `undefined` when no
 *   runtime plugin is present.
 */
export function getEditorRuntime(
  state: EditorState | undefined
): EditorRuntime | undefined {
  return state ? RUNTIME_PLUGIN_KEY.getState(state) : undefined;
}

/**
 * Editor-level flags that consumers (nodeViews, plugins, commands) need
 * before the `EditorView` instance properties are assigned — the view's
 * `runtime`/`readOnly`/`disabled` fields are only set after construction,
 * which is too late for nodeViews that mount during it.
 */
export type EditorFlags = {
  readOnly: boolean;
  disabled: boolean;
};

/**
 * Plugin key for the {@link EditorFlags} carrier plugin. Like
 * {@link RUNTIME_PLUGIN_KEY}, the flags live in plugin state so they can
 * be read from `editorState` at any point — including while nodeViews
 * mount during `EditorView` construction.
 */
export const EDITOR_FLAGS_PLUGIN_KEY = new PluginKey<EditorFlags | undefined>(
  'EditorFlagsPlugin'
);

/**
 * Create a ProseMirror plugin that carries the editor-level
 * {@link EditorFlags} in plugin state. The flags are captured once at
 * plugin construction and preserved across transactions.
 *
 * @param flags The editor flags to store.
 * @returns A ProseMirror plugin whose state holds the flags.
 */
export function createEditorFlagsPlugin(
  flags: EditorFlags
): Plugin<EditorFlags | undefined> {
  return new Plugin<EditorFlags | undefined>({
    key: EDITOR_FLAGS_PLUGIN_KEY,
    state: {
      init() {
        return flags;
      },
      apply(_tr, prev) {
        return prev;
      },
    },
  });
}

/**
 * Read the {@link EditorFlags} from editor state.
 *
 * @param state The current editor state.
 * @returns The configured flags, or `undefined` when no flags plugin is
 *   present.
 */
export function getEditorFlags(
  state: EditorState | undefined
): EditorFlags | undefined {
  return state ? EDITOR_FLAGS_PLUGIN_KEY.getState(state) : undefined;
}
