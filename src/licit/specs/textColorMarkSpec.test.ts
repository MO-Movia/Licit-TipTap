/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import TextColorMark from './textColorMarkSpec';
import { MARK_TEXT_COLOR } from '../../commands/MarkNames';
import { toCSSColor } from '../toCSSColor';
import type { Mark, MarkType, DOMOutputSpec } from '@tiptap/pm/model';

import type { Mock } from 'vitest';
// Mocking toCSSColor function for testing purposes
vi.mock('../toCSSColor', () =>
  mockModule(() => ({
    toCSSColor: vi.fn(),
  }))
);

const parseRules =
  TextColorMark.config.parseHTML?.call(TextColorMark.config) ?? [];
const renderHTML = (mark: Mark): DOMOutputSpec =>
  TextColorMark.config.renderHTML?.call(TextColorMark.config, {
    mark,
    HTMLAttributes: {},
  }) as DOMOutputSpec;

describe('TextColorMark', () => {
  describe('parseHTML', () => {
    it('should parse color style correctly', () => {
      const rule = parseRules[0];
      if (!rule?.getAttrs) throw new Error('getAttrs not defined');

      const mockElement = {
        style: { color: 'rgb(255, 0, 0)' },
        getAttribute: vi.fn().mockReturnValue('true'),
      } as unknown as HTMLElement & string;

      (toCSSColor as Mock).mockReturnValue('rgb(255, 0, 0)');

      const result = rule.getAttrs(mockElement);

      expect(result).toEqual({
        color: 'rgb(255, 0, 0)',
      });
      expect(toCSSColor).toHaveBeenCalledWith('rgb(255, 0, 0)');
    });
  });

  describe('renderHTML', () => {
    const createMockMark = (color: string): Mark => {
      const mockMarkType = {} as MarkType;
      return {
        type: mockMarkType,
        attrs: { color },
        addToSet: (marks: readonly Mark[]) => [...marks],
        removeFromSet: () => [],
        isInSet: () => false,
        eq: () => true,
        toJSON: () => ({ attrs: { color }, type: 'span' }),
      };
    };

    it('should generate a <span> element with the correct color style', () => {
      const mockMark = createMockMark('rgb(255, 0, 0)');
      const result = renderHTML(mockMark);
      expect(result).toEqual(['span', { style: 'color: rgb(255, 0, 0);' }, 0]);
    });

    it('should generate a <span> element with no color style if no color is set', () => {
      const mockMark = createMockMark('');
      const result = renderHTML(mockMark);
      expect(result).toEqual(['span', { style: '' }, 0]);
    });
  });

  describe('extension config', () => {
    it('is registered under the mark-text-color mark name', () => {
      expect(TextColorMark.name).toBe(MARK_TEXT_COLOR);
      expect(TextColorMark.config.group).toBe('inline');
    });

    it('declares the color attribute default', () => {
      const attrs = TextColorMark.config.addAttributes?.call(
        TextColorMark.config
      );
      expect(attrs?.color?.default).toBeNull();
    });
  });
});
