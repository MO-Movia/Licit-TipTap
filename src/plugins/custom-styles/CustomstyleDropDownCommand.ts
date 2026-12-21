/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { HeadingCommand } from '../../commands';
import { CustomStyleCommand } from './CustomStyleCommand';
import { StylesMenuModel } from './stylesMenuModel';

import type { EditorState } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import type { Transform } from '@tiptap/pm/transform';
import type { Node } from '@tiptap/pm/model';
import {
  RESERVED_STYLE_NONE,
  RESERVED_STYLE_NONE_NUMBERING,
} from './CustomStyleNodeSpec';
import {
  canEditCustomStyles,
  getCustomStylePluginState,
  getCustomStylesFromState,
  isCustomStyleExists,
} from './customStyle';
import type { Style } from './StyleRuntime';
import type { UICommand } from '../../core';
import type { UiHandle } from '../../licit/uiHost';

// [FS] IRAD-1042 2020-09-09
// To include custom styles in the toolbar

let HEADING_COMMANDS: Record<string, UICommand> = {
  [RESERVED_STYLE_NONE]: new HeadingCommand(0),
};

export type CustomstyleDropDownCommandProps = {
  dispatch: (tr: Transform) => void;
  editorState: EditorState;
  editorView?: EditorView;
};

/**
 * Headless model behind the toolbar custom-style dropdown. It keeps the
 * command-group/style-name computation of the removed DOM button; the menu
 * itself is rendered by the host via `openStylesMenu`.
 */
export class CustomstyleDropDownCommand {
  props: CustomstyleDropDownCommandProps;

  private _menu: StylesMenuModel;

  constructor(props: CustomstyleDropDownCommandProps) {
    this.props = props;
    this._menu = this._buildMenu();
  }

  get hasCustomStyleState(): boolean {
    return !!getCustomStylePluginState(
      this.props.editorView?.state ?? this.props.editorState
    );
  }

  /**
   * Whether the dropdown action is available for the current selection.
   */
  get disabled(): boolean {
    return !this.hasCustomStyleState;
  }

  /**
   * Opens the host-rendered styles menu.
   * @param anchor - Element the menu is anchored to, if any.
   * @returns The open menu handle, or `null` when disabled/headless.
   */
  openStylesMenu(anchor?: HTMLElement | null): UiHandle | null {
    if (this.disabled) {
      return null;
    }
    return this._menu.openMenu(anchor);
  }

  /**
   * Closes the open styles menu, if any.
   */
  close(): void {
    this._menu.close();
  }

  //[FS] IRAD-1085 2020-10-09
  //method to build commands for list buttons
  getCommandGroups(): Array<Record<string, UICommand>> {
    HEADING_COMMANDS = {
      // [FS] IRAD-1074 2020-12-09
      // When apply 'None' from style menu, not clearing the applied custom style.
      [RESERVED_STYLE_NONE]: new CustomStyleCommand(
        RESERVED_STYLE_NONE,
        RESERVED_STYLE_NONE
      ),
    };
    this.populateHeadingCommands(
      getCustomStylesFromState(this.props.editorState)
    );
    return [HEADING_COMMANDS];
  }

  /**
   * Fills {@link HEADING_COMMANDS} with a command per loaded style.
   * @param styles - The style set to add to the menu.
   */
  private populateHeadingCommands(styles: Style[] | null): void {
    if (!styles) {
      return;
    }
    const foundNormal = styles.find(
      (obj) => obj.styleName === RESERVED_STYLE_NONE
    );
    if (foundNormal) {
      HEADING_COMMANDS[RESERVED_STYLE_NONE] = new CustomStyleCommand(
        foundNormal,
        foundNormal.styleName
      );
    }
    for (const obj of styles) {
      if (RESERVED_STYLE_NONE != obj.styleName) {
        HEADING_COMMANDS[obj.styleName] = new CustomStyleCommand(
          obj,
          obj.styleName
        );
      }
    }
  }

