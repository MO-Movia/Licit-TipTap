/**
 * @license MIT
 * @copyright Copyright 2025 Modus Operandi Inc. All Rights Reserved.
 */

import {
  CITATION_HOVER_CLASS,
  CITATION_HOVER_META_KEY,
  CITATION_MARK,
  CITATION_MARK_CLASS,
  CITATION_NUMBER_CLASS,
  CITATION_NUMBERS_CLASS,
  CITATION_TOOLTIP_CLASS,
  CITATION_TOOLTIP_CONTENT_CLASS,
  MODE,
  PARAGRAPH,
} from './Constants';

describe('citation constants', () => {
  it('should expose the citation mark name and classes', () => {
    expect(CITATION_MARK).toBe('citation');
    expect(CITATION_MARK_CLASS).toBe('citation-mark');
    expect(CITATION_HOVER_CLASS).toBe('citation-hover');
    expect(CITATION_NUMBERS_CLASS).toBe('molcit-citation-numbers');
    expect(CITATION_NUMBER_CLASS).toBe('molcit-citation-number');
    expect(CITATION_TOOLTIP_CLASS).toBe('molcit-citationnote-tooltip');
    expect(CITATION_TOOLTIP_CONTENT_CLASS).toBe(
      'molcit-citation-tooltip-content'
    );
    expect(CITATION_HOVER_META_KEY).toBe('citationHover');
    expect(PARAGRAPH).toBe('paragraph');
  });

  it('should expose MODE enum values', () => {
    expect(MODE.new).toBe(1);
    expect(MODE.modify).toBe(2);
    expect(MODE.delete).toBe(3);
  });
});
