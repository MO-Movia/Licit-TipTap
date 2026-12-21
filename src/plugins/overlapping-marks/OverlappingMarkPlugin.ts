/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Plugin, PluginKey } from '@tiptap/pm/state';
import type { EditorState, Transaction } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { Node as PMNode, Mark as PMMark } from '@tiptap/pm/model';
import type {
  Entry,
  MergeableMarkOptions,
  OverlappingMarkPluginState,
} from './types';

/**
 * Creates a ProseMirror plugin that generates independent decorations for
 * each entry in a mergeable mark, enabling per-entry hover highlighting.
 *
 * For each text node carrying the mergeable mark, the plugin creates one
 * `Decoration.inline` per entry in the mark's `entries` array. Each
 * decoration carries a `data-entry-id` attribute. The decoration for the
 * currently-hovered entry (tracked via transaction meta) additionally receives
 * the `hoverClass` CSS class.
 */
export function createOverlappingMarkPlugin<T extends Entry>(
  markName: string,
  options: MergeableMarkOptions<T>
): Plugin<OverlappingMarkPluginState> {
  const pluginKey = getOverlappingMarkPluginKey(markName);
  const hoverMetaKey = options.hoverMetaKey ?? `${markName}Hover`;

  return new Plugin<OverlappingMarkPluginState>({
    key: pluginKey,
    state: {
      init(): OverlappingMarkPluginState {
        return {
          hoveredEntryId: null,
          decorations: DecorationSet.empty,
        };
      },
      apply(
        tr: Transaction,
        value: OverlappingMarkPluginState,
        _oldState: EditorState,
        newState: EditorState
      ): OverlappingMarkPluginState {
        const hoverMeta = tr.getMeta(hoverMetaKey) as string | null | undefined;
        const hoveredId =
          hoverMeta !== undefined ? hoverMeta : value.hoveredEntryId;

        // Bail out of the O(doc) rebuild when neither the document nor
        // the hovered entry changed — selection-only transactions and
        // self-dispatched hover-meta transactions that resolve to the
        // same id carry identical decorations.
        if (!tr.docChanged && hoveredId === value.hoveredEntryId) {
          return value;
        }

        // Recompute decorations on any doc change or hover change.
        const decorations = buildEntryDecorations(
          newState.doc,
          markName,
          options,
          hoveredId
        );

        return {
          hoveredEntryId: hoveredId,
          decorations,
        };
      },
    },
    props: {
      // NOTE: this workspace resolves `prosemirror-state` to a different
      // package copy than `prosemirror-view`/`prosemirror-transform` in the
      // test environment, so the props signature is cast through `never` at the PM
      // props boundary (runtime objects are identical PM versions).
      decorations: ((state: EditorState) =>
        pluginKey.getState(state)?.decorations ?? null),
    },
  });
}

/**
 * Builds a decoration set containing one inline decoration per entry per
 * text node carrying the mergeable mark.
 */
function buildEntryDecorations<T extends Entry>(
  doc: PMNode,
  markName: string,
  options: MergeableMarkOptions<T>,
  hoveredEntryId: string | null
): DecorationSet {
  const decorations: Decoration[] = [];

  doc.descendants((node: PMNode, pos: number): boolean => {
    if (!node.isText) {
      return true;
    }
    const mark = node.marks.find(
      (m: PMMark): boolean => m.type.name === markName
    );
    if (!mark) {
      return false;
    }
    const entries = (mark.attrs.entries as T[]) ?? [];
    const from = pos;
    const to = pos + node.nodeSize;

    for (const entry of entries) {
      const isHovered = hoveredEntryId === entry.id;
      const attrs: Record<string, string> = {
        'data-entry-id': entry.id,
      };
      if (isHovered) {
        attrs.class = options.hoverClass;
      }
      decorations.push(Decoration.inline(from, to, attrs));
    }

    return false;
  });

  return decorations.length > 0
    ? DecorationSet.create(doc, decorations)
    : DecorationSet.empty;
}

/** Cache of PluginKey instances by mark name, ensuring consistent key identity. */
const pluginKeyCache = new Map<string, PluginKey<OverlappingMarkPluginState>>();

/**
 * Gets the plugin key for an overlapping mark plugin.
 * Useful for accessing plugin state externally (e.g., to read the hovered
 * entry ID from a sidebar component).
 *
 * Returns a cached `PluginKey` instance so that `createOverlappingMarkPlugin`
 * and external callers share the same key identity.
 */
export function getOverlappingMarkPluginKey(
  markName: string
): PluginKey<OverlappingMarkPluginState> {
  const keyName = `${markName}Overlapping`;
  let key = pluginKeyCache.get(keyName);
  if (!key) {
    key = new PluginKey<OverlappingMarkPluginState>(keyName);
    pluginKeyCache.set(keyName, key);
  }
  return key;
}
