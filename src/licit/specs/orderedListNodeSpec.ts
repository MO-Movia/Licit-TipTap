/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Node } from '@tiptap/core';
import type { DOMOutputSpec, Node as PMNode } from '@tiptap/pm/model';

import { ATTRIBUTE_LIST_STYLE_TYPE } from './listItemNodeSpec';
import { LIST_ITEM, ORDERED_LIST } from '../../commands/NodeNames';
import {
  ATTRIBUTE_INDENT,
  MIN_INDENT_LEVEL,
} from './paragraphNodeSpec';

export const ATTRIBUTE_COUNTER_RESET = 'data-counter-reset';
export const ATTRIBUTE_FOLLOWING = 'data-following';
type Attrstype = {
  counterReset: string;
  following: string;
  indent: number;
  listStyleType: string;
  name: string;
  start: number;
  type: string;
};
const AUTO_LIST_STYLE_TYPES = ['decimal', 'lower-alpha', 'lower-roman'];

function getAttrs(dom: HTMLElement): Attrstype {
  const listStyleType = dom.getAttribute(ATTRIBUTE_LIST_STYLE_TYPE);
  const counterReset = dom.getAttribute(ATTRIBUTE_COUNTER_RESET) || undefined;

  const start = dom.hasAttribute('start')
    ? Number.parseInt(dom.getAttribute('start'), 10)
    : 1;

  const indent = dom.hasAttribute(ATTRIBUTE_INDENT)
    ? Number.parseInt(dom.getAttribute(ATTRIBUTE_INDENT), 10)
    : MIN_INDENT_LEVEL;

  const name = dom.getAttribute('name') || undefined;

  const following = dom.getAttribute(ATTRIBUTE_FOLLOWING) || undefined;
  const type = dom.getAttribute('type') || undefined;

  return {
    counterReset,
    following,
    indent,
    listStyleType,
    name,
    start,
    type,
  };
}

function toDOM(node: PMNode): DOMOutputSpec {
  const {
    start,
    indent,
    listStyleType,
    counterReset,
    following,
    name,
    type,
  } = node.attrs;
  const attrs = {
    [ATTRIBUTE_INDENT]: indent,
  };

  if (counterReset === 'none') {
    attrs[ATTRIBUTE_COUNTER_RESET] = counterReset;
  }

  if (following) {
    attrs[ATTRIBUTE_FOLLOWING] = following;
  }

  if (listStyleType) {
    attrs[ATTRIBUTE_LIST_STYLE_TYPE] = listStyleType;
  }

  if (start !== 1) {
    attrs['start'] = start;
  }

  if (name) {
    attrs['name'] = name;
  }
  let htmlListStyleType = listStyleType;

  if (!htmlListStyleType || htmlListStyleType === 'decimal') {
    htmlListStyleType =
      AUTO_LIST_STYLE_TYPES[indent % AUTO_LIST_STYLE_TYPES.length];
  }

  const cssCounterName = `ltt-counter-${indent}`;
  const counterIsLinked = counterReset === 'none' || !!following;

  attrs['style'] = buildStyleClassEx(
    cssCounterName,
    counterIsLinked,
    htmlListStyleType,
    start
  );
  attrs['type'] = type;

  return ['ol', attrs, 0];
}

function buildStyleClassEx(
  cssCounterName: string,
  following: boolean,
  htmlListStyleType: string,
  start: number
): string {
  return (
    `--ltt-counter-name: ${cssCounterName};` +
    `--ltt-counter-reset: ${following ? 'none' : start - 1};` +
    `--ltt-list-style-type: ${htmlListStyleType}`
  );
}

// TipTap Node Definition
const OrderedListNode = Node.create({
  name: ORDERED_LIST,

  group: 'block',

  content: LIST_ITEM + '+',

  addAttributes() {
    // Attribute values are parsed exclusively by the `parseHTML` rules'
    // `getAttrs`; `parseHTML: () => null` keeps TipTap from additionally
    // reading `getAttribute(<name>)`, which the legacy spec never did.
    return {
      id: { default: null, parseHTML: () => null },
      counterReset: { default: null, parseHTML: () => null },
      indent: { default: MIN_INDENT_LEVEL, parseHTML: () => null },
      following: { default: null, parseHTML: () => null },
      listStyleType: { default: null, parseHTML: () => null },
      name: { default: null, parseHTML: () => null },
      start: { default: 1, parseHTML: () => null },
      type: { default: 'decimal', parseHTML: () => null },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'ol',
        getAttrs,
      },
    ];
  },

  renderHTML({ node }) {
    return toDOM(node);
  },
});

export default OrderedListNode;
