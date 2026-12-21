/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Mark } from '@tiptap/core';
import type { DOMOutputSpec } from '@tiptap/pm/model';
import { MARK_NO_BREAK } from '../../commands/MarkNames';

const NO_WRAP_DOM: DOMOutputSpec = ['nobr', 0];

// TipTap Mark Definition
const TextNoWrapMark = Mark.create({
  name: MARK_NO_BREAK,

  parseHTML() {
    return [{ tag: 'nobr' }];
  },

  renderHTML() {
    return NO_WRAP_DOM;
  },
});

export default TextNoWrapMark;
