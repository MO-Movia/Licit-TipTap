/**
 * @license MIT
 * @copyright Copyright 2025 Modus Operandi Inc. All Rights Reserved.
 */

import {
  parseLabel,
  isExpandButton,
  MORE,
  TABLE_COMMANDS_GROUP,
  COMMAND_GROUPS,
  FONT_ACTIONS_MINIMIZED,
  INSERT_ACTIONS_MINIMIZED,
} from './editorToolbarConfig';
import type { CommandGroup } from './editorToolbarConfig';

describe('Utility functions', () => {
  describe('parseLabel', () => {
    it('should return the correct parsed label and icon when the pattern matches', () => {
      const input = '[format_bold] Bold';
      const theme = 'dark';

      const result = parseLabel(input, theme);

      expect(result.icon).toBe('format_bold');
      expect(result.title).toBe('Bold');
    });

    it('should return null for icon and the input as title if no match is found', () => {
      const input = 'Plain text';
      const theme = 'light';

      const result = parseLabel(input, theme);

      expect(result.icon).toBeNull();
      expect(result.title).toBe('Plain text');
    });

    it('should return null for icon and the input is empty', () => {
      const input = '';
      const theme = '';

      const result = parseLabel(input, theme);

      expect(result.icon).toBeNull();
      expect(result.title).toBeNull();
    });
  });

  describe('isExpandButton', () => {
    it('should return true for the title "Expand"', () => {
      const result = isExpandButton('Expand');
      expect(result).toBe(true);
    });

    it('should return false for any other title', () => {
      const result = isExpandButton('Collapse');
      expect(result).toBe(false);
    });

    it('should return false for an empty title', () => {
      const result = isExpandButton('');
      expect(result).toBe(false);
    });
  });

  describe('Constants', () => {
    it('should export the MORE constant', () => {
      expect(MORE).toBe(' More');
    });
  });

  describe('static secondary-command groups', () => {
    it('keeps primary font commands inline and statically groups the rest', () => {
      const groups = COMMAND_GROUPS as CommandGroup[];
      const fontGroup = groups[3];

      expect(Object.keys(fontGroup)).toEqual([
        '[format_bold] Bold',
        '[format_italic] Italic',
        '[format_underline] Underline',
        '[format_strikethrough] Strike through',
        '[arrow_drop_down] More formatting',
      ]);
      expect(fontGroup['[arrow_drop_down] More formatting']).toBe(
        FONT_ACTIONS_MINIMIZED
      );
      expect(Object.keys(fontGroup)).not.toContain('[superscript] Superscript');
      expect(Object.keys(fontGroup)).not.toContain('[format_clear] Clear formats');
    });

    it('keeps link and table inline and statically groups insert extras', () => {
      const groups = COMMAND_GROUPS as CommandGroup[];
      const insertGroup = groups[7];

      expect(Object.keys(insertGroup)).toEqual([
        '[link] Apply link',
        '[grid_on] Table...',
        '[arrow_drop_down] More insert actions',
      ]);
      expect(insertGroup['[arrow_drop_down] More insert actions']).toBe(
        INSERT_ACTIONS_MINIMIZED
      );
      expect(Object.keys(insertGroup)).not.toContain('[hr] Horizontal line');
      expect(Object.keys(insertGroup)).not.toContain('[landscape] Landscape');
    });
  });

  describe('table text rotation menu entries', () => {
    it('offers reset, 90, 180, and 270 degree choices under one submenu', () => {
      const rotationGroup = TABLE_COMMANDS_GROUP.find((group) =>
        Object.keys(group).includes('Rotate Text')
      );
      const submenu = rotationGroup?.['Rotate Text'];

      expect(Array.isArray(submenu)).toBe(true);
      expect(Object.keys(Array.isArray(submenu) ? submenu[0] : {})).toEqual([
        'Reset Text Rotation',
        'Rotate Text 90° Clockwise',
        'Rotate Text 180°',
        'Rotate Text 270° Clockwise',
      ]);
    });

    it('keeps the delete-table command in the table menu', () => {
      expect(
        TABLE_COMMANDS_GROUP.some((group) =>
          Object.keys(group).includes('Delete Table')
        )
      ).toBe(true);
    });
  });
});
