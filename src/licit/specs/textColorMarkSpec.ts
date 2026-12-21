/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Mark } from '@tiptap/core';
import type { DOMOutputSpec, Node, Mark as PMMark } from '@tiptap/pm/model';
import { MARK_TEXT_COLOR } from '../../commands/MarkNames';

import { toCSSColor } from '../toCSSColor';

function getAttrs(dom: HTMLElement): { color: string } {
  const { color } = dom.style;
  return { color: toCSSColor(color) };
}

function toDOM(node: PMMark | Node): DOMOutputSpec {
  const { color } = node.attrs;
  const attrs = { style: '' };
  if (color) {
    attrs.style = `color: ${color};`;
  }
  return ['span', attrs, 0];
}

// TipTap Mark Definition
const TextColorMark = Mark.create({
  name: MARK_TEXT_COLOR,

  group: 'inline',

  addAttributes() {
    // Attribute values are parsed exclusively by the `parseHTML` rules'
    // `getAttrs`; `parseHTML: () => null` keeps TipTap from additionally
    // reading `getAttribute(<name>)`, which the legacy spec never did.
    return {
      color: { default: null, parseHTML: () => null },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'span[style*=color]',
        getAttrs,
      },
    ];
  },

  renderHTML({ mark }) {
    return toDOM(mark);
  },
});

export default TextColorMark;
