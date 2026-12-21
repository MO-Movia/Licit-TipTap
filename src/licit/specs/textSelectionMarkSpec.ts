/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Mark } from '@tiptap/core';
import { MARK_TEXT_SELECTION } from '../../commands/MarkNames';

// TipTap Mark Definition
const TextSelectionMark = Mark.create({
  name: MARK_TEXT_SELECTION,

  group: 'inline',

  addAttributes() {
    // Attribute values are parsed exclusively by the `parseHTML` rules'
    // `getAttrs`; `parseHTML: () => null` keeps TipTap from additionally
    // reading `getAttribute(<name>)`, which the legacy spec never did.
    return {
      id: { default: '', parseHTML: () => null },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'ltt-text-selection',
      },
    ];
  },

  renderHTML() {
    return ['ltt-text-selection', { class: 'ltt-text-selection' }, 0];
  },
});

export default TextSelectionMark;
