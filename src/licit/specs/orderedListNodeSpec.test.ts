/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { ATTRIBUTE_LIST_STYLE_TYPE } from './listItemNodeSpec';
import OrderedListNode, {
  ATTRIBUTE_COUNTER_RESET,
  ATTRIBUTE_FOLLOWING,
} from './orderedListNodeSpec';
import { ATTRIBUTE_INDENT, MIN_INDENT_LEVEL } from './paragraphNodeSpec';
import { ORDERED_LIST } from '../../commands/NodeNames';
import type { Node, DOMOutputSpec } from '@tiptap/pm/model';

type DOMSpecTuple = [
  tag: string,
  attrs: Record<string, string>,
  content: number,
];

const parseDOM =
  OrderedListNode.config.parseHTML?.call(OrderedListNode.config) ?? [];
const renderHTML = (node: Node): DOMOutputSpec =>
  OrderedListNode.config.renderHTML?.call(OrderedListNode.config, {
    node,
    HTMLAttributes: {},
  }) as DOMOutputSpec;

describe('OrderedListNode', () => {
  describe('parseHTML', () => {
    it('should correctly parse attributes from an <ol> element', () => {
      const mockOlElement = {
        getAttribute: vi.fn((attr) => {
          const attrs = {
            [ATTRIBUTE_LIST_STYLE_TYPE]: 'decimal',
            [ATTRIBUTE_COUNTER_RESET]: 'none',
            [ATTRIBUTE_INDENT]: '2',
            start: '5',
            name: 'myList',
            [ATTRIBUTE_FOLLOWING]: 'true',
            type: 'x.x.x',
          };
          return attrs[attr] as string;
        }),
        hasAttribute: vi.fn((attr) => {
          const attrs = [
            ATTRIBUTE_LIST_STYLE_TYPE,
            ATTRIBUTE_COUNTER_RESET,
            ATTRIBUTE_INDENT,
            'start',
            'name',
            ATTRIBUTE_FOLLOWING,
            'type',
          ];
          return attrs.includes(attr); // Returns true if the attribute is one of the known attributes
        }),
      } as unknown as HTMLElement;

      const result = parseDOM[0].getAttrs(mockOlElement);

      expect(result).toEqual({
        counterReset: 'none',
        following: 'true',
        indent: 2,
        listStyleType: 'decimal',
        name: 'myList',
        start: 5,
        type: 'x.x.x',
      });
    });

    it('should handle missing optional attributes correctly', () => {
      const mockOlElement = {
        getAttribute: vi.fn((attr) => {
          const attrs = {
            [ATTRIBUTE_LIST_STYLE_TYPE]: 'lower-roman',
            start: '1',
            // Simulate missing optional attributes
          };
          return attrs[attr] as string;
        }),
        hasAttribute: vi.fn((attr) => {
          const attrs = ['start', ATTRIBUTE_LIST_STYLE_TYPE];
          return attrs.includes(attr); // Only returns true for the provided attributes
        }),
      } as unknown as HTMLElement;

      const result = parseDOM[0].getAttrs(mockOlElement);

      expect(result).toEqual({
        counterReset: undefined,
        following: undefined,
        indent: MIN_INDENT_LEVEL,
        listStyleType: 'lower-roman',
        name: undefined,
        start: 1,
        type: undefined,
      });
    });
  });

  describe('renderHTML', () => {
    it('should generate correct DOM output with all attributes', () => {
      const mockNode = {
        attrs: {
          counterReset: 'none',
          following: 'true',
          indent: 2,
          listStyleType: 'decimal',
          name: 'myList',
          start: 5,
          type: 'x.x.x',
          styleName: 'None',
        },
      } as unknown as Node;

      const result = renderHTML(mockNode);

      expect(result).toEqual([
        'ol',
        {
          [ATTRIBUTE_INDENT]: 2,
          [ATTRIBUTE_COUNTER_RESET]: 'none',
          [ATTRIBUTE_FOLLOWING]: 'true',
          [ATTRIBUTE_LIST_STYLE_TYPE]: 'decimal',
          start: 5,
          name: 'myList',
          type: 'x.x.x',
          style: expect.any(String), // Expect the style to be a string but we don't check the exact content here
        },
        0,
      ]);
    });

    it('should generate correct DOM output when listStyleType is not provided', () => {
      const mockNode = {
        attrs: {
          counterReset: 'none',
          following: 'true',
          indent: 2,
          listStyleType: undefined, // Simulating a missing listStyleType
          name: 'myList',
          start: 5,
          type: 'x.x.x',
          styleName: 'None',
        },
      } as unknown as Node;

      const result = renderHTML(mockNode);

      expect(result).toEqual([
        'ol',
        {
          [ATTRIBUTE_INDENT]: 2,
          [ATTRIBUTE_COUNTER_RESET]: 'none',
          [ATTRIBUTE_FOLLOWING]: 'true',
          [ATTRIBUTE_LIST_STYLE_TYPE]: undefined,
          start: 5,
          name: 'myList',
          type: 'x.x.x',
          style: expect.any(String), // The style should still be generated, even if listStyleType is undefined
        },
        0,
      ]);
    });
  });

  it('should generate correct counter reset styles', () => {
    const node = {
      attrs: { indent: 2, start: 3 },
    } as unknown as Node;

    const result = renderHTML(node) as DOMSpecTuple;
    const attrs = result[1];

    expect(attrs.style).toContain('--ltt-counter-name: ltt-counter-2;');
    expect(attrs.style).toContain(
      '--ltt-counter-name: ltt-counter-2;--ltt-counter-reset: 2;--ltt-list-style-type: lower-roman'
    );
  });

  describe('extension config', () => {
    it('is registered under the ordered_list node name', () => {
      expect(OrderedListNode.name).toBe(ORDERED_LIST);
      expect(OrderedListNode.config.group).toBe('block');
      expect(OrderedListNode.config.content).toBe('list_item+');
    });

    it('declares the legacy attribute defaults', () => {
      const attrs = OrderedListNode.config.addAttributes?.call(
        OrderedListNode.config
      );
      expect(attrs?.id?.default).toBeNull();
      expect(attrs?.counterReset?.default).toBeNull();
      expect(attrs?.indent?.default).toBe(MIN_INDENT_LEVEL);
      expect(attrs?.following?.default).toBeNull();
      expect(attrs?.listStyleType?.default).toBeNull();
      expect(attrs?.name?.default).toBeNull();
      expect(attrs?.start?.default).toBe(1);
      expect(attrs?.type?.default).toBe('decimal');
    });
  });
});
