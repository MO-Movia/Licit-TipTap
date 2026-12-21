/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import type { Node as PMNode } from '@tiptap/pm/model';
import type { Transaction } from '@tiptap/pm/state';

/**
 * A `{from, to}` position range in document coordinates.
 */
export interface DocRange {
  from: number;
  to: number;
}

/**
 * A span of content removed by a transaction step, together with the
 * document it addresses.
 *
 * The range is expressed in the coordinates of `doc` — the input
 * document of the step that removed the content (`tr.docs[i]`) — not
 * the transaction's before/after documents, so callers can scan it
 * directly with `doc.nodesBetween(range.from, range.to)`.
 */
export interface RemovedRange extends DocRange {
  /** The step's input document the range addresses. */
  doc: PMNode;
}

/**
 * Merges overlapping/adjacent ranges for efficient processing.
 *
 * @param ranges the ranges to merge
 * @returns the sorted, merged ranges
 */
export function mergeRanges(ranges: DocRange[]): DocRange[] {
  if (ranges.length === 0) {
    return [];
  }
  const sorted = [...ranges].sort((a, b) => a.from - b.from);
  const merged = [sorted[0]];
  for (let i = 1; i < sorted.length; i++) {
    const last = merged[merged.length - 1];
    const current = sorted[i];
    if (current.from <= last.to + 1) {
      last.to = Math.max(last.to, current.to);
    } else {
      merged.push(current);
    }
  }
  return merged;
}

/**
 * New-side ranges covered by the transactions' step maps, merged.
 *
 * `StepMap.forEach` yields `(oldStart, oldEnd, newStart, newEnd)`; the
 * ranges are emitted in post-transaction coordinates so they can be
 * scanned on the new document.
 *
 * @param transactions the applied transactions
 * @returns merged ranges in the new document's coordinate space
 */
export function getChangedRanges(
  transactions: readonly Transaction[]
): DocRange[] {
  const ranges: DocRange[] = [];
  for (const tr of transactions) {
    tr.mapping.maps.forEach((map) => {
      map.forEach((_oldStart, _oldEnd, newStart, newEnd) => {
        ranges.push({ from: newStart, to: newEnd });
      });
    });
  }
  return mergeRanges(ranges);
}

/**
 * Spans of content removed by the transactions' steps, in each step's
 * input-document coordinates.
 *
 * `StepMap.forEach` yields `(oldStart, oldEnd, newStart, newEnd)`; an
 * old span with `oldEnd > oldStart` is content deleted by that step.
 * Because a step's map addresses the document the step was applied to,
 * each range carries `tr.docs[i]` — the document before step `i` — so
 * the content that was actually removed can be scanned in place.
 *
 * @param transactions the applied transactions
 * @returns the removed ranges, one per replaced span per step
 */
export function getRemovedRanges(
  transactions: readonly Transaction[]
): RemovedRange[] {
  const ranges: RemovedRange[] = [];
  for (const tr of transactions) {
    tr.steps.forEach((step, index) => {
      const doc = tr.docs[index];
      step.getMap().forEach((oldStart, oldEnd) => {
        if (oldEnd > oldStart) {
          ranges.push({ doc, from: oldStart, to: oldEnd });
        }
      });
    });
  }
  return ranges;
}
