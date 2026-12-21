/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import type { EditorState, Transaction } from '@tiptap/pm/state';
import type { Schema, Node } from '@tiptap/pm/model';
import type { Transform } from '@tiptap/pm/transform';
import type { EditorView } from '@tiptap/pm/view';
import type { UICommand } from '../../core';
import {
  CustomStyleCommand,
  updateDocument,
} from './CustomStyleCommand';
import {
  addStyleToList,
  getCustomStylesFromState,
  removeCustomStyleFromList,
} from './customStyle';
import { createSetCustomStylesTransaction } from './SetCustomStylesCommand';
import {
  setTextAlign,
  setTextLineSpacing,
  HeadingCommand,
} from '../../commands';
import { setParagraphSpacing } from './ParagraphSpacingCommand';
import {
  BULLET_POINTS,
  RESERVED_STYLE_NONE,
} from './CustomStyleNodeSpec';
import { getUiHost } from '../../licit/uiHost';
import type { UiHandle, UiMenuItem } from '../../licit/uiHost';
import type { HTMLStyles, Style } from './StyleRuntime';

let HEADING_COMMANDS: Record<string, UICommand> = {
  [RESERVED_STYLE_NONE]: new HeadingCommand(0),
};

// Static commands pinned above the style list — document-wide actions the
// user should reach without scrolling the (potentially long) style set.
const PINNED_COMMANDS = new Set(['clearstyle', 'reset']);

const STYLE_PREVIEW_TEXT = 'AaBbCc';
const NUMERIC_FONT_SIZE = /^\d+(?:\.\d+)?$/;

/**
 * Narrows a command's custom-style payload. Static menu commands store a
 * string sentinel in `_customStyle`; actual style rows store the style object.
 * @param command - Command whose payload should be inspected.
 * @returns The custom style object, when present.
 */
function commandStyle(command: CustomStyleCommand): Style | undefined {
  const candidate = command._customStyle as unknown;
  if (!candidate || typeof candidate !== 'object') {
    return undefined;
  }
  const style = candidate as Partial<Style>;
  return typeof style.styleName === 'string' ? (style as Style) : undefined;
}

/**
 * Converts a custom style's numeric point size into a CSS size. Values that
 * already carry a unit are passed through unchanged.
 * @param fontSize - Custom-style font size.
 * @returns A valid CSS font-size value.
 */
function previewFontSize(fontSize: string): string {
  return NUMERIC_FONT_SIZE.test(fontSize) ? `${fontSize}pt` : fontSize;
}

/**
 * Builds the inline text style used by the menu's preview column. Layout-level
 * properties (indent, alignment and paragraph spacing) are intentionally not
 * applied because the preview is an inline sample inside a compact menu row.
 * @param style - Custom style to preview.
 * @returns An Angular-compatible inline style map, or undefined for no style.
 */
function buildStylePreviewStyle(
  style: Style | undefined
): Record<string, string> | undefined {
  const attrs = style?.styles;
  if (!attrs) {
    return undefined;
  }
  const preview: Record<string, string> = {
    'font-family': attrs.fontName ?? 'Tahoma',
    'font-size': previewFontSize(attrs.fontSize ?? '12'),
    'font-weight': attrs.strong ? 'bold' : 'normal',
  };
  if (attrs.em) {
    preview['font-style'] = 'italic';
  }
  const decorations: string[] = [];
  if (attrs.underline) {
    decorations.push('underline');
  }
  if (attrs.strike) {
    decorations.push('line-through');
  }
  if (decorations.length) {
    preview['text-decoration'] = decorations.join(' ');
  }
  if (attrs.super) {
    preview['vertical-align'] = 'super';
  }
  if (attrs.sub) {
    preview['vertical-align'] = 'sub';
  }
  if (attrs.color) {
    preview.color = attrs.color;
  }
  if (attrs.textHighlight) {
    preview['background-color'] = attrs.textHighlight;
  }
  return preview;
}

