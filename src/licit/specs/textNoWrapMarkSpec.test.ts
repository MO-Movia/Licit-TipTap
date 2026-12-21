/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import TextNoWrapMark from './textNoWrapMarkSpec';
import { MARK_NO_BREAK } from '../../commands/MarkNames';
import type { Mark } from '@tiptap/pm/model';

describe('TextNoWrapMark', () => {
  describe('renderHTML', () => {
    it('should generate a <nobr> element', () => {
      const mockMark = {
        attrs: {},
      } as Mark;

      const result = TextNoWrapMark.config.renderHTML?.call(
        TextNoWrapMark.config,
        {
          mark: mockMark,
          HTMLAttributes: {},
        }
      );

      expect(result).toEqual(['nobr', 0]);
    });
  });

  describe('extension config', () => {
    it('is registered under the mark-no-break mark name and parses <nobr>', () => {
      expect(TextNoWrapMark.name).toBe(MARK_NO_BREAK);
      expect(
        TextNoWrapMark.config.parseHTML?.call(TextNoWrapMark.config)
      ).toEqual([{ tag: 'nobr' }]);
    });
  });
});
