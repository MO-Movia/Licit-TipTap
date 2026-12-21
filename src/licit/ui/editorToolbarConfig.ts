
/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import * as EditorCommands from '../editorCommands';
import { FontSizeCommand } from '../../commands/FontSizeCommand';
import { FontTypeCommand } from '../../commands/FontTypeCommand';
import { ListToggleCommand } from '../commands/listToggleCommand';
import { FONT_TYPE_NAMES } from '../specs/fontTypeMarkSpec';
import { FONT_TYPE_NAME_DEFAULT } from '../findActiveFontType';
import { UICommand } from '../../core';
export { isExpandButton, parseLabel } from './toolbarLabelUtils';

type CommandEntry =
  | UICommand
  | CommandGroup[];  // For arrays like TEXT_LINE_SPACINGS
export interface CommandGroup {
  [key: string]: CommandEntry;
}

export const MORE = ' More';
const {
  CLEAR_FORMAT,
  EM,
  HISTORY_REDO,
  HISTORY_UNDO,
  HR,
  INDENT_LESS,
  INDENT_MORE,
  LINK_SET_URL,
  STRIKE,
  STRONG,
  SUPER,
  SUB,
  TABLE_ADD_COLUMN_AFTER,
  TABLE_ADD_COLUMN_BEFORE,
  TABLE_ADD_ROW_AFTER,
  TABLE_ADD_ROW_BEFORE,
  TABLE_BORDER_COLOR,
  TABLE_DETAILS,
  TABLE_BACKGROUND_COLOR,
  TABLE_DELETE_COLUMN,
  TABLE_DELETE_ROW,
  TABLE_DELETE_TABLE,
  TABLE_INSERT_TABLE,
  TABLE_MERGE_CELLS,
  TABLE_SPLIT_ROW,
  TABLE_TEXT_ROTATION_RESET,
  TABLE_TEXT_ROTATION_90,
  TABLE_TEXT_ROTATION_180,
  TABLE_TEXT_ROTATION_270,
  TEXT_ALIGN_CENTER,
  TEXT_ALIGN_JUSTIFY,
  TEXT_ALIGN_LEFT,
  TEXT_ALIGN_RIGHT,
  TEXT_COLOR,
  TEXT_HIGHLIGHT,
  TEXT_LINE_SPACINGS,
  UL,
  UNDERLINE,
  LANDSCAPE
} = EditorCommands;

export const TABLE_COMMANDS_GROUP = [
  {
    'Insert Table...': TABLE_INSERT_TABLE,
  },
  {
    'Fill Color...': TABLE_BACKGROUND_COLOR,
    'Border Color....': TABLE_BORDER_COLOR,
  },
  {
    'Insert Column Before': TABLE_ADD_COLUMN_BEFORE,
    'Insert Column After': TABLE_ADD_COLUMN_AFTER,
    'Delete Column': TABLE_DELETE_COLUMN,
  },
  {
    'Insert Row Before': TABLE_ADD_ROW_BEFORE,
    'Insert Row After': TABLE_ADD_ROW_AFTER,
    'Delete Row': TABLE_DELETE_ROW,
  },
  {
    'Merge Cells': TABLE_MERGE_CELLS,
    'Split Row': TABLE_SPLIT_ROW,
  },
  {
    'Delete Table': TABLE_DELETE_TABLE,
  },
  {
    'Rotate Text': [
      {
        'Reset Text Rotation': TABLE_TEXT_ROTATION_RESET,
        'Rotate Text 90° Clockwise': TABLE_TEXT_ROTATION_90,
        'Rotate Text 180°': TABLE_TEXT_ROTATION_180,
        'Rotate Text 270° Clockwise': TABLE_TEXT_ROTATION_270,
      },
    ],
  },
  {
    'Table Settings': TABLE_DETAILS,
  },
];

export const TEXT_ALIGN_GROUP = [
  {
    '[format_align_left] Left Align': TEXT_ALIGN_LEFT,
    '[format_align_center] Center Align': TEXT_ALIGN_CENTER,
    '[format_align_right] Right Align': TEXT_ALIGN_RIGHT,
    '[format_align_justify] Justify': TEXT_ALIGN_JUSTIFY,
  },
];

