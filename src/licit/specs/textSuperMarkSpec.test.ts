/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import TextSuperMark from './textSuperMarkSpec';
import { MARK_SUPER } from '../../commands/MarkNames';
import type { Mark, DOMOutputSpec } from '@tiptap/pm/model';

const parseRules =
  TextSuperMark.config.parseHTML?.call(TextSuperMark.config) ?? [];
const renderHTML = (mark: Mark): DOMOutputSpec =>
  TextSuperMark.config.renderHTML?.call(TextSuperMark.config, {
    mark,
    HTMLAttributes: {},
  }) as DOMOutputSpec;

describe('TextSuperMark', () => {
  describe('parseHTML', () => {
    it('has a tag rule for <sup>', () => {
      const rule = parseRules.find((r) => (r as { tag?: string }).tag === 'sup');
      expect(rule).toBeDefined();
    });

    it('should handle vertical-align style rule for sup', () => {
      const rule = parseRules.find(
        (
          r
        ): r is {
          style: string;
          getAttrs: (value: string) => Record<string, never> | null;
        } => (r as { style?: string }).style === 'vertical-align'
      );

      expect(rule).toBeDefined();

      const attrsSup = rule.getAttrs('sup');
      expect(attrsSup).toEqual({});

      const attrsOther = rule.getAttrs('baseline');
      expect(attrsOther).toBeNull();
    });
  });

  describe('renderHTML', () => {
    it('should return a bare <sup> element', () => {
      const mockMark = {
        attrs: {},
      } as unknown as Mark;

      const result = renderHTML(mockMark);
      expect(result).toEqual(['sup', 0]);
    });
  });

  describe('extension config', () => {
    it('is registered under the super mark name', () => {
      expect(TextSuperMark.name).toBe(MARK_SUPER);
    });
  });
});