/**
 * Builds one numbered-list sample prefix using the same numbering-shape rules
 * as the style editor preview.
 * @param prefix - Custom prefix configured on the style.
 * @param token - Token repeated for each numbering level.
 * @param level - Numbering hierarchy level.
 * @param trailingDot - Whether level one receives a trailing period.
 * @returns The numbering sample prefix including its trailing space.
 */
function buildNumberingSample(
  prefix: string,
  token: string,
  level: number,
  trailingDot: boolean
): string {
  const levels = Array(level).fill(token).join('.');
  const suffix = trailingDot && level === 1 ? '.' : '';
  return `${prefix}${levels}${suffix} `;
}

/**
 * Builds the numbering portion of the menu preview text.
 * @param attrs - Style attributes describing numbering.
 * @param level - Numbering hierarchy level.
 * @returns The numbering sample prefix including its trailing space.
 */
function buildNumberingPreview(attrs: HTMLStyles, level: number): string {
  const prefix = attrs.prefixValue ?? '';
  switch (attrs.numberingStyle ?? 'decimal') {
    case 'decimal-period':
    case 'decimal':
      return buildNumberingSample(prefix, '1', level, true);
    case 'decimal-parenthesis':
      return buildNumberingSample(prefix, '1)', level, false);
    case 'decimal-bracket':
      return buildNumberingSample(prefix, '(1)', level, false);
    case 'upper-alpha-period':
      return buildNumberingSample(prefix, 'A', level, true);
    case 'upper-alpha-parenthesis':
      return buildNumberingSample(prefix, 'A)', level, false);
    case 'upper-alpha-bracket':
      return buildNumberingSample(prefix, '(A)', level, false);
    case 'lower-alpha-parenthesis':
      return buildNumberingSample(prefix, 'a)', level, false);
    case 'lower-alpha-bracket':
      return buildNumberingSample(prefix, '(a)', level, false);
    default: {
      let token = '1';
      if ('lower-alpha' === attrs.numberingStyle) {
        token = 'a';
      } else if ('lower-roman' === attrs.numberingStyle) {
        token = 'i';
      }
      return buildNumberingSample(prefix, token, level, true);
    }
  }
}

/**
 * Builds the fixed sample text shown in the style menu preview column,
 * including a numbering or bullet prefix for hierarchical styles.
 * @param style - Custom style to preview.
 * @returns The preview sample text.
 */
function buildStylePreviewText(style: Style): string {
  const attrs = style.styles;
  if (!attrs || attrs.hideNumbering) {
    return STYLE_PREVIEW_TEXT;
  }
  const level = Math.floor(attrs.styleLevel ?? 0);
  if (level > 0 && attrs.hasBullet) {
    const bullet = BULLET_POINTS.find((point) => point.key === attrs.bulletLevel);
    return `${bullet?.symbol ?? BULLET_POINTS[0]?.symbol ?? '• '}${STYLE_PREVIEW_TEXT}`;
  }
  if (level > 0 && (attrs.hasNumbering || attrs.isList)) {
    return `${buildNumberingPreview(attrs, level)}${STYLE_PREVIEW_TEXT}`;
  }
  return STYLE_PREVIEW_TEXT;
}

type StylesMenuCommandGroup = Record<string, unknown>;

export type StylesMenuModelProps = {
  dispatch: (tr: Transform) => void;
  editorState: EditorState;
  editorView?: Partial<EditorView> & { disabled?: boolean };
  onCommand?: () => void;
  commandGroups?: StylesMenuCommandGroup[];
  staticCommand?: StylesMenuCommandGroup[];
};

/**
 * Headless model behind the custom-styles dropdown menu. It keeps the
 * style-management behavior of the removed `CustomMenuUI` view
 * (apply/rename/remove/edit style, JSON editor, reset numbering) while the
 * menu itself is rendered by the host via `openStylesMenu` / `promptStyleEditor`.
 */
export class StylesMenuModel {
  props: StylesMenuModelProps;

