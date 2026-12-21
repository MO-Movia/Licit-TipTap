/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {
  AnyExtension,
  Extension,
  Mark,
  Node as TiptapNode,
} from '@tiptap/core';
import { Plugin } from '@tiptap/pm/state';

/**
 * Type guard: is the given entry a Tiptap extension (Extension/Node/Mark)
 * rather than a plain ProseMirror plugin?
 */
export function isTiptapExtension(entry: unknown): entry is AnyExtension {
  return (
    entry instanceof Extension ||
    entry instanceof TiptapNode ||
    entry instanceof Mark
  );
}

export type PluginEntry = Plugin | AnyExtension;

export interface PartitionedPlugins {
  /** Tiptap extensions — registered via the editor's `extensions` array. */
  extensions: AnyExtension[];
  /**
   * Plain ProseMirror plugins — registered per-mount via the
   * `licitExternalPlugins` extension.
   */
  legacy: Plugin[];
}

/**
 * Splits a mixed `plugins` prop into Tiptap extensions and plain
 * ProseMirror plugins so each can be registered through its own path.
 */
export function partitionPlugins(
  plugins?: ReadonlyArray<PluginEntry> | null
): PartitionedPlugins {
  const extensions: AnyExtension[] = [];
  const legacy: Plugin[] = [];
  for (const entry of plugins ?? []) {
    if (isTiptapExtension(entry)) {
      extensions.push(entry);
    } else {
      legacy.push(entry as Plugin);
    }
  }
  return { extensions, legacy };
}
