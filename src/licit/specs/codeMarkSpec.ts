/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Mark } from '@tiptap/core';
import type { DOMOutputSpec } from '@tiptap/pm/model';
import { MARK_CODE } from '../../commands/MarkNames';

const CODE_DOM: DOMOutputSpec = ['code', 0];

// TipTap Mark Definition
const CodeMark = Mark.create({
  name: MARK_CODE,

  parseHTML() {
    return [{ tag: 'code' }];
  },

  renderHTML() {
    return CODE_DOM;
  },
});

export default CodeMark;
