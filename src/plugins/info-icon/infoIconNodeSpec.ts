/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {DOMOutputSpec, Node, NodeSpec} from '@tiptap/pm/model';

export const InfoIconNodeSpec: NodeSpec = {
  group: 'inline',
  content: 'text*',
  inline: true,
  selectable: false,
  // added new attributes to this spec.
  attrs: {
    from: {default: null},
    to: {default: null},
    description: {default: null},
    infoIcon: {default: null},
  },
  toDOM,
  parseDOM: [
    {
      tag: 'infoicon',
      getAttrs,
    },
  ],
};

function getAttrs(dom: HTMLElement): Record<string, unknown> {
  const from = dom.getAttribute('from') || null;
  const to = dom.getAttribute('to') || null;

  const description = dom.getAttribute('description') || null;
  let infoIcon: unknown = dom.getAttribute('infoIcon') || null;
  if (infoIcon) {
    // A malformed `infoIcon` attribute used to throw out of getAttrs and
    // kill the whole HTML parse — fall back to a null attr instead.
    try {
      infoIcon = JSON.parse(infoIcon as string);
    } catch (_e) {
      infoIcon = null;
    }
  }
  return {
    from,
    to,
    description,
    infoIcon,
  };
}

function toDOM(node: Node): DOMOutputSpec {
  const {from, to, description, infoIcon} = node.attrs;
  const attrs = {
    from,
    to,
    description,
    infoIcon,
  };
  attrs.from = from;
  attrs.to = to;
  attrs.description = description;
  attrs.infoIcon = JSON.stringify(infoIcon);
  return ['infoicon', attrs, 0];
}
