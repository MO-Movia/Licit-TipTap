/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import type { Mark, DOMOutputSpec } from '@tiptap/pm/model';
import LetterSpacingMark, {
  MARK_LETTER_SPACING,
} from './LetterSpacingMarkSpec';

const parseRules =
  LetterSpacingMark.config.parseHTML?.call(LetterSpacingMark.config) ?? [];
const renderHTML = (mark: Mark): DOMOutputSpec =>
  LetterSpacingMark.config.renderHTML?.call(LetterSpacingMark.config, {
    mark,
    HTMLAttributes: {},
  }) as DOMOutputSpec;

describe('LetterSpacingMark', () => {
  describe('parseHTML', () => {
    it('parses the letter-spacing style', () => {
      const el = document.createElement('span');
      el.style.letterSpacing = '2px';

      const parseRule = parseRules[0];
      expect(parseRule?.tag).toBe('span[style*=letter-spacing]');
      const getAttrs = parseRule?.getAttrs as
        | ((dom: HTMLElement) => unknown)
        | undefined;
      expect(getAttrs?.(el)).toEqual({
        letterSpacing: '2px',
      });
    });

    it('parses missing values to null', () => {
      const el = document.createElement('span');
      const parseRule = parseRules[0];
      const getAttrs = parseRule?.getAttrs as
        | ((dom: HTMLElement) => unknown)
        | undefined;
      expect(getAttrs?.(el)).toEqual({
        letterSpacing: null,
      });
    });
  });

  describe('renderHTML', () => {
    it('emits a trailing semicolon on the letter-spacing style', () => {
      const mark = {
        attrs: { letterSpacing: '2px' },
      } as unknown as Mark;
      expect(renderHTML(mark)).toEqual([
        'span',
        { style: 'letter-spacing: 2px;' },
        0,
      ]);
    });

    it('omits the style attribute when letterSpacing is not set', () => {
      const mark = {
        attrs: { letterSpacing: null },
      } as unknown as Mark;
      expect(renderHTML(mark)).toEqual(['span', {}, 0]);
    });
  });

  describe('extension config', () => {
    it('is registered under the mark-letter-spacing mark name', () => {
      expect(LetterSpacingMark.name).toBe(MARK_LETTER_SPACING);
      expect(LetterSpacingMark.config.group).toBe('inline');
    });
  });
});
