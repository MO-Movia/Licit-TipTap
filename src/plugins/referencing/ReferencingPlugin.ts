/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Extension, Node } from '@tiptap/core';
import type { DOMOutputSpec, Node as PMNode } from '@tiptap/pm/model';

import { Plugin, PluginKey } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import { REFERENCE, ReferenceNodeSpec } from './ReferenceNodeSpec';
import { ReferenceView } from './ReferenceView';
import type { ReferencingPluginOptions } from './Types';

/** Plugin key for the referencing plugin. */
export const REFERENCING_PLUGIN_KEY = new PluginKey('ReferencingPlugin');

/**
 * Tiptap {@link Node} form of {@link ReferenceNodeSpec}. Preserves the
 * legacy `reference` block node name, attribute names/defaults, and
 * `<reference>` parse/serialize behaviour for document compatibility.
 */
export const ReferenceNode = Node.create({
  name: REFERENCE,
  group: 'block',
  content: 'block+',
  addAttributes() {
    return {...ReferenceNodeSpec.attrs};
  },
  parseHTML() {
    return [...(ReferenceNodeSpec.parseDOM ?? [])];
  },
  renderHTML({node}: {node: PMNode}): DOMOutputSpec {
    return (
      ReferenceNodeSpec.toDOM?.(node) ?? [REFERENCE, {contentEditable: false}, 0]
    );
  },
});

/**
 * PM-plugin handle produced by {@link createReferencingPMPlugin}.
 */
export type ReferencingPMPlugin = Plugin;

/**
 * Creates the raw ProseMirror plugin used by {@link ReferencingExtension}
 * — registers the {@link ReferenceView} nodeView, which lazily resolves
 * the referenced document fragment through `options.fetchReference`.
 */
export function createReferencingPMPlugin(
  options?: ReferencingPluginOptions
): ReferencingPMPlugin {
  const nodeViewPlugin = new Plugin({
    key: REFERENCING_PLUGIN_KEY,
    props: {
      nodeViews: {
        [REFERENCE]: ((
          node: PMNode,
          view: EditorView,
          getPos: () => number | undefined
        ) =>
          new ReferenceView(
            node,
            view,
            getPos,
            options?.fetchReference
          )),
      },
    },
  });
  return nodeViewPlugin;
}

/**
 * Tiptap extension for the referencing plugin (ADR-0001).
 *
 * Replaces the legacy `ReferencingPlugin` PM-plugin class. It contributes
 * the `reference` block node (via {@link ReferenceNode}) and registers
 * the {@link ReferenceView} nodeView via {@link createReferencingPMPlugin}.
 */
export const ReferencingExtension =
  Extension.create<ReferencingPluginOptions>({
    name: 'referencing',

    addOptions() {
      return {
        fetchReference: undefined,
      };
    },

    addExtensions() {
      return [ReferenceNode];
    },

    addProseMirrorPlugins() {
      return [createReferencingPMPlugin(this.options)];
    },
  });

/**
 * Compatibility factory preserving the legacy
 * `new ReferencingPlugin(options)` call shape. Returns a configured
 * {@link ReferencingExtension}; register the result in the editor's
 * `extensions` array.
 */
export function ReferencingPlugin(
  options?: ReferencingPluginOptions
): Extension {
  return ReferencingExtension.configure(options ?? {});
}
