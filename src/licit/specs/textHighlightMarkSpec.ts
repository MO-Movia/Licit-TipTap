/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Mark } from '@tiptap/core';
import type { DOMOutputSpec, Node, Mark as PMMark } from '@tiptap/pm/model';
import { MARK_TEXT_HIGHLIGHT } from '../../commands/MarkNames';

import { isTransparent, toCSSColor } from '../toCSSColor';

function getAttrs(dom: HTMLElement): { highlightColor: string } {
  const { backgroundColor } = dom.style;
  const color = toCSSColor(backgroundColor);

  return {
    highlightColor: isTransparent(color) ? '' : color,
  };
}

function toDOM(node: PMMark | Node): DOMOutputSpec {
  const { highlightColor } = node.attrs;
  const attrs = { style: '' };

  if (highlightColor) {
    attrs.style = `background-color: ${highlightColor};`;
  }

  return ['span', attrs, 0];
}

// TipTap Mark Definition
const TextHighlightMark = Mark.create({
  name: MARK_TEXT_HIGHLIGHT,

  group: 'inline',

  addAttributes() {
    // Attribute values are parsed exclusively by the `parseHTML` rules'
    // `getAttrs`; `parseHTML: () => null` keeps TipTap from additionally
    // reading `getAttribute(<name>)`, which the legacy spec never did.
    return {
      highlightColor: { default: null, parseHTML: () => null },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'span[style*=background-color]',
        priority: 100,
        getAttrs,
      },
    ];
  },

  renderHTML({ mark }) {
    return toDOM(mark);
  },
});

export default TextHighlightMark;