  _styleName: string | null = null;
  _menuHandle: UiHandle | null = null;
  _subMenuHandle: UiHandle | null = null;

  constructor(props: StylesMenuModelProps) {
    this.props = props;
  }

  /**
   * Applies new props.
   * @param props - The next props.
   */
  update(props: StylesMenuModelProps): void {
    this.props = props;
  }

  /**
   * Opens the host-rendered styles menu anchored to `anchor`.
   * Returns the handle for the open surface, or `null` when no host is
   * registered (headless mode keeps every surface a no-op).
   * @param anchor - Element the menu should be anchored to, if any.
   */
  openMenu(anchor?: HTMLElement | null): UiHandle | null {
    const ui = getUiHost(this.props.editorState);
    if (!ui?.openStylesMenu) {
      return null;
    }
    this._menuHandle?.close();
    this._menuHandle =
      ui.openStylesMenu({
        anchor: anchor ?? null,
        items: this.buildMenuItems(),
        activeStyleName: this.getTheSelectedCustomStyle(
          this.props.editorState
        ),
        searchable: true,
        onClose: () => {
          this._menuHandle = null;
        },
      }) ?? null;
    return this._menuHandle;
  }

  /**
   * Closes the open styles menu, if any.
   */
  close(): void {
    this._menuHandle?.close();
    this._menuHandle = null;
  }

  /**
   * Maps the style command groups and static commands to `UiMenuItem`s.
   * Each style item executes its command on click and exposes the
   * edit/rename/remove submenu as a secondary action.
   * @returns The normalized menu entries.
   */
  buildMenuItems(): UiMenuItem[] {
    const disabled = !!this.props.editorView?.disabled;
    const items: UiMenuItem[] = [];

    // Static commands split into the pinned document actions (top) and the
    // style-management actions (bottom). None of them take part in the
    // search filter — `filterable: false` keeps them always visible.
    const pinned: UiMenuItem[] = [];
    const trailing: UiMenuItem[] = [];
    for (const group of this.props.staticCommand ?? []) {
      for (const label of Object.keys(group)) {
        const command = group[label] as CustomStyleCommand;
        const item: UiMenuItem = {
          id: label,
          label: command._customStyleName ?? label,
          disabled,
          filterable: false,
          pinned: PINNED_COMMANDS.has(label),
          onClick: () => this._execute(command),
        };
        if ('editall' === label) {
          // Secondary affordance keeps the legacy Ctrl+click JSON-editor
          // reachable through the host menu.
          item.onSecondaryAction = () => {
            void command.jsonEditor(this.props.editorView as EditorView);
          };
        }
        (PINNED_COMMANDS.has(label) ? pinned : trailing).push(item);
      }
    }
    items.push(...pinned);

    const styleItems: UiMenuItem[] = [];
    for (const group of this.getCommandGroups()) {
      for (const label of Object.keys(group)) {
        const command = group[label] as CustomStyleCommand;
        const style = commandStyle(command);
        styleItems.push({
          id: label,
          label,
          disabled,
          previewText: style ? buildStylePreviewText(style) : undefined,
          previewStyle: buildStylePreviewStyle(style),
          onClick: () => this._execute(command),
          onSecondaryAction: (anchor) =>
            this.showStyleSubMenu(command, anchor),
        });
      }
    }
    if (styleItems.length && items.length) {
      styleItems[0].separatorBefore = true;
    }
    items.push(...styleItems);

    trailing.forEach((item, index) => {
      if (0 === index && items.length) {
        item.separatorBefore = true;
      }
      items.push(item);
    });
    return items;
  }

  private _execute(command: UICommand, event?: Event): void {
    if (undefined !== command) {
      const { dispatch, editorState, editorView, onCommand } = this.props;
      command.execute(
        editorState,
        dispatch,
        editorView as EditorView,
        event
      );
      onCommand?.();
    }
  }

