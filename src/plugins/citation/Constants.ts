/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

export const CITATION_MARK = 'citation';
export const CITATION_MARK_CLASS = 'citation-mark';
export const CITATION_HOVER_CLASS = 'citation-hover';
export const CITATION_NUMBERS_CLASS = 'molcit-citation-numbers';
export const CITATION_NUMBER_CLASS = 'molcit-citation-number';
export const CITATION_TOOLTIP_CLASS = 'molcit-citationnote-tooltip';
export const CITATION_TOOLTIP_CONTENT_CLASS = 'molcit-citation-tooltip-content';
export const CITATION_HOVER_META_KEY = 'citationHover';
export const PARAGRAPH = 'paragraph';
export enum MODE {
  new = 1,
  modify = 2,
  delete = 3,
}

export interface Marking {
  portionMarking?: string;
}
export interface CapcoService<T extends Marking> {
  openManagementDialog(selectedCapco?: T): Promise<Marking | null>;
}

export type CitationRuntime<T extends Marking> = {
  capcoService: CapcoService<T>;
};