  staticCommands(customStyleName: string): Array<Record<string, UICommand>> {
    const MENU_COMMANDS: Record<string, UICommand> = {};

    // Only include these when the plugin configuration enables style editing.
    if (canEditCustomStyles(this.props.editorState)) {
      MENU_COMMANDS['newstyle'] = new CustomStyleCommand(
        'newstyle',
        'New Style..',
        customStyleName
      );

      MENU_COMMANDS['editall'] = new CustomStyleCommand('editall', 'Edit All');
    }

    MENU_COMMANDS['clearstyle'] = new CustomStyleCommand(
      'clearstyle',
      'Clear Style'
    );

    MENU_COMMANDS['reset'] = new CustomStyleCommand(
      'reset',
      'Restart Numbering'
    );

    return [MENU_COMMANDS];
  }

  isAllowedNode(node: Node): boolean {
    return (
      node.type.name === 'paragraph' ||
      node.type.name === 'ordered_list' ||
      node.type.name === 'enhanced_table_figure_notes'
    );
  }

  isSelectionInsideTableCell(editorState: EditorState): boolean {
    const positions = [
      editorState.selection.$from,
      editorState.selection.$to,
    ];

    return positions.some(($pos) => {
      let isInsideCell = false;
      let isVignette = false;

      for (let depth = $pos.depth; depth > 0; depth--) {
        const node = $pos.node(depth);
        const tableRole = node.type.spec.tableRole;
        if (tableRole === 'cell' || tableRole === 'header_cell') {
          isInsideCell = true;
        }
        if (node.attrs?.vignette === true || node.attrs?.vignette === 'true') {
          isVignette = true;
        }
      }

      // Ordinary and EIC tables are single-style containers, so their cells
      // cannot use the toolbar. Vignettes intentionally keep per-cell styling.
      return isInsideCell && !isVignette;
    });
  }

  /**
   * Returns the custom style name applied to the selection, if any.
   */
  getCustomStyleName(): string | undefined {
    return this._computeCustomStyleName();
  }

  private _computeCustomStyleName(): string | undefined {
    const { editorState } = this.props;
    const { selection, doc } = editorState;
    const { from, to } = selection;
    let customStyleName: string | undefined;
    let selectedStyleCount = 0;
    // [FS] IRAD-1088 2020-10-05
    // get the custom style name from node attribute
    doc.nodesBetween(from, to, (node) => {
      // [FS] IRAD-1231 2021-03-05
      // Issue fix : Applied custom style name shows only when click start and end position of paragraph,
      // otherwise shows 'None'.
      if (this.isAllowedNode(node)) {
        if (node.attrs.styleName) {
          // [FS] IRAD-1043 2020-10-27
          // Show blank as style name when select paragraphs with multiple custom styles applied
          selectedStyleCount++;
          // [FS] IRAD-1100 2020-10-30
          // Issue fix: style name shows blank when select multiple paragraph with same custom style applied
          if (
            1 === selectedStyleCount ||
            (1 < selectedStyleCount &&
              node.attrs.styleName === customStyleName)
          ) {
            const styleName = String(node.attrs.styleName);
            customStyleName = styleName.includes(
              RESERVED_STYLE_NONE_NUMBERING
            )
              ? RESERVED_STYLE_NONE
              : node.attrs.styleName;
          } else {
            customStyleName = RESERVED_STYLE_NONE;
          }
        }
        // [FS] IRAD-1231 2021-03-02
        // Show the custom style as None for paste paragraph from outside.
        else {
          customStyleName = RESERVED_STYLE_NONE;
        }
      }
    });
    return customStyleName;
  }

  private _buildMenu(): StylesMenuModel {
    const { dispatch, editorState, editorView } = this.props;
    const customStyleName = this._computeCustomStyleName();
    const toCreateStyle = !isCustomStyleExists(
      customStyleName,
      this.props.editorState
    );

    return new StylesMenuModel({
      commandGroups: this.getCommandGroups(),
      dispatch,
      editorState,
      editorView,
      staticCommand: this.staticCommands(
        toCreateStyle ? (customStyleName ?? '') : ''
      ),
    });
  }

  /**
   * Applies new props and rebuilds the menu model.
   * @param props - The next props.
   */
  update(props: CustomstyleDropDownCommandProps): void {
    this.props = props;
    this._menu = this._buildMenu();
  }
}
