/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import CodeMark from './specs/codeMarkSpec';
import FontSizeMark from './specs/fontSizeMarkSpec';
import FontTypeMark from './specs/fontTypeMarkSpec';
import LinkMark from './specs/linkMarkSpec';
import TextColorMark from './specs/textColorMarkSpec';
import TextHighlightMark from './specs/textHighlightMarkSpec';
import TextNoWrapMark from './specs/textNoWrapMarkSpec';
import TextSelectionMark from './specs/textSelectionMarkSpec';
import TextSuperMark from './specs/textSuperMarkSpec';
import TextSubMark from './specs/textSubMarkSpec';
import LetterSpacingMark from './specs/LetterSpacingMarkSpec';
import { CombinedStyleMark } from '../plugins/combined-style';

/**
 * Licit mark extensions in schema registration order.
 *
 * Order matters for schema parse precedence and mark serialization
 * nesting — this preserves the legacy `updateEditorMarks` `addToEnd`
 * order: link, mark-no-break, code, combinedStyle, mark-font-size,
 * mark-font-type, super, sub, mark-text-color, mark-text-highlight,
 * mark-text-selection, mark-letter-spacing.
 */
export const LICIT_MARK_EXTENSIONS = [
  LinkMark,
  TextNoWrapMark,
  CodeMark,
  CombinedStyleMark,
  FontSizeMark,
  FontTypeMark,
  TextSuperMark,
  TextSubMark,
  TextColorMark,
  TextHighlightMark,
  TextSelectionMark,
  LetterSpacingMark,
];
