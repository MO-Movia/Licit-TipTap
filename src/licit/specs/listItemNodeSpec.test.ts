/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import ListItemNode from './listItemNodeSpec';
import { LIST_ITEM } from '../../commands/NodeNames';
import type { Node as ProseMirrorNode, DOMOutputSpec } from '@tiptap/pm/model';
import type { Attributes } from '@tiptap/core';

interface MockNode extends Partial<ProseMirrorNode> {
  attrs: {
    align: string;
  };
}

const parseDOM = ListItemNode.config.parseHTML?.call(ListItemNode.config) ?? [];
const renderHTML = (node: ProseMirrorNode): DOMOutputSpec =>
  ListItemNode.config.renderHTML?.call(ListItemNode.config, {
    node,
    HTMLAttributes: {},
  }) as DOMOutputSpec;

describe('ListItemNode', () => {
  describe('parseHTML', () => {
    it('should return correct attributes from li element with data-align', () => {
      const dom = document.createElement('li');
      dom.setAttribute('data-align', 'center');
      expect(parseDOM[0].getAttrs(dom)).toEqual({
        align: 'center',
      });
    });

    it('should return empty object for invalid align values', () => {
      const dom = document.createElement('li');
      dom.setAttribute('data-align', 'invalid');
      expect(parseDOM[0].getAttrs(dom)).toEqual({});
    });

    it('should return correct attributes from li element with style textAlign', () => {
      const dom = document.createElement('li');
      dom.style.textAlign = 'right';
      expect(parseDOM[0].getAttrs(dom)).toEqual({
        align: 'right',
      });
    });

    it('should prioritize data-align over style textAlign', () => {
      const dom = document.createElement('li');
      dom.setAttribute('data-align', 'center');
      dom.style.textAlign = 'right';
      expect(parseDOM[0].getAttrs(dom)).toEqual({
        align: 'center',
      });
    });

    it('should return empty object when no align is specified', () => {
      const dom = document.createElement('li');
      expect(parseDOM[0].getAttrs(dom)).toEqual({});
    });
  });

  describe('renderHTML', () => {
    it('should return correct DOM structure with attributes', () => {
      const node: MockNode = { attrs: { align: 'right' } };
      expect(renderHTML(node as ProseMirrorNode)).toEqual([
        'li',
        { 'data-align': 'right' },
        0,
      ]);
    });

    it('should return correct DOM structure without attributes', () => {
      const node: MockNode = { attrs: { align: null } };
      expect(renderHTML(node as ProseMirrorNode)).toEqual(['li', {}, 0]);
    });
  });

  describe('extension config', () => {
    it('is registered under the list_item node name', () => {
      expect(ListItemNode.name).toBe(LIST_ITEM);
      expect(ListItemNode.config.content).toBe('paragraph block*');
    });

    it('declares the legacy attribute defaults', () => {
      const attrs = ListItemNode.config.addAttributes?.call(
        ListItemNode.config
      ) as Attributes;
      expect(attrs?.align?.default).toBeNull();
    });
  });
});
