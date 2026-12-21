/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { ATTRIBUTE_INDENT, MIN_INDENT_LEVEL } from './paragraphNodeSpec';
import BulletListNode from './bulletListNodeSpec';
import { ATTRIBUTE_LIST_STYLE_TYPE } from './listItemNodeSpec';
import { BULLET_LIST } from '../../commands/NodeNames';
import type { Node as ProseMirrorNode, DOMOutputSpec } from '@tiptap/pm/model';
import type { Attributes } from '@tiptap/core';

interface MockNode extends Partial<ProseMirrorNode> {
  attrs: {
    indent: number;
    listStyleType: string;
  };
}

const parseDOM =
  BulletListNode.config.parseHTML?.call(BulletListNode.config) ?? [];
const renderHTML = (node: ProseMirrorNode): DOMOutputSpec =>
  BulletListNode.config.renderHTML?.call(BulletListNode.config, {
    node,
    HTMLAttributes: {},
  }) as DOMOutputSpec;

describe('BulletListNode', () => {
  describe('parseHTML', () => {
    it('should return correct attributes from ul element', () => {
      const dom = document.createElement('ul');
      dom.setAttribute(ATTRIBUTE_LIST_STYLE_TYPE, 'circle');
      dom.setAttribute(ATTRIBUTE_INDENT, '2');

      expect(parseDOM[0].getAttrs(dom)).toEqual({
        indent: 2,
        listStyleType: 'circle',
      });
    });

    it('should return default attributes when attributes are missing', () => {
      const dom = document.createElement('ul');
      expect(parseDOM[0].getAttrs(dom)).toEqual({
        indent: MIN_INDENT_LEVEL,
        listStyleType: null,
      });
    });
  });

  describe('renderHTML', () => {
    it('should return correct DOM structure with attributes', () => {
      const node: MockNode = {
        attrs: { indent: 1, listStyleType: 'square' },
      };

      expect(renderHTML(node as ProseMirrorNode)).toEqual([
        'ul',
        {
          type: 'square',
          [ATTRIBUTE_INDENT]: 1,
          [ATTRIBUTE_LIST_STYLE_TYPE]: 'square',
        },
        0,
      ]);
    });

    it('should return correct DOM structure with default values', () => {
      const node: MockNode = {
        attrs: { indent: 0, listStyleType: null },
      };

      expect(renderHTML(node as ProseMirrorNode)).toEqual([
        'ul',
        { type: 'disc', [ATTRIBUTE_INDENT]: 0 },
        0,
      ]);
    });
  });

  describe('extension config', () => {
    it('is registered under the bullet_list node name', () => {
      expect(BulletListNode.name).toBe(BULLET_LIST);
      expect(BulletListNode.config.group).toBe('block');
      expect(BulletListNode.config.content).toBe('list_item+');
    });

    it('declares the legacy attribute defaults', () => {
      const attrs = BulletListNode.config.addAttributes?.call(
        BulletListNode.config
      ) as Attributes;
      expect(attrs?.id?.default).toBeNull();
      expect(attrs?.indent?.default).toBe(0);
      expect(attrs?.listStyleType?.default).toBeNull();
    });
  });
});
