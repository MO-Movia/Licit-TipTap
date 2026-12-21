/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import type { DecorationSet } from '@tiptap/pm/view';

/**
 * A single entry stored in an overlapping (mergeable) mark's `entries` array.
 *
 * Each entry represents one independent application of the mark to a text
 * range. Multiple entries can coexist on the same text node, enabling
 * overlapping ranges (e.g., two citations covering partially shared text).
 */
export interface Entry {
  /** Unique identifier for this entry, used for decoration tracking and external store lookup. */
  id: string;
}

/**
 * Options for creating a mergeable (overlapping) mark via {@link createMergeableMark}.
 *
 * @typeParam T - The entry type stored in the mark's `entries` array.
 */
export interface MergeableMarkOptions<T extends Entry> {
  /** The mark name (e.g. `'citation'`). */
  readonly name: string;
  /** CSS class applied to the mark's DOM element (e.g. `'citation-mark'`). */
  readonly markClass: string;
  /** CSS class for the hover decoration on a specific entry (e.g. `'citation-hover'`). */
  readonly hoverClass: string;
  /** Whether the mark is inclusive at boundaries. Defaults to `false`. */
  readonly inclusive?: boolean;
  /**
   * Transaction meta key used to signal hover state changes.
   * Defaults to `'${name}Hover'`.
   */
  readonly hoverMetaKey?: string;
  /**
   * Optional function to render entry-specific label/tooltip text.
   * Used by the decoration plugin when building hover decorations.
   */
  readonly renderEntryText?: (entry: T) => string;
}

/**
 * Plugin state for the overlapping mark decoration plugin.
 */
export interface OverlappingMarkPluginState {
  /** The entry ID currently hovered, or `null` if none. */
  readonly hoveredEntryId: string | null;
  /** The current set of per-entry decorations. */
  readonly decorations: DecorationSet;
}
