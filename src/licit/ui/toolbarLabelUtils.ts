/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

const ICON_LABEL_PATTERN = /^\[((?!\[)[^\s]{1,10000})(\] )(.*)/;

export type ParsedLabel = {
  /** Icon name (e.g. `format_bold`) — rendered by the host's icon set. */
  icon: string | null;
  title: string | null;
};

/**
 * Splits a toolbar label of the form `[icon_name] Title` into its icon
 * name and title. The host renders the icon via its own icon set.
 * @param input - The label string.
 * @param _theme - Kept for API compatibility; unused.
 * @returns The parsed label parts.
 */
export function parseLabel(input: string, _theme: string): ParsedLabel {
  const matched = ICON_LABEL_PATTERN.exec(input);
  if (matched) {
    const [, icon, , label] = matched;
    return {
      icon: icon || null,
      title: label || null,
    };
  }

  return {
    icon: null,
    title: input || null,
  };
}

export function isExpandButton(title: string): boolean {
  return title?.trim() === 'Expand';
}
