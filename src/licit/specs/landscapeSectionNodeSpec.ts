/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Node } from '@tiptap/core';
import type { DOMOutputSpec, NodeSpec } from '@tiptap/pm/model';

const LANDSCAPE_SECTION = 'landscape_section';

function getAttrs(dom: HTMLElement): { class: string | null } {
  return {
    class: dom.getAttribute('class'),
  };
}

function toDOM(node): DOMOutputSpec {
  return ['section', node.attrs, 0];
}

/**
 * Raw ProseMirror {@link NodeSpec} kept for OrderedMap-based consumers
 * (e.g. legacy test schemas) that cannot consume a TipTap extension. The
 * TipTap extension below delegates to this spec so both registration
 * paths stay byte-for-byte identical.
 */
export const LandscapeSectionNodeSpec: NodeSpec = {
  attrs: {
    class: { default: 'section-landscape' },
  },
  content: 'block+',
  group: 'block',
  defining: true,
  isolating: true,
  parseDOM: [
    {
      tag: 'section.section-landscape',
      getAttrs,
    },
  ],
  toDOM,
};

// TipTap Node Definition
const LandscapeSectionNode = Node.create({
  name: LANDSCAPE_SECTION,

  content: LandscapeSectionNodeSpec.content,

  group: LandscapeSectionNodeSpec.group,

  defining: LandscapeSectionNodeSpec.defining,

  isolating: LandscapeSectionNodeSpec.isolating,

  addAttributes() {
    // Attribute values are parsed exclusively by the `parseHTML` rules'
    // `getAttrs`; `parseHTML: () => null` keeps TipTap from additionally
    // reading `getAttribute(<name>)`, which the legacy spec never did.
    return {
      class: { default: 'section-landscape', parseHTML: () => null },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'section.section-landscape',
        getAttrs,
      },
    ];
  },

  renderHTML({ node }) {
    return toDOM(node);
  },
});

export default LandscapeSectionNode;
