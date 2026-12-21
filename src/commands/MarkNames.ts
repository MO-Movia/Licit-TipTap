/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

export const MARK_CODE = 'code';
/** Combined style mark carrying bold/italic/underline/strike tri-state flags. */
export const MARK_COMBINED_STYLE = 'combinedStyle';
export const MARK_FONT_SIZE = 'mark-font-size';
export const MARK_FONT_TYPE = 'mark-font-type';
export const MARK_LINK = 'link';
export const MARK_NO_BREAK = 'mark-no-break';
export const MARK_SUPER = 'super';
export const MARK_SUB = 'sub';
export const MARK_TEXT_COLOR = 'mark-text-color';
export const MARK_TEXT_HIGHLIGHT = 'mark-text-highlight';
export const MARK_TEXT_SELECTION = 'mark-text-selection';
export const MARK_LETTER_SPACING = 'mark-letter-spacing';

/**
 * Maps a `combinedStyle` flag name — or a legacy mark name kept for
 * backwards compatibility (`strong`→`bold`, `em`→`italic`) — to the
 * `combinedStyle` flag it controls.
 */
export const MARK_NAME_TO_COMBINED_FLAG: Record<string, string> = {
  bold: 'bold',
  strong: 'bold',
  italic: 'italic',
  em: 'italic',
  underline: 'underline',
  strike: 'strike',
};

/**
 * Returns the `combinedStyle` flag controlled by `markName`, or `null` when
 * `markName` is a standalone mark (e.g. `super`, `sub`) rather than a
 * combined-style flag.
 */
export function combinedStyleFlagForMarkName(
  markName: string
): string | null {
  return MARK_NAME_TO_COMBINED_FLAG[markName] ?? null;
}
