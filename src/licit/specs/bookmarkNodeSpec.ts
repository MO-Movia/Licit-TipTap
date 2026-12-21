/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Node } from '@tiptap/core';
import type { DOMOutputSpec, Node as PMNode } from '@tiptap/pm/model';
import { BOOKMARK } from '../../commands/NodeNames';

export const ATTRIBUTE_BOOKMARK_ID = 'data-bookmark-id';
export const ATTRIBUTE_BOOKMARK_VISIBLE = 'data-bookmark-visible';

function getAttrs(dom: HTMLElement): {
  id: string | null;
  visible: boolean;
} {
  const id = dom.getAttribute(ATTRIBUTE_BOOKMARK_ID);
  const visible = dom.getAttribute(ATTRIBUTE_BOOKMARK_VISIBLE) === 'true';
  return {
    id,
    visible,
  };
}

function toDOM(node: PMNode): DOMOutputSpec {
  const { id, visible } = node.attrs;
  const attrs = id
    ? {
        [ATTRIBUTE_BOOKMARK_ID]: id,
        [ATTRIBUTE_BOOKMARK_VISIBLE]: visible,
        id,
      }
    : {};
  return ['a', attrs];
}

// TipTap Node Definition
const BookmarkNode = Node.create({
  name: BOOKMARK,

  inline: true,

  group: 'inline',

  draggable: true,

  addAttributes() {
    // Attribute values are parsed exclusively by the `parseHTML` rules'
    // `getAttrs`; `parseHTML: () => null` keeps TipTap from additionally
    // reading `getAttribute(<name>)`, which the legacy spec never did.
    return {
      id: { default: null, parseHTML: () => null },
      visible: { default: null, parseHTML: () => null },
    };
  },

  parseHTML() {
    return [{ tag: `a[${ATTRIBUTE_BOOKMARK_ID}]`, getAttrs }];
  },

  renderHTML({ node }) {
    return toDOM(node);
  },
});

export default BookmarkNode;
