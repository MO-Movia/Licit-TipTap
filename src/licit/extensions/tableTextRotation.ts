/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

export const CLOCKWISE_TEXT_ROTATION = 'clockwise';
export const TEXT_ROTATION_180 = 'rotate-180';
export const TEXT_ROTATION_270 = 'rotate-270';

const CLOCKWISE_WRITING_MODES = new Set(['vertical-rl', 'sideways-rl']);
const TEXT_ROTATIONS = new Set([
  CLOCKWISE_TEXT_ROTATION,
  TEXT_ROTATION_180,
  TEXT_ROTATION_270,
]);
const TEXT_ROTATION_STYLES: Record<string, string> = {
  [CLOCKWISE_TEXT_ROTATION]:
    'writing-mode: vertical-rl; text-orientation: mixed; text-align: center; vertical-align: middle;',
  [TEXT_ROTATION_180]:
    'transform: rotate(180deg); text-align: center; vertical-align: middle;',
  [TEXT_ROTATION_270]:
    'writing-mode: vertical-rl; text-orientation: mixed; transform: rotate(180deg); text-align: center; vertical-align: middle;',
};

export const tableTextRotationAttribute = {
  default: null,
  renderHTML: (attributes: Record<string, unknown>) => {
    const textRotation = attributes.textRotation;
    const rotation = typeof textRotation === 'string' ? textRotation : '';
    if (!TEXT_ROTATIONS.has(rotation)) {
      return {};
    }

    return {
      'data-cell-text-rotation': rotation,
      style: TEXT_ROTATION_STYLES[rotation],
    };
  },
  parseHTML: (element: HTMLElement) => {
    const attributeValue =
      element.dataset.cellTextRotation ??
      element.getAttribute('textRotation');
    const normalized = attributeValue?.trim().toLowerCase();
    if (normalized && TEXT_ROTATIONS.has(normalized)) {
      return normalized;
    }

    return CLOCKWISE_WRITING_MODES.has(
      element.style.writingMode.trim().toLowerCase()
    )
      ? CLOCKWISE_TEXT_ROTATION
      : null;
  },
};
