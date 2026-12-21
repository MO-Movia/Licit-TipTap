/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import type { Attrs, DOMOutputSpec, Mark, MarkSpec } from '@tiptap/pm/model';
import type {
  Entry,
  MergeableMarkOptions,
} from '../overlapping-marks';
import {
  CITATION_HOVER_CLASS,
  CITATION_MARK,
  CITATION_MARK_CLASS,
} from './Constants';

/**
 * A single citation application stored in the `citation` mergeable mark's
 * `entries` array.
 *
 * Entries are intentionally thin: they only carry a unique entry `id` and the
 * `referenceId` of the cited material. The full {@link Citation} metadata lives
 * in the citation provider/runtime ({@link CitationRuntime}) and in the
 * session registry ({@link CitationRegistry}), keyed by these references.
 */
export interface CitationEntry extends Entry {
  /** Unique identifier for this entry (one per citation application). */
  id: string;
  /** Reference ID of the citation object in the provider, or `null`. */
  referenceId: string | null;
}

/** Safely parses the `data-entries` attribute back into an entries array. */
function parseEntries(raw: string | null): CitationEntry[] {
  if (!raw) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed as CitationEntry[];
    }
  } catch (_e) {
    // Fall through to empty array.
  }
  return [];
}

/**
 * Options shared by the mergeable `citation` mark and its overlapping-mark
 * decoration plugin. Mirrors the `createMergeableMark` options contract.
 */
export const citationMarkOptions: MergeableMarkOptions<CitationEntry> = {
  name: CITATION_MARK,
  markClass: CITATION_MARK_CLASS,
  hoverClass: CITATION_HOVER_CLASS,
  inclusive: false,
  renderEntryText: (entry: CitationEntry): string => entry.referenceId ?? '',
};

/**
 * ProseMirror {@link MarkSpec} for the mergeable `citation` mark.
 *
 * Equivalent to the TipTap mark produced by
 * `createMergeableMark(citationMarkOptions)`: each marked text node carries an
 * `entries` array serialized to `data-entries`, and the DOM element is a
 * `span.citation-mark` tagged with `data-citation`.
 *
 * Use {@link applyMergeableMark} / {@link removeMergeableMarkEntry} /
 * {@link updateMergeableMarkEntry} to mutate entries — a plain `tr.addMark`
 * would replace the whole entries array.
 */
export const CitationMarkSpec: MarkSpec = {
  attrs: {
    entries: { default: [] },
  },
  inclusive: false,
  toDOM(mark: Mark): DOMOutputSpec {
    const entries = (mark.attrs.entries as CitationEntry[]) ?? [];
    return [
      'span',
      {
        class: CITATION_MARK_CLASS,
        'data-citation': '',
        'data-entries': JSON.stringify(entries),
      },
      0,
    ];
  },
  parseDOM: [
    {
      tag: `span[data-citation]`,
      getAttrs(dom: HTMLElement | string): Attrs | false {
        if (typeof dom === 'string') {
          return false;
        }
        return {
          entries: parseEntries(dom.getAttribute('data-entries')),
        };
      },
    },
  ],
};
