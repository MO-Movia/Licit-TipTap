/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import TextHighlightMark from './textHighlightMarkSpec';
import { MARK_TEXT_HIGHLIGHT } from '../../commands/MarkNames';
import { toCSSColor, isTransparent } from '../toCSSColor';
import type { Mark, ParseRule, DOMOutputSpec } from '@tiptap/pm/model';

import type { Mock } from 'vitest';
// Mocking `toCSSColor` and `isTransparent` for testing purposes
vi.mock('../toCSSColor', () =>
  mockModule(() => ({
    toCSSColor: vi.fn(),
    isTransparent: vi.fn(),
  }))
);

interface HighlightAttrs {
  highlightColor: string;
}

const parseRules =
  TextHighlightMark.config.parseHTML?.call(TextHighlightMark.config) ?? [];
const renderHTML = (mark: Mark): DOMOutputSpec =>
  TextHighlightMark.config.renderHTML?.call(TextHighlightMark.config, {
    mark,
    HTMLAttributes: {},
  }) as DOMOutputSpec;

describe('TextHighlightMark', () => {
  describe('parseHTML', () => {
    it('should extract the background color', () => {
      const rule = parseRules.find(
        (r: ParseRule) => r.tag === 'span[style*=background-color]'
      );
      if (!rule)
        throw new Error('parseHTML rule for background-color not found');

      const span = document.createElement('span');
      span.style.backgroundColor = 'rgb(255, 0, 0)';

      (toCSSColor as Mock).mockReturnValue('#ff0000');
      (isTransparent as Mock).mockReturnValue(false);

      const getAttrs = rule.getAttrs as (dom: HTMLElement) => HighlightAttrs;
      const result = getAttrs(span);

      expect(result).toEqual({
        highlightColor: '#ff0000',
      });
      expect(toCSSColor).toHaveBeenCalledWith('rgb(255, 0, 0)');
      expect(isTransparent).toHaveBeenCalledWith('#ff0000');
    });

    it('should ignore a stray overridden attribute', () => {
      const rule = parseRules.find(
        (r: ParseRule) => r.tag === 'span[style*=background-color]'
      );
      if (!rule)
        throw new Error('parseHTML rule for background-color not found');

      const span = document.createElement('span');
      span.style.backgroundColor = 'rgb(0, 255, 0)';
      span.setAttribute('overridden', 'true');

      (toCSSColor as Mock).mockReturnValue('#00ff00');
      (isTransparent as Mock).mockReturnValue(false);

      const getAttrs = rule.getAttrs as (dom: HTMLElement) => HighlightAttrs;
      const result = getAttrs(span);

      expect(result).toEqual({
        highlightColor: '#00ff00',
      });
    });

    it('should return empty highlightColor for transparent background', () => {
      const rule = parseRules.find(
        (r: ParseRule) => r.tag === 'span[style*=background-color]'
      );
      if (!rule)
        throw new Error('parseHTML rule for background-color not found');

      const span = document.createElement('span');
      span.style.backgroundColor = 'transparent';

      (toCSSColor as Mock).mockReturnValue('transparent');
      (isTransparent as Mock).mockReturnValue(true);

      const getAttrs = rule.getAttrs as (dom: HTMLElement) => HighlightAttrs;
      const result = getAttrs(span);

      expect(result).toEqual({
        highlightColor: '',
      });
    });
  });

  describe('renderHTML', () => {
    interface HighlightMark extends Pick<Mark, 'attrs'> {
      attrs: {
        highlightColor?: string;
      };
    }

    it('should return span with background color', () => {
      const node: HighlightMark = {
        attrs: {
          highlightColor: '#ff0000',
        },
      };

      const result = renderHTML(node as Mark);
      expect(result).toEqual([
        'span',
        {
          style: 'background-color: #ff0000;',
        },
        0,
      ]);
    });

    it('should return span without background color when highlightColor is missing', () => {
      const node: HighlightMark = {
        attrs: {},
      };

      const result = renderHTML(node as Mark);
      expect(result).toEqual([
        'span',
        {
          style: '',
        },
        0,
      ]);
    });
  });

  describe('extension config', () => {
    it('is registered under the mark-text-highlight mark name', () => {
      expect(TextHighlightMark.name).toBe(MARK_TEXT_HIGHLIGHT);
      expect(TextHighlightMark.config.group).toBe('inline');
    });

    it('keeps the priority-100 background-color parse rule', () => {
      const rule = parseRules.find(
        (r: ParseRule) => r.tag === 'span[style*=background-color]'
      );
      expect(rule?.priority).toBe(100);
    });
  });
});
