/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import LinkMark from './linkMarkSpec';
import { MARK_LINK } from '../../commands/MarkNames';
import type { Attrs, Mark, DOMOutputSpec } from '@tiptap/pm/model';

const parseRules = LinkMark.config.parseHTML?.call(LinkMark.config) ?? [];
const renderHTML = (mark: Mark): DOMOutputSpec =>
  LinkMark.config.renderHTML?.call(LinkMark.config, {
    mark,
    HTMLAttributes: {},
  }) as DOMOutputSpec;

describe('LinkMark', () => {
  describe('Structure and Defaults', () => {
    it('should have the correct default attributes', () => {
      const attrs = LinkMark.config.addAttributes?.call(LinkMark.config);
      expect(attrs?.href?.default).toBeNull();
      expect(attrs?.rel?.default).toBe('noopener noreferrer nofollow');
      expect(attrs?.selectionId?.default).toBeNull();
      expect(attrs?.target?.default).toBe('blank');
      expect(attrs?.title?.default).toBeNull();
    });

    it('should be non-inclusive', () => {
      expect(LinkMark.config.inclusive).toBe(false);
    });

    it('is registered under the link mark name', () => {
      expect(LinkMark.name).toBe(MARK_LINK);
    });
  });

  describe('parseHTML', () => {
    it('should extract href, title, target, and selectionId correctly for normal links', () => {
      const mockElement = document.createElement('a');
      mockElement.setAttribute('href', 'https://example.com');
      mockElement.setAttribute('title', 'Example');
      mockElement.setAttribute('selectionId', 'sel-123');

      const rule = parseRules.find((r) => r.tag === 'a[href]');
      expect(rule).toBeTruthy();

      // Explicitly cast getAttrs to a version that expects HTMLElement
      const getAttrs = rule?.getAttrs as
        | ((dom: HTMLElement) => Attrs)
        | undefined;

      expect(getAttrs).toBeDefined();
      const attrs = getAttrs(mockElement);

      expect(attrs).toEqual({
        href: 'https://example.com',
        title: 'Example',
        target: 'blank',
        selectionId: 'sel-123',
      });
    });

    it('should set target to empty string when href starts with #', () => {
      const mockElement = document.createElement('a');
      mockElement.setAttribute('href', '#internal');
      mockElement.setAttribute('title', 'Internal link');

      const rule = parseRules.find((r) => r.tag === 'a[href]');
      expect(rule).toBeTruthy();

      const getAttrs = rule?.getAttrs as
        | ((dom: HTMLElement) => Attrs)
        | undefined;
      expect(getAttrs).toBeDefined();

      const attrs = getAttrs(mockElement);

      expect(attrs).toEqual({
        href: '#internal',
        title: 'Internal link',
        target: '',
        selectionId: '',
      });
    });
  });

  describe('renderHTML', () => {
    it('should return correct DOM structure with href and title attributes', () => {
      const mockMark = {
        attrs: {
          href: 'https://example.com',
          title: 'Example Link',
        },
      } as unknown as Mark;

      const result = renderHTML(mockMark);
      expect(result).toEqual([
        'a',
        {
          href: 'https://example.com',
          title: 'Example Link',
          onclick: 'return false',
        },
        0,
      ]);
      // The mark's own attrs must not be mutated.
      expect(mockMark.attrs).toEqual({
        href: 'https://example.com',
        title: 'Example Link',
      });
    });

    it('should return correct DOM structure even if attributes are empty', () => {
      const mockMark = { attrs: {} } as unknown as Mark;

      const result = renderHTML(mockMark);
      expect(result).toEqual(['a', { onclick: 'return false' }, 0]);
    });
  });
});