export const FONT_ACTIONS_MINIMIZED = [
  {
    '[superscript] Superscript': SUPER,
    '[subscript] Subscript': SUB,
  },
  {
    '[format_color_text] Text color': TEXT_COLOR,
    '[border_color] Highlight color': TEXT_HIGHLIGHT,
  },
  {
    '[format_clear] Clear formats': CLEAR_FORMAT,
  },
];

export const INSERT_ACTIONS_MINIMIZED = [
  {
    '[hr] Horizontal line': HR,
    '[landscape] Landscape': LANDSCAPE,
  },
];

export const FONT_PT_SIZES = [
  6, 6.5, 7, 8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 30, 36, 42, 48, 60,
  72, 90,
];

const FONT_PT_SIZE_COMMANDS = FONT_PT_SIZES.reduce<
  Record<string, FontSizeCommand>
>((memo, size) => {
  memo[` ${size} `] = new FontSizeCommand(size);
  return memo;
}, {});

export const FONT_SIZE_COMMANDS_GROUP: CommandGroup[] = [
  {Default: new FontSizeCommand(0)},
  FONT_PT_SIZE_COMMANDS,
];

const FONT_TYPE_COMMANDS: Record<string, FontTypeCommand> = {
  [FONT_TYPE_NAME_DEFAULT]: new FontTypeCommand(''),
};

for (const name of FONT_TYPE_NAMES) {
  FONT_TYPE_COMMANDS[name] = new FontTypeCommand(name);
}

export const FONT_TYPE_COMMANDS_GROUP: CommandGroup[] = [FONT_TYPE_COMMANDS];

// Menu keys are the user-facing labels (matching the legacy licit list
// dropdown: '1.', '1.1.1', '1)', '(1)', 'A)', 'a)', '(a)'); the list type
// name stays on the command itself.
const LIST_TYPE_NAMES = [
  {name: 'decimal', label: '1.'},
  {name: 'x.x.x', label: '1.1.1'},
  {name: 'num_bracket', label: '1)'},
  {name: 'num_bracket_closed', label: '(1)'},
  {name: 'upper_alpha_bracket', label: 'A)'},
  {name: 'lower_alpha_bracket', label: 'a)'},
  {name: 'lower_alpha_bracket_closed', label: '(a)'},
];

const LIST_TYPE_COMMANDS: Record<string, ListToggleCommand> = {
  '1.': new ListToggleCommand(true, 'decimal'),
};
for (const obj of LIST_TYPE_NAMES) {
  const command = new ListToggleCommand(true, obj.name) as ListToggleCommand & {
    label?: string;
  };
  command.label = obj.label;
  LIST_TYPE_COMMANDS[obj.label] = command;
}

export const LIST_TYPE_COMMANDS_GROUP: CommandGroup[] = [LIST_TYPE_COMMANDS];

// [FS] IRAD-1012 2020-07-14
// Fix: Toolbar is poorly organized.

export const COMMAND_GROUPS: CommandGroup[] | UICommand[] = [

  {
    '[undo] Undo': HISTORY_UNDO,
    '[redo] Redo': HISTORY_REDO,
  },
  {
    'Font Type': FONT_TYPE_COMMANDS_GROUP,
  },
  {
    'Text Size': FONT_SIZE_COMMANDS_GROUP,
  },
  {
    '[format_bold] Bold': STRONG,
    '[format_italic] Italic': EM,
    '[format_underline] Underline': UNDERLINE,
    '[format_strikethrough] Strike through': STRIKE,
    '[arrow_drop_down] More formatting': FONT_ACTIONS_MINIMIZED,
  },
  {
    '[format_align_left] Text align': TEXT_ALIGN_GROUP,
  },
  {
    '[format_indent_increase] Indent more': INDENT_MORE,
    '[format_indent_decrease] Indent less': INDENT_LESS,
    '[format_line_spacing] Line spacing': TEXT_LINE_SPACINGS,
  },
  {
    // [FS] IRAD-1039 2020-09-23
    // Added new command button that brings a popup
    '[format_list_numbered] Ordered list': LIST_TYPE_COMMANDS_GROUP,
    '[format_list_bulleted] Bulleted list': UL,
  },
  {
    '[link] Apply link': LINK_SET_URL,
    '[grid_on] Table...': TABLE_COMMANDS_GROUP,
    '[arrow_drop_down] More insert actions': INSERT_ACTIONS_MINIMIZED,
  },
];
