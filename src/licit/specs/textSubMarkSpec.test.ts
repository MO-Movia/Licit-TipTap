/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import TextSubMark from './textSubMarkSpec';
import { MARK_SUB } from '../../commands/MarkNames';
import type { Mark, DOMOutputSpec } from '@tiptap/pm/model';

const parseRules = TextSubMark.config.parseHTML?.call(TextSubMark.config) ?? [];
const renderHTML = (mark: Mark): DOMOutputSpec =>
  TextSubMark.config.renderHTML?.call(TextSubMark.config, {
    mark,
    HTMLAttributes: {},
  }) as DOMOutputSpec;

describe('TextSubMark', () => {
  describe('parseHTML', () => {
    it('has a tag rule for <sub>', () => {
      const rule = parseRules.find((r) => 'tag' in r && r.tag === 'sub');
      expect(rule).toBeTruthy();
      expect(rule?.priority).toBe(150);
    });

    it('should match when style is "vertical-align: sub"', () => {
      const rule = parseRules.find(
        (r) => 'style' in r && r.style === 'vertical-align'
      );
      expect(rule).toBeTruthy();

      const result = rule.getAttrs('sub');
      expect(result).toEqual({});
    });

    it('should return null when style is not "sub"', () => {
      const rule = parseRules.find(
        (r) => 'style' in r && r.style === 'vertical-align'
      );
      expect(rule).toBeTruthy();

      const result = rule.getAttrs('baseline');
      expect(result).toBeNull();
    });
  });

  describe('renderHTML', () => {
    it('should return a bare <sub> element', () => {
      const mockMark = {
        attrs: {},
      } as unknown as Mark;

      const result = renderHTML(mockMark);
      expect(result).toEqual(['sub', 0]);
    });
  });

  describe('extension config', () => {
    it('is registered under the sub mark name with priority-150 sub rule', () => {
      expect(TextSubMark.name).toBe(MARK_SUB);
      const rule = parseRules.find((r) => 'tag' in r && r.tag === 'sub');
      expect(rule?.priority).toBe(150);
    });
  });
});