  /**
   * Opens the edit/rename/remove submenu for a custom style through the
   * host-rendered styles menu.
   * @param command - The style command the submenu acts on.
   * @param anchor - Anchor element for the submenu, if any.
   */
  showStyleSubMenu(
    command: CustomStyleCommand,
    anchor?: HTMLElement | null
  ): UiHandle | null {
    const ui = getUiHost(this.props.editorState);
    if (!ui?.openStylesMenu || !command._customStyle) {
      return null;
    }
    this._subMenuHandle?.close();
    const items: UiMenuItem[] = [
      {
        id: 'edit',
        label: 'Edit...',
        onClick: () => this.showStyleWindow(command, 1),
      },
      {
        id: 'rename',
        label: 'Rename...',
        onClick: () => this.showStyleWindow(command, 2),
      },
      {
        id: 'remove',
        label: 'Remove',
        onClick: () => this.removeCustomStyle(command),
      },
    ];
    this._subMenuHandle =
      ui.openStylesMenu({
        anchor: anchor ?? null,
        items,
        activeStyleName: undefined,
        onClose: () => {
          this._subMenuHandle = null;
        },
      }) ?? null;
    return this._subMenuHandle;
  }

  /**
   * Removes the custom style from plugin state and resets its name on every
   * node that had it applied (mirrors the removed submenu's Remove flow).
   * @param command - The style command carrying the style to remove.
   */
  removeCustomStyle(command: CustomStyleCommand): void {
    const nextStyles = removeCustomStyleFromList(
      getCustomStylesFromState(this.props.editorState),
      command._customStyleName
    );
    this.props.dispatch(
      createSetCustomStylesTransaction(this.props.editorState, nextStyles)
    );
    // [FS] IRAD-1099 2020-11-17
    // Issue fix: Even the applied style is removed the style name is
    // showing in the editor
    this.removeCustomStyleName(
      this.props.editorState,
      command._customStyleName,
      this.props.editorView?.dispatch?.bind(this.props.editorView)
    );
  }

  /**
   * Opens the host-rendered style editor for edit (mode 1) or rename
   * (mode 2) and applies the result.
   * @param command - The style command carrying the style being edited.
   * @param mode - 1 = update in place, 2 = rename.
   */
  showStyleWindow(command: CustomStyleCommand, mode: number): void {
    const editorView = this.props.editorView;
    const ui = getUiHost(this.props.editorState);
    if (!ui?.promptStyleEditor) {
      return;
    }
    this._styleName = command._customStyleName;
    void ui
      .promptStyleEditor({
        mode: 'edit',
        styleName: command._customStyleName,
        style: command._customStyle,
        styles: getCustomStylesFromState(this.props.editorState),
        editorView: editorView as EditorView,
      })
      .then((val) => {
        //handle save style object part here
        if (undefined !== val) {
          // [FS] IRAD-1112 2020-12-14
          // Issue fix: Duplicate style created while modified the style name.
          const styleVal = val as {
            styleName: string;
            editorView?: unknown;
          };
          if (1 === mode) {
            // update
            this.handleEditModeSave(styleVal);
          } else {
            // rename
            this.handleRenameModeSave(styleVal);
          }
        }
      })
      .finally(() => {
        editorView?.focus?.();
      });
  }

  /**
   * Normalizes a save-style response into a styles array.
   * @param result - Runtime response (array or single style).
   * @returns The normalized styles list.
   */
  normalizeSavedStyles(result: unknown): Style[] {
    const normalizedResult = Array.isArray(result)
      ? result
      : addStyleToList(result as Style, this.props.editorState);
    return normalizedResult as Style[];
  }

  /**
   * Finds a style in the list by name.
   * @param result - Styles list to search.
   * @param styleName - Style name to find.
   * @returns The matching style, if any.
   */
  findMatchingStyle(
    result: Style[],
    styleName: string
  ): Style | undefined {
    return result.find((obj) => styleName === obj.styleName);
  }

