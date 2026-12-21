/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Mark } from '@tiptap/core';
import type { Command, RawCommands } from '@tiptap/core';
import type { Mark as PMMark, MarkType, Node as PMNode } from '@tiptap/pm/model';
import type { EditorState, Transaction } from '@tiptap/pm/state';
import type { Entry, MergeableMarkOptions } from './types';

/**
 * Safely parses an unknown value as a JSON array of entries.
 * Returns an empty array if parsing fails or the value is not a valid array.
 */
function parseEntries(raw: string): Entry[] {
  if (!raw) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed as Entry[];
    }
  } catch (_e) {
    // Fall through to empty array.
  }
  return [];
}

/**
 * Deduplicates an entries array by ID, preserving insertion order (first
 * occurrence wins).
 */
function deduplicateEntries<T extends Entry>(entries: T[]): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const entry of entries) {
    if (!seen.has(entry.id)) {
      seen.add(entry.id);
      result.push(entry);
    }
  }
  return result;
}

/**
 * Applies a mergeable mark to a range, merging the new entry into any
 * existing entries on each text node rather than replacing the mark.
 *
 * This is the core workaround for ProseMirror's "one mark per type per text
 * node" constraint. Instead of calling `tr.addMark` (which replaces any
 * existing mark of the same type), this function iterates text nodes in the
 * range, reads existing entries, appends the new entry, deduplicates, and
 * re-applies with `removeMark` + `addMark`.
 */
export function applyMergeableMark<T extends Entry>(
  tr: Transaction,
  from: number,
  to: number,
  markType: MarkType,
  newEntry: T
): Transaction {
  tr.doc.nodesBetween(from, to, (node: PMNode, pos: number): boolean => {
    if (!node.isText) {
      return true;
    }
    const existing = node.marks.find(
      (m: PMMark): boolean => m.type === markType
    );
    const entries: T[] = existing
      ? [...((existing.attrs.entries as T[]) ?? []), newEntry]
      : [newEntry];
    const deduped = deduplicateEntries(entries);
    const nodeFrom = pos;
    const nodeTo = pos + node.nodeSize;
    tr.removeMark(nodeFrom, nodeTo, markType);
    tr.addMark(nodeFrom, nodeTo, markType.create({ entries: deduped }));
    return false;
  });
  return tr;
}

/**
 * Removes a specific entry by ID from all mergeable marks in the given range.
 * If an entry's removal leaves a mark with zero entries, the mark itself is
 * removed from that text node.
 */
export function removeMergeableMarkEntry<T extends Entry>(
  tr: Transaction,
  from: number,
  to: number,
  markType: MarkType,
  entryId: string
): Transaction {
  tr.doc.nodesBetween(from, to, (node: PMNode, pos: number): boolean => {
    if (!node.isText) {
      return true;
    }
    const existing = node.marks.find(
      (m: PMMark): boolean => m.type === markType
    );
    if (!existing) {
      return false;
    }
    const entries = (existing.attrs.entries as T[]) ?? [];
    const filtered = entries.filter((e: T): boolean => e.id !== entryId);
    const nodeFrom = pos;
    const nodeTo = pos + node.nodeSize;
    tr.removeMark(nodeFrom, nodeTo, markType);
    if (filtered.length > 0) {
      tr.addMark(nodeFrom, nodeTo, markType.create({ entries: filtered }));
    }
    return false;
  });
  return tr;
}

/**
 * Updates a specific entry by ID in all mergeable marks in the given range.
 * The patch is shallow-merged into the existing entry.
 */
export function updateMergeableMarkEntry<T extends Entry>(
  tr: Transaction,
  from: number,
  to: number,
  markType: MarkType,
  entryId: string,
  patch: Partial<T>
): Transaction {
  tr.doc.nodesBetween(from, to, (node: PMNode, pos: number): boolean => {
    if (!node.isText) {
      return true;
    }
    const existing = node.marks.find(
      (m: PMMark): boolean => m.type === markType
    );
    if (!existing) {
      return false;
    }
    const entries = (existing.attrs.entries as T[]) ?? [];
    const updated = entries.map((e: T): T =>
      e.id === entryId ? { ...e, ...patch } : e
    );
    const nodeFrom = pos;
    const nodeTo = pos + node.nodeSize;
    tr.removeMark(nodeFrom, nodeTo, markType);
    tr.addMark(nodeFrom, nodeTo, markType.create({ entries: updated }));
    return false;
  });
  return tr;
}

/**
 * Finds all positions and entry arrays for a mergeable mark in the document.
 * Useful for building decorations or external lookups.
 *
 * @param doc - The ProseMirror document.
 * @param markName - The name of the mergeable mark to find.
 * @returns An array of `{ from, to, entries }` for each text node with the mark.
 */
