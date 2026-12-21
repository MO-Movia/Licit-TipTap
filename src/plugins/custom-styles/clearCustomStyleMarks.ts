/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Schema } from '@tiptap/pm/model';
import { Transform } from '@tiptap/pm/transform';
import { setTextAlign, setTextLineSpacing } from '../../commands';
import { setParagraphSpacing } from './ParagraphSpacingCommand';

// [FS] IRAD-1053 2020-11-13
// Issue fix: Line spacing and paragraph spacing not removed when select Remove style.
export function removeTextAlignAndLineSpacing(
  tr: Transform,
  schema: Schema
): Transform {
  tr = setTextAlign(tr, schema, null);
  // to remove the applied line spacing
  tr = setTextLineSpacing(tr, schema, null);
  // to remove the paragraph spacing after format
  tr = setParagraphSpacing(tr, schema, '0', true);
  // to remove the paragraph spacing before format
  tr = setParagraphSpacing(tr, schema, '0', false);
  return tr;
}