  /**
   * Applies a saved-style response: updates the styles cache and dispatches
   * the transform produced by `getTransform` for the matching style.
   * @param val - The edited style value.
   * @param result - The edited style object or replacement list.
   * @param getTransform - Builds the transaction for the matched style.
   */
  applySavedStyleResult(
    val: { styleName: string },
    result: unknown,
    getTransform: (obj: Style) => Transform | null
  ): void {
    if (!result) {
      this.props.editorView?.focus?.();
      return;
    }

    const normalizedResult = this.normalizeSavedStyles(result);
    this.props.dispatch(
      createSetCustomStylesTransaction(
        this.props.editorState,
        normalizedResult
      )
    );
    const matchingStyle = this.findMatchingStyle(
      normalizedResult,
      val.styleName
    );
    const tr = matchingStyle ? getTransform(matchingStyle) : null;
    if (tr) {
      this.props.editorView?.dispatch?.(tr as Transaction);
    }
    this.props.editorView?.focus?.();
  }

  /**
   * Saves an edited style and applies `getTransform` on success.
   * @param val - The edited style value.
   * @param getTransform - Builds the transaction for the matched style.
   */
  saveStyleAndApply(
    val: { styleName: string; editorView?: unknown },
    getTransform: (obj: Style) => Transform | null
  ): void {
    delete val.editorView;
    this.applySavedStyleResult(val, val, getTransform);
  }

  /**
   * Persists an edited style and updates the document.
   * @param val - The edited style value.
   */
  handleEditModeSave(val: {
    styleName: string;
    editorView?: unknown;
  }): void {
    this.saveStyleAndApply(val, (obj) =>
      updateDocument(
        this.props.editorState,
        this.props.editorState.tr,
        val.styleName,
        obj
      )
    );
  }

  /**
   * Renames the style in plugin state, then renames it in the document.
   * @param val - The edited style value carrying the new `styleName`.
   */
  handleRenameModeSave(val: {
    styleName: string;
    editorView?: unknown;
  }): void {
    delete val.editorView;
    const previousName = this._styleName;
    const currentStyles = getCustomStylesFromState(this.props.editorState);
    const renamedStyles = currentStyles.map((style) =>
      style.styleName === previousName
        ? ({ ...style, ...val })
        : style
    );
    this.props.dispatch(
      createSetCustomStylesTransaction(
        this.props.editorState,
        renamedStyles
      )
    );
    const tr = this.renameStyleInDocument(
      this.props.editorState,
      this.props.editorState.tr,
      previousName,
      val.styleName
    );
    if (tr.docChanged) {
      this.props.editorView?.dispatch?.(tr as Transaction);
    }
    this.props.editorView?.focus?.();
  }

  /**
   * [FS] IRAD-1099 2020-11-17
   * Issue fix: Even the applied style is removed the style name is showing
   * in the editor
   * @param editorState - The editor state.
   * @param removedStyleName - The style name that was removed.
   * @param dispatch - Transaction dispatch function.
   * @returns Whether a transaction was dispatched.
   */
  removeCustomStyleName(
    editorState: EditorState,
    removedStyleName: string | undefined,
    dispatch: ((tr: Transform) => void) | undefined
  ): boolean {
    const { doc } = editorState;
    let tr = editorState.tr;
    const customStyleName = RESERVED_STYLE_NONE;

    doc.nodesBetween(0, doc.nodeSize - 2, (node, pos) => {
      if (node.attrs.styleName === removedStyleName) {
        // Styles are rendered from the `styleName` attr — deleting the style
        // resets the attr. Marks are user-applied and are preserved.
        tr = tr?.setNodeMarkup(pos, undefined, {
          ...node.attrs,
          styleName: customStyleName,
        });
      }
    });

    // to remove both text align format and line spacing
    tr = this.removeTextAlignAndLineSpacing(
      tr,
      editorState.schema
    ) as Transaction;
    if (dispatch && tr.docChanged) {
      dispatch(tr);
      return true;
    }
    return false;
  }

