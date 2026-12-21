/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import type { Citation } from './Types';

/**
 * Session-scoped registry of full {@link Citation} objects, keyed by the
 * `entries[].id` stored in the `citation` mergeable mark.
 *
 * Mark entries are thin refs (`{id, referenceId}`); this registry supplies the
 * rich citation data needed by the hover tooltip, the sub-menu edit flow and
 * the footer view for citations created in the current editing session.
 *
 * For entries loaded from a persisted document (where the registry has no
 * entry), callers should fall back to fetching by `referenceId` through
 * {@link CitationRuntime}.
 */
const citationRegistry = new Map<string, Citation>();

/** Registers a citation for a mark entry id. */
export function registerCitation(entryId: string, citation: Citation): void {
  if (!entryId || !citation) {
    return;
  }
  citationRegistry.set(entryId, citation);
}

/** Returns the registered citation for a mark entry id, if any. */
export function getRegisteredCitation(entryId: string): Citation | undefined {
  return citationRegistry.get(entryId);
}

/** Removes the registered citation for a mark entry id. */
export function unregisterCitation(entryId: string): void {
  citationRegistry.delete(entryId);
}

/** Clears the registry. Intended for tests. */
export function clearCitationRegistry(): void {
  citationRegistry.clear();
}
