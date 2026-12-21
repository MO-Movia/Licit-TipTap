/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Node } from '@tiptap/core';
import type { DOMOutputSpec, Node as PMNode } from '@tiptap/pm/model';
import { LIST_ITEM } from '../../commands/NodeNames';
import { AttrType } from './paragraphNodeSpec';

export const ATTRIBUTE_LIST_STYLE_TYPE = 'data-list-style-type';

const ALIGN_PATTERN = /(left|right|center|justify)/;

function getAttrs(dom: HTMLElement): AttrType {
  const attrs: AttrType = {};
  const { textAlign } = dom.style;
  let align = dom.dataset.align || textAlign || '';
  align = ALIGN_PATTERN.test(align) ? align : null;

  if (align) {
    attrs.align = align;
  }
  return attrs;
}

function toDOM(node: PMNode): DOMOutputSpec {
  // NOTE:
  // This method only defines the minimum HTML attributes needed when the node
  // is serialized to HTML string. Usually this is called when user copies
  // the node to clipboard.
  // The actual DOM rendering logic is defined at `src/ui/ListItemNodeView.js`.
  const attrs = {};
  const { align } = node.attrs;
  if (align) {
    attrs['data-align'] = align;
  }
  return ['li', attrs, 0];
}

// TipTap Node Definition
const ListItemNode = Node.create({
  name: LIST_ITEM,

  // NOTE:
  // This spec does not support nested lists (e.g. `'paragraph block*'`)
  // as content because of the complexity of dealing with indentation
  // (context: https://github.com/ProseMirror/prosemirror/issues/92).
  // content: '(bullet_list|paragraph)+',
  content: 'paragraph block*',

  addAttributes() {
    // Attribute values are parsed exclusively by the `parseHTML` rules'
    // `getAttrs`; `parseHTML: () => null` keeps TipTap from additionally
    // reading `getAttribute(<name>)`, which the legacy spec never did.
    return {
      align: { default: null, parseHTML: () => null },
    };
  },

  parseHTML() {
    return [{ tag: 'li', getAttrs }];
  },

  renderHTML({ node }) {
    return toDOM(node);
  },
});

export default ListItemNode;
