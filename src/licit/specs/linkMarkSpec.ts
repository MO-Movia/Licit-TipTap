/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Mark } from '@tiptap/core';
import type { Attrs, DOMOutputSpec, Mark as PMMark } from '@tiptap/pm/model';
import { MARK_LINK } from '../../commands/MarkNames';

function getAttrs(dom: HTMLElement): Attrs {
  const href = dom.getAttribute('href');
  const target = href?.startsWith('#') ? '' : 'blank';
  const selectionId = dom.getAttribute('selectionId') || '';
  return {
    href: dom.getAttribute('href'),
    title: dom.getAttribute('title'),
    target,
    selectionId,
  };
}

function toDOM(mark: PMMark): DOMOutputSpec {
  // `onclick="return false"` keeps links inert in serialized/read-only
  // HTML (e.g. exported or embedded documents) without mutating the
  // mark's attrs.
  return ['a', { ...mark.attrs, onclick: 'return false' }, 0];
}

// TipTap Mark Definition
const LinkMark = Mark.create({
  name: MARK_LINK,

  inclusive: false,

  addAttributes() {
    // Attribute values are parsed exclusively by the `parseHTML` rules'
    // `getAttrs`; `parseHTML: () => null` keeps TipTap from additionally
    // reading `getAttribute(<name>)`, which the legacy spec never did.
    return {
      href: { default: null, parseHTML: () => null },
      rel: {
        default: 'noopener noreferrer nofollow',
        parseHTML: () => null,
      },
      target: { default: 'blank', parseHTML: () => null },
      title: { default: null, parseHTML: () => null },
      selectionId: { default: null, parseHTML: () => null },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'a[href]',
        getAttrs,
      },
    ];
  },

  renderHTML({ mark }) {
    return toDOM(mark);
  },
});

export default LinkMark;