export function findMergeableMarks<T extends Entry>(
  doc: PMNode,
  markName: string
): { from: number; to: number; entries: T[] }[] {
  const results: { from: number; to: number; entries: T[] }[] = [];
  doc.descendants((node: PMNode, pos: number): boolean => {
    if (!node.isText) {
      return true;
    }
    const mark = node.marks.find(
      (m: PMMark): boolean => m.type.name === markName
    );
    if (mark) {
      results.push({
        from: pos,
        to: pos + node.nodeSize,
        entries: (mark.attrs.entries as T[]) ?? [],
      });
    }
    return false;
  });
  return results;
}

/**
 * Creates a mark that supports overlapping applications via an `entries`
 * array attribute.
 *
 * Unlike a standard mark — where `addMark` replaces any existing mark of the
 * same type with different attrs — a mergeable mark stores an array of
 * entries. Each `addEntry` command merges the new entry into the existing
 * array, preserving all prior applications. This enables overlapping ranges
 * (e.g., two citations on partially shared text).
 *
 * The mark's DOM element carries a `data-entries` attribute containing the
 * serialized entries array. Rich metadata should be stored externally,
 * keyed by entry ID — the mark itself should carry only thin references.
 *
 * @typeParam T - The entry type stored in the mark's `entries` array.
 * @param options - Configuration for the mark.
 * @returns A Tiptap `Mark` instance.
 */
export function createMergeableMark<T extends Entry>(
  options: MergeableMarkOptions<T>
): ReturnType<typeof Mark.create> {
  const hoverMetaKey = options.hoverMetaKey ?? `${options.name}Hover`;

  return Mark.create({
    name: options.name,

    inclusive: options.inclusive ?? false,

    excludes: '',

    addAttributes() {
      return {
        entries: {
          default: [] as T[],
          parseHTML: (el: HTMLElement): T[] =>
            parseEntries(el.dataset.entries ?? '') as T[],
          renderHTML: (
            attrs: Record<string, unknown>
          ): Record<string, string> => {
            const entries = attrs.entries as T[];
            if (!entries || entries.length === 0) {
              return {};
            }
            return { 'data-entries': JSON.stringify(entries) };
          },
        },
      };
    },

    parseHTML() {
      return [{ tag: `span[data-${options.name}]` }];
    },

    renderHTML({ HTMLAttributes }: { HTMLAttributes: Record<string, string> }) {
      return [
        'span',
        {
          ...HTMLAttributes,
          class: options.markClass,
          [`data-${options.name}`]: '',
        },
        0,
      ];
    },

    addCommands() {
      return {
        addEntry:
          (entry: T): Command =>
          ({ tr, state }: { tr: Transaction; state: EditorState }): boolean => {
            const markType = state.schema.marks[options.name];
            if (!markType) {
              return false;
            }
            const { from, to } = state.selection;
            if (from === to) {
              return false;
            }
            applyMergeableMark(tr, from, to, markType, entry);
            return true;
          },
        removeEntry:
          (entryId: string): Command =>
          ({ tr, state }: { tr: Transaction; state: EditorState }): boolean => {
            const markType = state.schema.marks[options.name];
            if (!markType) {
              return false;
            }
            const { from, to } = state.selection;
            removeMergeableMarkEntry(tr, from, to, markType, entryId);
            return true;
          },
        updateEntry:
          (entryId: string, patch: Partial<T>): Command =>
          ({ tr, state }: { tr: Transaction; state: EditorState }): boolean => {
            const markType = state.schema.marks[options.name];
            if (!markType) {
              return false;
            }
            const { from, to } = state.selection;
            updateMergeableMarkEntry(tr, from, to, markType, entryId, patch);
            return true;
          },
        setEntryHover:
          (entryId: string | null): Command =>
          ({ tr }: { tr: Transaction }): boolean => {
            tr.setMeta(hoverMetaKey, entryId);
            return true;
          },
      } as Partial<RawCommands>;
    },
  });
}

/** Command interface additions for mergeable marks. */
export interface MergeableMarkCommands<T extends Entry> {
  /** Add an entry to the mergeable mark on the current selection. */
  addEntry: (entry: T) => void;
  /** Remove an entry by ID from the mergeable mark on the current selection. */
  removeEntry: (entryId: string) => void;
  /** Update an entry by ID with a partial patch on the current selection. */
  updateEntry: (entryId: string, patch: Partial<T>) => void;
  /** Set the hovered entry ID (or null to clear) for the decoration plugin. */
  setEntryHover: (entryId: string | null) => void;
}
