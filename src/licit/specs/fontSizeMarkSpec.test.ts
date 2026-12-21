/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import type { Mark, ParseRule, DOMOutputSpec } from '@tiptap/pm/model';
import type { Attributes } from '@tiptap/core';
import FontSizeMark, { FontSizeMarkSpec } from './fontSizeMarkSpec';
import { MARK_FONT_SIZE } from '../../commands/MarkNames';
import convertToCSSPTValue from '../convertToCSSPTValue';

import type { Mock } from 'vitest';
vi.mock('../convertToCSSPTValue', () =>
  mockModule(() => ({
    __esModule: true,
    default: vi.fn(),
  }))
);

const parseRules =
  FontSizeMark.config.parseHTML?.call(FontSizeMark.config) ?? [];
const renderHTML = (mark: Mark): DOMOutputSpec =>
  FontSizeMark.config.renderHTML?.call(FontSizeMark.config, {
    mark,
    HTMLAttributes: {},
  }) as DOMOutputSpec;

describe('FontSizeMark', () => {
  describe('parseHTML', () => {
    const getRule = (): ParseRule => {
      const rule = parseRules.find((r) => r.tag === 'span[style*=font-size]');
      if (!rule) throw new Error('parseHTML rule not found');
      return rule as ParseRule;
    };

    beforeEach(() => {
      vi.clearAllMocks();
    });

    it('should return pt value from element font-size', () => {
      const rule = getRule();
      const spanEl = document.createElement('span');
      spanEl.style.fontSize = '14pt';

      (convertToCSSPTValue as Mock).mockReturnValue(14);

      const getAttrs = rule.getAttrs as (domNode: HTMLElement) => {
        pt: number;
      };
      const result = getAttrs(spanEl);

      expect(convertToCSSPTValue).toHaveBeenCalledWith('14pt');
      expect(result).toEqual({
        pt: 14,
      });
    });

    it('should return pt value inherited from parent when font-size not set', () => {
      const rule = getRule();
      const parentEl = document.createElement('span');
      parentEl.style.fontSize = '12pt';
      const childEl = document.createElement('span');
      parentEl.appendChild(childEl);

      (convertToCSSPTValue as Mock).mockReturnValueOnce(12);

      const getAttrs = rule.getAttrs as (domNode: HTMLElement) => {
        pt: number;
      };
      const result = getAttrs(childEl);

      expect(convertToCSSPTValue).toHaveBeenCalledWith('12pt');
      expect(result).toEqual({
        pt: 12,
      });
    });

    it('should handle empty font-size and parent font-size gracefully', () => {
      const rule = getRule();
      const spanEl = document.createElement('span');

      (convertToCSSPTValue as Mock).mockReturnValue(0);

      const getAttrs = rule.getAttrs as (domNode: HTMLElement) => {
        pt: number;
      };
      const result = getAttrs(spanEl);

      expect(result).toEqual({
        pt: 0,
      });
    });

    it('should prefer the element font-size when both parent and child have one', () => {
      const rule = getRule();
      const parentEl = document.createElement('span');
      parentEl.style.fontSize = '16pt';

      const childEl = document.createElement('span');
      childEl.style.fontSize = '10pt';
      parentEl.appendChild(childEl);

      (convertToCSSPTValue as Mock).mockImplementation((size) =>
        parseInt(size, 10)
      );

      const getAttrs = rule.getAttrs as (domNode: HTMLElement) => {
        pt: number;
      };
      const result = getAttrs(childEl);

      expect(result).toEqual({
        pt: 10,
      });
    });

    it('preserves decimal point sizes instead of snapping to a menu preset', () => {
      const rule = getRule();
      const spanEl = document.createElement('span');
      spanEl.style.fontSize = '10.7pt';
      (convertToCSSPTValue as Mock).mockReturnValue(10.7);

      const getAttrs = rule.getAttrs as (domNode: HTMLElement) => {
        pt: number;
      };

      expect(getAttrs(spanEl)).toEqual({ pt: 10.7 });
    });
  });

  describe('renderHTML', () => {
    it('should return correct DOM structure when pt is provided', () => {
      const mockMark = {
        attrs: { pt: 14 },
      } as unknown as Mark;

      const result = renderHTML(mockMark);

      expect(result).toEqual([
        'span',
        {
          style: 'font-size: 14pt;',
          class: 'ltt-font-size-mark',
        },
        0,
      ]);
    });

    it('should return correct DOM structure when pt is not provided', () => {
      const mockMark = {
        attrs: { pt: '' },
      } as unknown as Mark;

      const result = renderHTML(mockMark);

      expect(result).toEqual([
        'span',
        { style: '', class: '' },
        0,
      ]);
    });
  });

  describe('extension config', () => {
    it('is registered under the mark-font-size mark name', () => {
      expect(FontSizeMark.name).toBe(MARK_FONT_SIZE);
      expect(FontSizeMark.config.group).toBe('inline');
    });

    it('declares the pt attribute default', () => {
      const attrs = FontSizeMark.config.addAttributes?.call(
        FontSizeMark.config
      ) as Attributes;
      expect(attrs?.pt?.default).toBeNull();
    });
  });

  describe('FontSizeMarkSpec (raw ProseMirror spec)', () => {
    it('exposes the same parse rule and serializer for OrderedMap consumers', () => {
      expect(FontSizeMarkSpec.parseDOM?.[0]?.tag).toBe(
        'span[style*=font-size]'
      );
      const mockMark = {
        attrs: { pt: 14 },
      } as unknown as Mark;
      expect(FontSizeMarkSpec.toDOM?.(mockMark, false)).toEqual(
        renderHTML(mockMark)
      );
    });
  });
});
