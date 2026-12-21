/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Mark } from '@tiptap/core';
import type { DOMOutputSpec, Mark as PMMark } from '@tiptap/pm/model';

export const MARK_LETTER_SPACING = 'mark-letter-spacing';

function getAttrs(dom: HTMLElement): { letterSpacing: string | null } {
  return {
    letterSpacing: dom.style.letterSpacing || null,
  };
}

function toDOM(mark: PMMark): DOMOutputSpec {
  const { letterSpacing } = mark.attrs;
  const attrs: Record<string, unknown> = {};
  if (letterSpacing) {
    attrs.style = `letter-spacing: ${letterSpacing};`;
  }
  return ['span', attrs, 0];
}

// TipTap Mark Definition
const LetterSpacingMark = Mark.create({
  name: MARK_LETTER_SPACING,

  group: 'inline',

  addAttributes() {
    // Attribute values are parsed exclusively by the `parseHTML` rules'
    // `getAttrs`; `parseHTML: () => null` keeps TipTap from additionally
    // reading `getAttribute(<name>)`, which the legacy spec never did.
    return {
      letterSpacing: { default: null, parseHTML: () => null },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'span[style*=letter-spacing]',
        getAttrs,
      },
    ];
  },

  renderHTML({ mark }) {
    return toDOM(mark);
  },
});

export default LetterSpacingMark;
