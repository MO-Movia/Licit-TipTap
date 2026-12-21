/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Node } from '@tiptap/core';
import type { DOMOutputSpec, Node as PMNode } from '@tiptap/pm/model';

import { ATTRIBUTE_LIST_STYLE_TYPE } from './listItemNodeSpec';
import { BULLET_LIST, LIST_ITEM } from '../../commands/NodeNames';
import {
  AttrType,
  ATTRIBUTE_INDENT,
  MIN_INDENT_LEVEL,
} from './paragraphNodeSpec';

const AUTO_LIST_STYLE_TYPES = ['disc', 'square', 'circle'];

function getAttrs(dom: HTMLElement): AttrType {
  const listStyleType = dom.getAttribute(ATTRIBUTE_LIST_STYLE_TYPE) || null;

  const indent = dom.hasAttribute(ATTRIBUTE_INDENT)
    ? Number.parseInt(dom.getAttribute(ATTRIBUTE_INDENT), 10)
    : MIN_INDENT_LEVEL;
  return {
    indent,
    listStyleType,
  };
}

function toDOM(node: PMNode): DOMOutputSpec {
  const { indent, listStyleType } = node.attrs;
  const attrs = { type: '' };
  // [FS] IRAD-947 2020-05-26
  // Bullet list type changing fix
  attrs[ATTRIBUTE_INDENT] = indent;
  if (listStyleType) {
    attrs[ATTRIBUTE_LIST_STYLE_TYPE] = listStyleType;
  }

  let htmlListStyleType = listStyleType;

  if (!htmlListStyleType || htmlListStyleType === 'disc') {
    htmlListStyleType =
      AUTO_LIST_STYLE_TYPES[indent % AUTO_LIST_STYLE_TYPES.length];
  }

  attrs.type = htmlListStyleType;
  return ['ul', attrs, 0];
}

// TipTap Node Definition
const BulletListNode = Node.create({
  name: BULLET_LIST,

  group: 'block',

  content: LIST_ITEM + '+',

  addAttributes() {
    // Attribute values are parsed exclusively by the `parseHTML` rules'
    // `getAttrs`; `parseHTML: () => null` keeps TipTap from additionally
    // reading `getAttribute(<name>)`, which the legacy spec never did.
    return {
      id: { default: null, parseHTML: () => null },
      indent: { default: 0, parseHTML: () => null },
      listStyleType: { default: null, parseHTML: () => null },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'ul',
        getAttrs,
      },
    ];
  },

  renderHTML({ node }) {
    return toDOM(node);
  },
});

export default BulletListNode;
