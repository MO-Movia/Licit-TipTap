/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import TextSelectionMark from './textSelectionMarkSpec';
import { MARK_TEXT_SELECTION } from '../../commands/MarkNames';
import type { DOMOutputSpec, Mark } from '@tiptap/pm/model';

describe('TextSelectionMark', () => {
  describe('renderHTML', () => {
    it('should generate a <ltt-text-selection> element with the correct class', () => {
      const mockMark: Partial<Mark> = {
        attrs: { id: '' },
      };

      const result: DOMOutputSpec = TextSelectionMark.config.renderHTML?.call(
        TextSelectionMark.config,
        {
          mark: mockMark as Mark,
          HTMLAttributes: {},
        }
      ) as DOMOutputSpec;

      expect(result).toEqual([
        'ltt-text-selection',
        { class: 'ltt-text-selection' },
        0,
      ]);
    });
  });

  describe('extension config', () => {
    it('is registered under the mark-text-selection mark name', () => {
      expect(TextSelectionMark.name).toBe(MARK_TEXT_SELECTION);
      expect(TextSelectionMark.config.group).toBe('inline');
      expect(
        TextSelectionMark.config.parseHTML?.call(TextSelectionMark.config)
      ).toEqual([{ tag: 'ltt-text-selection' }]);
      expect(
        TextSelectionMark.config.addAttributes?.call(TextSelectionMark.config)
          .id?.default
      ).toBe('');
    });
  });
});
