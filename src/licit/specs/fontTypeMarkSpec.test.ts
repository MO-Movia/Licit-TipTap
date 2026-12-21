/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import type { Mark, ParseRule, DOMOutputSpec } from '@tiptap/pm/model';
import type { Attributes } from '@tiptap/core';
import FontTypeMark, {
  FONT_TYPE_NAMES,
  FontTypeMarkSpec,
} from './fontTypeMarkSpec';
import { MARK_FONT_TYPE } from '../../commands/MarkNames';

interface FontAttrs {
  name: string;
}

const parseRules =
  FontTypeMark.config.parseHTML?.call(FontTypeMark.config) ?? [];
const renderHTML = (mark: Mark): DOMOutputSpec =>
  FontTypeMark.config.renderHTML?.call(FontTypeMark.config, {
    mark,
    HTMLAttributes: {},
  }) as DOMOutputSpec;

describe('FontTypeMark', () => {
  describe('parseHTML', () => {
    function getFontRule(): ParseRule {
      const rule = parseRules.find((r) => r.tag === 'span[style*=font-family]');
      if (!rule) throw new Error('parseHTML rule for font-family not found');
      return rule as ParseRule;
    }

    it('should return Arial as default when both font and parent font are empty', () => {
      const rule = getFontRule();
      const spanEl = document.createElement('span');

      const getAttrs = rule.getAttrs as (domNode: HTMLElement) => FontAttrs;
      const result = getAttrs(spanEl);

      expect(result).toEqual({
        name: 'Arial',
      });
    });

    it('should return font name when provided directly in element', () => {
      const rule = getFontRule();
      const spanEl = document.createElement('span');
      spanEl.style.fontFamily = '"Times New Roman"';

      const getAttrs = rule.getAttrs as (domNode: HTMLElement) => FontAttrs;
      const result = getAttrs(spanEl);

      expect(result).toEqual({
        name: 'Times New Roman',
      });
    });

    it('should inherit font name from parent when element font is empty', () => {
      const rule = getFontRule();
      const parentEl = document.createElement('span');
      parentEl.style.fontFamily = '"Verdana"';
      const spanEl = document.createElement('span');
      parentEl.appendChild(spanEl);

      const getAttrs = rule.getAttrs as (domNode: HTMLElement) => FontAttrs;
      const result = getAttrs(spanEl);

      expect(result).toEqual({
        name: 'Verdana',
      });
    });

    it('should prefer the element font when element and parent fonts differ', () => {
      const rule = getFontRule();
      const parentEl = document.createElement('span');
      parentEl.style.fontFamily = '"Courier New"';

      const spanEl = document.createElement('span');
      spanEl.style.fontFamily = '"Arial"';
      parentEl.appendChild(spanEl);

      const getAttrs = rule.getAttrs as (domNode: HTMLElement) => FontAttrs;
      const result = getAttrs(spanEl);

      expect(result).toEqual({
        name: 'Arial',
      });
    });

    it('should clean up quotes in font-family names', () => {
      const rule = getFontRule();
      const spanEl = document.createElement('span');
      spanEl.style.fontFamily = "'Comic Sans MS'";

      const getAttrs = rule.getAttrs as (domNode: HTMLElement) => FontAttrs;
      const result = getAttrs(spanEl);

      expect(result.name).toBe('Comic Sans MS');
    });
  });

  describe('renderHTML', () => {
    it('should return correct DOM structure when name is provided', () => {
      const mark = { attrs: { name: 'Tahoma' } } as unknown as Mark;
      expect(renderHTML(mark)).toEqual([
        'span',
        { style: 'font-family: Tahoma' },
        0,
      ]);
    });

    it('should return correct DOM structure when name is empty', () => {
      const mark = { attrs: { name: '' } } as unknown as Mark;
      expect(renderHTML(mark)).toEqual([
        'span',
        { style: '' },
        0,
      ]);
    });
  });

  describe('FONT_TYPE_NAMES', () => {
    it('should contain predefined font names', () => {
      expect(FONT_TYPE_NAMES).toContain('Arial');
      expect(FONT_TYPE_NAMES).toContain('Times New Roman');
      expect(FONT_TYPE_NAMES).toContain('Verdana');
    });
  });

  describe('extension config', () => {
    it('is registered under the mark-font-type mark name', () => {
      expect(FontTypeMark.name).toBe(MARK_FONT_TYPE);
      expect(FontTypeMark.config.group).toBe('inline');
    });

    it('declares the name attribute default', () => {
      const attrs = FontTypeMark.config.addAttributes?.call(
        FontTypeMark.config
      ) as Attributes;
      expect(attrs?.name?.default).toBe('Arial');
    });
  });

  describe('FontTypeMarkSpec (raw ProseMirror spec)', () => {
    it('exposes the same parse rule and serializer for OrderedMap consumers', () => {
      expect(FontTypeMarkSpec.parseDOM?.[0]?.tag).toBe(
        'span[style*=font-family]'
      );
      const mark = { attrs: { name: 'Tahoma' } } as unknown as Mark;
      expect(FontTypeMarkSpec.toDOM?.(mark, false)).toEqual(renderHTML(mark));
    });
  });
});
