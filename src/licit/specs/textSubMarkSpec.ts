/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Mark } from '@tiptap/core';
import type { DOMOutputSpec } from '@tiptap/pm/model';
import { MARK_SUB, MARK_SUPER } from '../../commands/MarkNames';

function toDOM(): DOMOutputSpec {
  return ['sub', 0];
}

// TipTap Mark Definition
const TextSubMark = Mark.create({
  name: MARK_SUB,

  // Super and sub are mutually exclusive — toggling one removes the
  // other instead of stacking both marks on the same text.
  excludes: MARK_SUPER,

  parseHTML() {
    return [
      {
        tag: 'sub',
        priority: 150,
      },
      {
        style: 'vertical-align',
        getAttrs: (value) => (value === 'sub' ? {} : null),
      },
    ];
  },

  renderHTML() {
    return toDOM();
  },
});

export default TextSubMark;