  /**
   * Removes the text align, line spacing, and paragraph spacing
   * after/before formats from `tr` if applied.
   * @param tr - The transaction to update.
   * @param schema - The editor schema.
   * @returns The updated transaction.
   */
  removeTextAlignAndLineSpacing(
    tr: Transform,
    schema: Schema
  ): Transform {
    tr = setTextAlign(tr, schema, null);
    tr = setTextLineSpacing(tr, schema, null);
    tr = setParagraphSpacing(tr, schema, '0', true);
    tr = setParagraphSpacing(tr, schema, '0', false);
    return tr;
  }

  /**
   * [FS] IRAD-1237 2021-05-05
   * Issue fix: Rename style not working on the fly
   * @param state - The editor state.
   * @param tr - The transaction to update.
   * @param oldStyleName - The previous style name.
   * @param styleName - The new style name.
   * @returns The updated transaction.
   */
  renameStyleInDocument(
    state: EditorState,
    tr: Transform,
    oldStyleName: string | null,
    styleName: string
  ): Transform {
    const { doc } = state;

    doc.descendants((child, pos) => {
      if (oldStyleName === child.attrs.styleName) {
        const newAttrs = { ...child.attrs, styleName };
        tr = tr.setNodeMarkup(pos, undefined, newAttrs);
      }
    });
    return tr;
  }

  /**
   * [FS] IRAD-1308 2020-04-21
   * Returns the custom style name of the selected paragraph.
   * @param editorState - The editor state.
   * @returns The applied style name, or `None`.
   */
  getTheSelectedCustomStyle(editorState: EditorState): string {
    const { selection, doc } = editorState;
    const { from, to } = selection;
    let customStyleName = RESERVED_STYLE_NONE;
    doc.nodesBetween(from, to, (node) => {
      if (this.isAllowedNode(node)) {
        if (node.attrs.styleName) {
          customStyleName = node.attrs.styleName;
        }
      }
    });
    return customStyleName;
  }

  /**
   * Checks whether the node can carry a custom style.
   * @param node - The node to check.
   * @returns Whether the node is styleable.
   */
  isAllowedNode(node: Node): boolean {
    return (
      node.type.name === 'paragraph' ||
      node.type.name === 'ordered_list' ||
      node.type.name === 'enhanced_table_figure_notes'
    );
  }

  /**
   * [FS] IRAD-1085 2020-10-09
   * Builds the command groups for the styles menu from the cached styles
   * list.
   * @returns The heading command groups.
   */
  getCommandGroups(): Array<Record<string, UICommand>> {
    if (this.props.commandGroups) {
      return this.props.commandGroups as Array<
        Record<string, UICommand>
      >;
    }
    HEADING_COMMANDS = {
      // [FS] IRAD-1074 2020-12-09
      // When apply 'None' from style menu, not clearing the applied custom style.
      [RESERVED_STYLE_NONE]: new CustomStyleCommand(
        RESERVED_STYLE_NONE,
        RESERVED_STYLE_NONE
      ),
    };
    const result = getCustomStylesFromState(this.props.editorState);
    let HEADING_NAMES: Style[] | null = null;

    if (result) {
      HEADING_NAMES = result;
      if (null != HEADING_NAMES) {
        const foundNormal = result.find(
          (obj) => obj.styleName === RESERVED_STYLE_NONE
        );
        if (foundNormal) {
          HEADING_COMMANDS[RESERVED_STYLE_NONE] = new CustomStyleCommand(
            foundNormal,
            foundNormal.styleName
          );
        }

        for (const obj of HEADING_NAMES) {
          if (RESERVED_STYLE_NONE != obj.styleName) {
            HEADING_COMMANDS[obj.styleName] = new CustomStyleCommand(
              obj,
              obj.styleName
            );
          }
        }
      }
      return [HEADING_COMMANDS];
    }
    return [HEADING_COMMANDS];
  }
}
