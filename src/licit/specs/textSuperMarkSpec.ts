/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Mark } from '@tiptap/core';
import type { DOMOutputSpec } from '@tiptap/pm/model';
import { MARK_SUB, MARK_SUPER } from '../../commands/MarkNames';

function toDOM(): DOMOutputSpec {
  return ['sup', 0];
}

// TipTap Mark Definition
const TextSuperMark = Mark.create({
  name: MARK_SUPER,

  // Super and sub are mutually exclusive — toggling one removes the
  // other instead of stacking both marks on the same text.
  excludes: MARK_SUB,

  parseHTML() {
    return [
      {
        tag: 'sup',
      },
      {
        style: 'vertical-align',
        getAttrs: (value) => (value === 'sup' ? {} : null),
      },
    ];
  },

  renderHTML() {
    return toDOM();
  },
});

export default TextSuperMark;
