/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {
  EditorState,
  TextSelection,
  Selection,
  Transaction,
} from '@tiptap/pm/state';
import { Transform } from '@tiptap/pm/transform';
import { CellSelection } from '@tiptap/pm/tables';
import { EditorView } from '@tiptap/pm/view';
import { Node, Fragment } from '@tiptap/pm/model';
import { UICommand } from '../../core';
import {
  MarkToggleCommand,
  TextColorCommand,
  TextHighlightCommand,
  FontTypeCommand,
  FontSizeCommand,
  TextLineSpacingCommand,
  TextAlignCommand,
  IndentCommand,
  isColumnCellSelected,
  getSelectedCellPositions,
  findParagraphsInNode,
} from '../../commands';
import { getUiHost } from '../../licit/uiHost';
import { ParagraphSpacingCommand } from './ParagraphSpacingCommand';
import {
  removeTextAlignAndLineSpacing,
} from './clearCustomStyleMarks';
import {
  getCustomStyleByName,
  getCustomStyleByLevel,
  isPreviousLevelExists,
  getCustomStylesFromState,
  addStyleToList,
  registerStyleCacheInvalidator,
} from './customStyle';
import type { CustomStyleSource } from './customStyle';
import { createSetCustomStylesTransaction } from './SetCustomStylesCommand';
import type { Style } from './StyleRuntime';
import { PARAGRAPH } from './NodeNames';
import {
  RESERVED_STYLE_NONE,
  RESERVED_STYLE_NONE_NUMBERING,
} from './CustomStyleNodeSpec';
export const STRONG = 'strong';
export const EM = 'em';
export const COLOR = 'color';
export const FONTSIZE = 'fontSize';
export const FONTNAME = 'fontName';
export const STRIKE = 'strike';
export const SUPER = 'super';
export const TEXTHL = 'textHighlight';
export const UNDERLINE = 'underline';
export const ALIGN = 'align';
export const LHEIGHT = 'lineHeight';
export const SAFTER = 'paragraphSpacingAfter';
export const SBEFORE = 'paragraphSpacingBefore';
export const INDENT = 'indent';
export const NUMBERING = 'hasNumbering';
export const LEVELBASEDINDENT = 'isLevelbased';
export const LEVEL = 'styleLevel';
export const BOLDPARTIAL = 'boldPartial';
type NodeWithPos = { pos?: number; node: Node };
type MutableAttrs = Record<string, unknown>;
type AddElementResult = { tr: Transform; level: number; counter: number };
type ApplyStyleContext = {
  node: Node;
  startPos: number;
  endPos: number;
  opt?: number;
};
const MISSED_HEIRACHY_ELEMENT = {
  isAfter: '',
  attrs: { styleName: '', styleLevel: 0 },
  previousLevel: '',
  startPos: '',
};
const nodesAfterSelection: NodeWithPos[] = [];
const nodesBeforeSelection: NodeWithPos[] = [];
const selectedNodes: NodeWithPos[] = [];

// Per-styleName caches for commands and marks. Cleared via
// registerStyleCacheInvalidator when the style list changes.
let styleCommandsCache = new Map<string, UICommand[]>();
registerStyleCacheInvalidator(() => {
  styleCommandsCache = new Map<string, UICommand[]>();
});

function getCachedStyleCommands(
  styleName: string,
  customStyle
): UICommand[] {
  if (!styleName) {
    return getCustomStyleCommands(customStyle);
  }
  let commands = styleCommandsCache.get(styleName);
  if (!commands) {
    commands = getCustomStyleCommands(customStyle);
    styleCommandsCache.set(styleName, commands);
  }
  return commands;
}

// Shallow attribute equality check — used to detect no-op style rewrites.
function shallowAttrsEqual(
  a: Record<string, unknown>,
  b: Record<string, unknown>
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) return false;
  for (const key of aKeys) {
    if (a[key] !== b[key]) return false;
  }
  return true;
}
function getCustomStyleCommandsEx(
  customStyle,
  property: string,
  commands: UICommand[]
): UICommand[] {
  switch (property) {
    case STRONG:
      // [FS] IRAD-1043 2020-10-23
      // Issue fix : unselect a style when creating a new style
      // and that unselected styles also applied in selected paragraph
      if (customStyle[property]) commands.push(new MarkToggleCommand('strong'));
      break;

    case EM:
      // [FS] IRAD-1043 2020-10-23
      // Issue fix : unselect a style when creating a new style
      // and that unselected styles also applied in selected paragraph
      if (customStyle[property]) commands.push(new MarkToggleCommand('em'));
      break;

    case COLOR:
      commands.push(new TextColorCommand(customStyle[property]));
      break;

    case FONTSIZE:
      commands.push(new FontSizeCommand(Number(customStyle[property])));
      break;

    case FONTNAME:
      commands.push(new FontTypeCommand(customStyle[property]));
      break;

    case STRIKE:
      // [FS] IRAD-1043 2020-10-23
      // Issue fix : unselect a style when creating a new style
      // and that unselected styles also applied in selected paragraph
      if (customStyle[property]) commands.push(new MarkToggleCommand('strike'));
      break;

    case SUPER:
      commands.push(new MarkToggleCommand('super'));
      break;

    case TEXTHL:
      commands.push(new TextHighlightCommand(customStyle[property]));
      break;

    case UNDERLINE:
      // [FS] IRAD-1043 2020-12-15
      // Issue fix: user unselect Underline from a existing custom style, it didn't reflect in editor
      if (customStyle[property])
        commands.push(new MarkToggleCommand('underline'));
      break;

    case ALIGN:
      commands.push(new TextAlignCommand(customStyle[property]));
      break;

    case LHEIGHT:
      commands.push(new TextLineSpacingCommand(customStyle[property]));
      break;

    // [FS] IRAD-1100 2020-11-05
    // Add in leading and trailing spacing (before and after a paragraph)
    case SAFTER:
      commands.push(new ParagraphSpacingCommand(customStyle[property], true));
      break;

    case SBEFORE:
      commands.push(new ParagraphSpacingCommand(customStyle[property], false));
      break;
    case INDENT:
      if (0 < customStyle[property]) {
        commands.push(new IndentCommand(customStyle[property]));
      }
      break;

    case LEVELBASEDINDENT:
      // [FS] IRAD-1162 2021-1-25
      // Bug fix: indent not working along with level
      if (
        customStyle[property] &&
        customStyle[LEVEL] &&
        Number(customStyle[LEVEL]) > 0
      ) {
        commands.push(new IndentCommand(customStyle[LEVEL]));
      }
      break;
    default:
      break;
  }

  return commands;
}

// [FS] IRAD-1042 2020-10-01
// Creates commands based on custom style JSon object
export function getCustomStyleCommands(
  customStyle: Record<string, unknown>
): UICommand[] {
  let commands: UICommand[] = [];
  for (const property in customStyle) {
    commands = getCustomStyleCommandsEx(customStyle, property, commands);
  }
  commands.sort((a, b) => {
    if (
      a.constructor.name === 'MarkToggleCommand' &&
      b.constructor.name !== 'MarkToggleCommand'
    ) {
      return 1; // Move `a` to the end.
    }
    if (
      a.constructor.name !== 'MarkToggleCommand' &&
      b.constructor.name === 'MarkToggleCommand'
    ) {
      return -1; // Keep `b` at the end.
    }
    return 0; // Keep relative order if both are the same type.
  });
  return commands;
}

export class CustomStyleCommand extends UICommand {
  isActive(): boolean {
    return true;
  }

  waitForUserInput() {
    return Promise.resolve(undefined);
  }
  executeWithUserInput(): boolean {
    return false;
  }
  cancel(): void {
    //ignore
  }
  executeCustom(_state: EditorState, tr: Transform): Transform {
    return tr;
  }

  executeCustomStyleForTable(_state: EditorState, tr: Transform): Transform {
    return tr;
  }

  _customStyleName: string;
  _customStyle;
  _styleNameToCreate;
  _pending = false;
  _level = 0;

  constructor(
    customStyle,
    customStyleName: string,
    styleNameToCreate?: string
  ) {
    super();
    this._customStyle = customStyle;
    this._customStyleName = customStyleName;
    this._styleNameToCreate = styleNameToCreate;
  }

  renderLabel = () => {
    return this._customStyleName;
  };

  isEmpty = (obj) => {
    for (const key in obj) {
      if (Object.hasOwn(obj, key)) {
        return false;
      }
    }
    return true;
  };

  isStyleEnabled = (
    state: EditorState,
    _view: EditorView,
    menuTitle: string
  ): boolean => {
    // [FS] IRAD-1053 2020-10-22
    // Disable the Clear style menu when no styles applied to a paragraph
    return !(
      'clearstyle' === menuTitle &&
      RESERVED_STYLE_NONE === this.isCustomStyleApplied(state)
    );
  };

  // [FS] IRAD-1053 2020-10-22
  // returns the applied style of a paragraph
  isCustomStyleApplied(editorState: EditorState): string {
    const { selection, doc } = editorState;
    const { from, to } = selection;
    let customStyleName = RESERVED_STYLE_NONE;
    doc.nodesBetween(from, to, (node) => {
      if (typeof node.attrs.styleName === 'string') {
        customStyleName = node.attrs.styleName;
      }
    });
    return String(customStyleName);
  }

  executeClearStyle(
    state: EditorState,
    dispatch?: (tr: Transform | Transaction) => void,
    node?,
    startPos?: number,
    endPos?: number,
    _newattrs?,
    selection?: Selection
  ) {
    let done = false;
    let tr = this.clearCustomStyles(
      state.tr.setSelection(selection),
      state
    );

    hasMismatchHeirarchy(state, tr, node, startPos, endPos);
    // [FS] IRAD-1480 2021-06-25
    // Indenting not remove when clear style is applied
    // FIX: cannot assign to readonly property styleName of object.
    const newAttrs = { ...node.attrs };
    if (newAttrs) {
      newAttrs['styleName'] = RESERVED_STYLE_NONE;
      newAttrs['id'] = '';
      // `indent` is now a plain user-override attr — it survives a
      // clear-style because it no longer carries style-provided values.
      tr = tr.setNodeMarkup(startPos, undefined, newAttrs);
    }

    tr = removeTextAlignAndLineSpacing(tr, state.schema);
    if (dispatch && tr.docChanged) {
      dispatch(tr);
      done = true;
    }
    return done;
  }

  execute = (
    state: EditorState,
    dispatch?: (tr: Transform) => void,
    view?: EditorView,
    event?: KeyboardEvent | MouseEvent
  ): boolean => {
    const tr = state.tr;
    const { selection } = state;
    const startPos = selection.$from.before(
      selection.$from.depth === 0 ? 1 : selection.$from.depth
    );
    const endPos = selection.$to?.end();
    const node = getNode(state, startPos, endPos, tr);
    const handled = this.handleExecuteMode(
      state,
      dispatch,
      view,
      event,
      startPos,
      endPos,
      selection
    );
    if (handled !== null) {
      return handled;
    }

    const isValidated = this.validateStyleHierarchy(
      state,
      tr,
      node,
      startPos,
      endPos
    );
    if (!isValidated) {
      void this.showAlert(state);
      return false;
    }

    return this.applySelectedStyle(state, dispatch, view, tr);
  };

  handleExecuteMode(
    state: EditorState,
    dispatch: ((tr: Transform) => void) | undefined,
    view: EditorView | undefined,
    event: KeyboardEvent | MouseEvent | undefined,
    startPos: number,
    endPos: number,
    selection: Selection
  ): boolean | null {
    const node = getNode(state, startPos, endPos, state.tr);
    const newattrs = { ...(node ? node.attrs : {}) };

    if ('newstyle' === this._customStyle) {
      void this.editWindow(state, view, 0);
      return false;
    } else if ('editall' === this._customStyle) {
      if (event?.ctrlKey) {
        void this.jsonEditor(view);
      } else {
        void this.editWindow(state, view, 3);
      }
      return false;
    }
    // [FS] IRAD-1053 2020-10-08
    // to remove the custom styles applied in the selected paragraph
    else if (
      'clearstyle' === this._customStyle ||
      RESERVED_STYLE_NONE === this._customStyle
    ) {
      return this.executeClearStyle(
        state,
        dispatch,
        node,
        startPos,
        endPos,
        newattrs,
        selection
      );
    } else if ('reset' === this._customStyle) {
      this.resetNumber(state, dispatch, startPos, newattrs);
      return false;
    }

    return null;
  }

  validateStyleHierarchy(
    state: EditorState,
    tr: Transform,
    node,
    startPos: number,
    endPos: number
  ): boolean {
    const hasMismatch = hasMismatchHeirarchy(
      state,
      tr,
      node,
      startPos,
      endPos,
      this._customStyle ? this._customStyle.styleName : ''
    );
    return hasMismatch ? checkLevlsAvailable(state) : true;
  }

  applySelectedStyle(
    state: EditorState,
    dispatch: ((tr: Transform) => void) | undefined,
    view: EditorView | undefined,
    tr: Transaction
  ): boolean {
    tr = applyStyle(
      this._customStyle,
      'Default' === this._customStyle.styleName
        ? RESERVED_STYLE_NONE
        : this._customStyle.styleName,
      state,
      tr
    ) as Transaction;
    if (!tr.docChanged && !tr.storedMarksSet) {
      return false;
    }

    const keyboardEvent = new KeyboardEvent('keydown', {
      keyCode: 0,
      bubbles: true,
    });
    view?.dom?.dispatchEvent(keyboardEvent);
    dispatch?.(tr);
    return true;
  }

  showAlert(state?: EditorState) {
    return getUiHost(state)?.promptAlert?.({
      content:
        'This Numberings breaks heirarchy, Previous levels are missing ',
      title: 'Style Error!!!',
    });
  }

  // [FS] IRAD-1053 2020-12-17
  // to clear the custom styles in the selected paragraph
  clearCustomStyles(tr: Transform, editorState: EditorState) {
    const { selection, doc } = editorState;
    // [FS] IRAD-1495 2021-06-25
    // FIX: Clear style not working on multi select paragraph
    const from = selection.$from.before(
      selection.$from.depth === 0 ? 1 : selection.$from.depth
    );
    const to = selection.$to?.end();
    doc.nodesBetween(from, to, (node, pos) => {
      if (this.hasCustomStyle(node)) {
        // Styles are rendered from the `styleName` attr — clearing means
        // resetting the attr. Marks are user-applied and are preserved.
        tr = tr.setNodeMarkup(pos, undefined, {
          ...node.attrs,
          styleName: RESERVED_STYLE_NONE,
        });
      }
    });
    return tr;
  }

  hasCustomStyle(node: Node): boolean {
    return (
      !!node.attrs.styleName && node.attrs.styleName !== RESERVED_STYLE_NONE
    );
  }

  // shows the create style prompt via the host UI
  editWindow(state: EditorState, view: EditorView | undefined, mode: number) {
    const ui = getUiHost(view?.state ?? state);
    if (!view || this._pending || !ui?.promptStyleEditor) {
      return Promise.resolve(undefined);
    }
    const { dispatch } = view;
    const tr = state.tr;
    const doc = state.doc;

    this._pending = true;
    return ui
      .promptStyleEditor({
        mode: 0 === mode ? 'create' : 'edit',
        styleName: this._styleNameToCreate,
        style: this._customStyle,
        styles: getCustomStylesFromState(state),
        editorView: view,
      })
      .then((val) => {
        //handle save style object part here
        if (undefined !== val) {
          // [FS] IRAD-1231 2021-03-02
          // Issue fix: The edited styles are not affected the document
          if (3 === mode) {
            // edit All
            for (const style of val as string[]) {
              this.getCustomStyles(style, view);
            }
          } else {
            // new style
            this.createNewStyle(val, tr, state, dispatch, doc);
          }
        }
      })
      .finally(() => {
        this._pending = false;
        view.focus();
      });
  }
  jsonEditor(view: EditorView | undefined) {
    const ui = getUiHost(view?.state);
    if (!view || this._pending || !ui?.promptJsonEditor) {
      return Promise.resolve(undefined);
    }
    this._pending = true;
    return ui
      .promptJsonEditor?.({
        json: getCustomStylesFromState(view.state),
      })
      .then((val) => {
        if (undefined !== val) {
          const styles = (
            'string' === typeof val ? JSON.parse(val) : val
          ) as Style[];
          view.dispatch(createSetCustomStylesTransaction(view.state, styles));
        }
        return undefined;
      })
      .catch(console.warn)
      .finally(() => {
        this._pending = false;
        view.focus();
      });
  }
  createNewStyle(
    val,
    tr: Transaction,
    state: EditorState,
    dispatch: (tr: Transaction) => void,
    doc: Node
  ) {
    delete val.editorView;
    // [FS] IRAD-1415 2021-06-02
    // Issue: Allow to create custom style numbering level 2 without level 1
    if (
      styleHasNumbering(val) &&
      !isValidHeirarchy(
        val.styleName,
        Number.parseInt(val.styles.styleLevel),
        state
      )
    ) {
      void this.showAlert(state);
    } else {
      const nextStyles = addStyleToList(val, state);
      if (nextStyles) {
        dispatch(createSetCustomStylesTransaction(state, nextStyles));
      }
      tr = tr.setSelection(TextSelection.create(doc, 0, 0));
      // Apply created styles to document
      const { selection } = state;
      const startPos = selection.$from.before(1);
      const endPos = selection.$to.after(1);
      const node = getNode(state, startPos, endPos, tr);
      // Fix: Shows alert message 'This Numberings breaks hierarchy, Previous levels are missing' on create styles
      // if a numbering applied in editor.
      if (!styleHasNumbering(val) || isValidHeirarchy(val.styleName, 0, state)) {
        // to add previous hierarchy levels
        hasMismatchHeirarchy(state, tr, node, startPos, endPos, val.styleName);
        tr = applyStyle(val, val.styleName, state, tr) as Transaction;
        dispatch(tr);
      }
    }
  }

  resetNumber(
    state: EditorState,
    dispatch?: (tr: Transform | Transaction) => void,
    startPos?: number,
    newattrs?
  ) {
    let tr = state.tr;
    if (newattrs) {
      // "Restart Numbering" is a toggle: when the selected paragraph
      // already carries the `reset` flag, clear it back to inherit;
      // otherwise set it so the `[reset='true']` counter-set rules
      // re-seed the list counters for this paragraph and its descendants.
      const isReset =
        newattrs['reset'] === true || newattrs['reset'] === 'true';
      newattrs['reset'] = isReset ? null : true;
      tr = tr.setNodeMarkup(startPos, undefined, newattrs);
    }
    if (dispatch) {
      dispatch(tr);
    }
  }

  // [FS] IRAD-1231 2021-03-02
  // update the document with the edited styles list.
  getCustomStyles(styleName: string, editorView: EditorView) {
    const { dispatch, state } = editorView;
    const styles = getCustomStylesFromState(state);
    const style = styles.find((obj) => styleName === obj.styleName);
    if (!style) {
      return;
    }
    const tr = updateDocument(state, state.tr, styleName, style);
    if (tr) {
      dispatch(tr as Transaction);
    }
  }
}

function getUpdatedAttrs(
  node: Node,
  _styleProp: Style,
  styleName: string
): Record<string, unknown> {
  const newattrs = { ...node.attrs };

  // `indent` is a plain user-override attr now; keep it untouched.
  newattrs.styleName = styleName;

  return newattrs;
}

function applyCommandAttrs(
  element: UICommand,
  node: Node,
  styleProp: Style,
  newattrs: Record<string, unknown>
): Record<string, unknown> {
  if (!styleProp?.styles) return newattrs;

  // `align`/`lineSpacing`/`indent`/`paragraphSpacing*` are plain
  // per-paragraph override attrs now — preserve whatever the user set and
  // let the resolved style render when an attr is unset. Do not copy style
  // values into the attrs, or they would stick as stale overrides.
  if (element instanceof TextAlignCommand) {
    newattrs.align = node?.attrs?.align ?? null;
  } else if (element instanceof TextLineSpacingCommand) {
    newattrs.lineSpacing = node?.attrs?.lineSpacing ?? null;
  } else if (element instanceof ParagraphSpacingCommand) {
    newattrs.paragraphSpacingAfter =
      node?.attrs?.paragraphSpacingAfter ?? null;
    newattrs.paragraphSpacingBefore =
      node?.attrs?.paragraphSpacingBefore ?? null;
  } else if (element instanceof IndentCommand) {
    newattrs.indent = node?.attrs?.indent ?? null;
  }
  return newattrs;
}

type TableColumnCellStyleContext = {
  node: Node;
  opt?: number;
  restoreSelection?: boolean;
  startPos: number;
};

export function applyStyleForTableColumnCell(
  styleProp: Style,
  styleName: string,
  state: EditorState,
  tr: Transaction | Transform,
  context: TableColumnCellStyleContext
): Transaction | Transform {
  const {
    node,
    opt,
    restoreSelection = true,
    startPos,
  } = context;
  const loading = !styleProp;

  if (loading || !opt) {
    styleProp = getCustomStyleByName(styleName, state);
  }

  if (!styleProp?.styles) {
    if (isAllowedNode(node)) {
      tr = tr.setNodeMarkup(startPos, undefined, {
        ...node.attrs,
        styleName,
      });
    }
    return tr;
  }
  const _commands = getCustomStyleCommands(styleProp.styles);
  let newattrs = getUpdatedAttrs(node, styleProp, styleName);

  for (const element of _commands) {
    newattrs = applyCommandAttrs(element, node, styleProp, newattrs);
  }
  const originalSelectionPos = state.selection?.from;
  newattrs.id = null === newattrs.id ? '' : null;
  if (isAllowedNode(node)) {
    tr = tr.setNodeMarkup(startPos, undefined, newattrs);
  }
  if (restoreSelection && originalSelectionPos) {
    (tr as Transaction).setSelection(
      TextSelection.create(tr.doc, originalSelectionPos)
    );
  }

  return tr;
}

function applyStyleEx<T extends Transaction | Transform>(
  styleProp: Style,
  styleName: string,
  state: EditorState,
  tr: T,
  context: ApplyStyleContext
): T {
  const { startPos, opt } = context;
  let { endPos } = context;
  const loading = !styleProp;
  // Custom style is applied from menu the endpos is correct ie nodesize is calculating correct
  // when loading the document with a node having custom style the nodesize is one point less
  // to fix that added +1 to endpos
  const lastChild = tr.doc.nodeAt(endPos);
  endPos = null === lastChild ? endPos : endPos + 1;

  // Resolve styleProp early so we can detect no-ops before removing marks.
  if (loading || !opt) {
    styleProp = getCustomStyleByName(styleName, state);
  }

  if (styleProp?.styles) {
    tr = applystyleExt(styleProp, styleName, state, tr, context, endPos);
  } else {
    // No style — attr-only write (ADR-0002). User-applied marks are
    // preserved; clearing a style only changes `styleName`.
    tr = _setNodeAttribute(state, tr, startPos, endPos, {
      ...(context.node?.attrs ?? {}),
      styleName,
    }) as T;
  }
  return tr;
}

function applystyleExt<T extends Transaction | Transform>(
  styleProp: Style,
  styleName: string,
  state: EditorState,
  tr: T,
  context: ApplyStyleContext,
  endPos: number
): T {
  const _commands = getCachedStyleCommands(styleName, styleProp.styles);
  const { node, startPos } = context;
  let newattrs = { ...node.attrs };

  // `indent`/`indentPosition` are handled by the plain-attr override model:
  // the `indent` attr stays untouched (it only holds user overrides) and the
  // style's `indentPosition` renders via padding-left/text-indent.
  newattrs.styleName = styleName;

  // Phase 1: compute newattrs from style commands (attrs only, no marks yet)
  for (const element of _commands) {
    newattrs = applyCommandAttrs(element, node, styleProp, newattrs);
  }

  // ADR-0002: styles are rendered from the `styleName` paragraph attr and
  // CSS — there is no mark strip/re-add cycle and no `storedMarks`
  // juggling. If the attrs are unchanged there is nothing to do.
  if (shallowAttrsEqual(node.attrs, newattrs)) {
    return tr;
  }

  const originalSelectionPos = state.selection?.from;
  newattrs.id = null === newattrs.id ? '' : null;

  tr = _setNodeAttribute(
    state,
    tr,
    startPos,
    endPos,
    newattrs
  ) as T;
  if (state.selection && !state.selection.empty) {
    const newFrom = tr?.mapping?.map(state.selection.from);
    const newTo = tr?.mapping?.map(state.selection.to);
    (tr as Transaction)?.setSelection(
      TextSelection.create(tr.doc, newFrom, newTo)
    );
  } else if (originalSelectionPos) {
    (tr as Transaction).setSelection(
      TextSelection.create(tr.doc, originalSelectionPos)
    );
  }
  return tr;
}

// [FS] IRAD-1238 2021-03-08
// Fix: Shows alert message 'This Numberings breaks hierarchy, Previous levels are missing' on create styles
// if a numbering applied in editor.
function styleHasNumbering(style) {
  let hasNumbering = false;
  hasNumbering = style.styles.hasNumbering ? style.styles.hasNumbering : false;
  return hasNumbering;
}

// [FS] IRAD-1238 2021-03-08
// Check for the style with previous numbering level exists
function isValidHeirarchy(
  styleName /* New style to be applied */,
  level: number,
  state: EditorState
): boolean {
  const styleLevel = level > 0 ? level : getStyleLevel(styleName, state);
  // to find if the previous level of this level present
  const previousLevel = styleLevel - 1;
  return isPreviousLevelExists(previousLevel, state);
}

// [FS] IRAD-1213 2020-02-23
// Loop the whole document
// if any heirachy misses return true and keep the object in a global object
function hasMismatchHeirarchy(
  state: EditorState,
  tr: Transform,
  node /* The current node */,
  startPos: number,
  endPos: number,
  styleName? /* New style to be applied */
) {
  const styleLevel = Number(getStyleLevel(styleName || '', state));
  const currentLevel = getStyleLevel(node.attrs?.styleName, state);
  resetHierarchyNodes();
  const attrs = { ...node.attrs };
  attrs['styleName'] = styleName;
  collectHierarchyNodes(state, tr, startPos, endPos);

  const hasNoSurroundingHierarchy =
    nodesBeforeSelection.length === 0 && nodesAfterSelection.length === 0;
  if (hasNoSurroundingHierarchy) {
    setNewElementObject(attrs, startPos, 0, false);
  }

  const previousLevel = getLastHierarchyLevel(nodesBeforeSelection, state);
  let hasHeirarchyBroken =
    evaluatePreviousHierarchy(
      attrs,
      startPos,
      styleLevel,
      previousLevel,
      currentLevel,
      state
    ) || hasNoSurroundingHierarchy;

  const afterHierarchyResult = evaluateNextHierarchy(
    attrs,
    endPos,
    styleLevel,
    previousLevel,
    state
  );
  if (afterHierarchyResult !== null) {
    hasHeirarchyBroken = afterHierarchyResult;
  }

  return hasHeirarchyBroken;
}

function resetHierarchyNodes() {
  nodesBeforeSelection.splice(0);
  nodesAfterSelection.splice(0);
}

function collectHierarchyNodes(
  state: EditorState,
  tr: Transform,
  startPos: number,
  endPos: number
) {
  tr.doc.descendants((node, pos) => {
    if (!isAllowedNode(node)) {
      return;
    }

    const nodeStyleLevel = getStyleLevel(node.attrs.styleName, state);
    if (!nodeStyleLevel) {
      return;
    }

    if (pos < startPos) {
      nodesBeforeSelection.push({ pos, node });
    } else if (pos >= endPos) {
      nodesAfterSelection.push({ pos, node });
    }
  });
}

function getLastHierarchyLevel(
  nodeArray: NodeWithPos[],
  state: EditorState
): number | null {
  if (!nodeArray.length) {
    return null;
  }

  return Number(getStyleLevel(nodeArray.at(-1).node.attrs.styleName, state));
}

function evaluatePreviousHierarchy(
  attrs,
  startPos: number,
  styleLevel: number,
  previousLevel: number | null,
  currentLevel,
  state: EditorState
): boolean {
  if (null === previousLevel && null == currentLevel) {
    if (styleLevel !== 1) {
      setNewElementObject(attrs, startPos, null, false);
      return true;
    }
    return false;
  }

  const levelDiff = previousLevel ? styleLevel - previousLevel : styleLevel;
  if (levelDiff < 0) {
    const isAfter = nodesAfterSelection.length === 0;
    const previousSelectionLevel = isAfter
      ? getLastHierarchyLevel(nodesBeforeSelection, state)
      : previousLevel;
    setNewElementObject(attrs, startPos, previousSelectionLevel, isAfter);
    return true;
  }

  if (levelDiff > 0) {
    const selectedLevel =
      selectedNodes.length !== 1 && selectedNodes[0]
        ? Number(getStyleLevel(selectedNodes[0].node.attrs.styleName, state))
        : previousLevel;
    setNewElementObject(attrs, startPos, selectedLevel, false);
  }

  return false;
}

function evaluateNextHierarchy(
  attrs,
  endPos: number,
  styleLevel: number,
  previousLevel: number | null,
  state: EditorState
): boolean | null {
  if (!nodesAfterSelection.length) {
    return null;
  }

  const item = nodesAfterSelection[0];
  const nextLevel = Number(getStyleLevel(item.node.attrs.styleName, state));
  const levelDiff = styleLevel - nextLevel;

  if (styleLevel > 1 && levelDiff >= 0) {
    const previousNode = nodesBeforeSelection.at(-1);
    if (
      previousNode &&
      previousNode.node.attrs.styleName !== RESERVED_STYLE_NONE
    ) {
      return true;
    }
    setNewElementObject(attrs, item.pos, 0, false);
    return false;
  }

  if (0 === styleLevel) {
    setNewElementObject(attrs, endPos, previousLevel, true);
    return false;
  }

  if (levelDiff < 0) {
    setNewElementObject(attrs, endPos, styleLevel, true);
  }
  return true;
}

// [FS] IRAD-1387 2021-05-25
// Indent/deindent without heirachy break
export function allowCustomLevelIndent(
  tr: Transform,
  startPos: number,
  styleName: string,
  delta: number
) {
  const styleLevel = Number(getStyleLevel(styleName));
  const normalizedStartPos = startPos < 2 ? 2 : startPos - 1;
  if (delta > 0) {
    return scanIndentBefore(tr, normalizedStartPos, styleLevel);
  }
  return scanIndentAfter(tr, normalizedStartPos + 1, styleLevel);
}

function getResolvedParentNode(tr: Transform, index: number): Node | null {
  return tr.doc.resolve(index)?.parent || null;
}

function shouldSkipIndentNode(node: Node | null): boolean {
  return (
    !node ||
    !isAllowedNode(node) ||
    RESERVED_STYLE_NONE === node.attrs.styleName
  );
}

function scanIndentBefore(
  tr: Transform,
  startPos: number,
  styleLevel: number
): boolean {
  let index = startPos;

  while (index >= 0) {
    const node = getResolvedParentNode(tr, index);

    if (!node) {
      index--;
      continue;
    }

    if (shouldSkipIndentNode(node)) {
      index -= node.nodeSize || 0;
      continue;
    }

    const nodeStyleLevel = Number(getStyleLevel(node.attrs.styleName));

    if (nodeStyleLevel >= styleLevel || styleLevel - nodeStyleLevel === 1) {
      return true;
    }

    index -= node.nodeSize || 0;
  }

  return false;
}

function scanIndentAfter(
  tr: Transform,
  startPos: number,
  styleLevel: number
): boolean {
  let index = startPos;

  while (index < tr.doc.nodeSize - 2) {
    const node = getResolvedParentNode(tr, index);

    if (!node) {
      index++;
      continue;
    }

    if (shouldSkipIndentNode(node)) {
      index += node.nodeSize || 0;
      continue;
    }

    const nodeStyleLevel = Number(getStyleLevel(node.attrs.styleName));

    if (nodeStyleLevel >= styleLevel) {
      return true;
    }

    index += node.nodeSize || 0;
  }

  return false;
}

export function manageElementsAfterSelection(
  nodeArray: NodeWithPos[],
  state: EditorState,
  tr: Transform
): Transform {
  let selectedLevel = Number(MISSED_HEIRACHY_ELEMENT.previousLevel);
  let counter = 0;

  for (const item of nodeArray) {
    const update = updateElementAfterSelection(
      item,
      state,
      tr,
      selectedLevel,
      counter,
      nodeArray.length
    );
    tr = update.tr;
    selectedLevel = update.selectedLevel;
    counter = update.counter;
    if (update.shouldStop) {
      break;
    }
  }
  return tr;
}

function updateElementAfterSelection(
  item: NodeWithPos,
  state: EditorState,
  tr: Transform,
  selectedLevel: number,
  counter: number,
  nodeArrayLength: number
): {
  tr: Transform;
  selectedLevel: number;
  counter: number;
  shouldStop: boolean;
} {
  let nextSelectedLevel = selectedLevel;
  let nextCounter = counter;
  const subsequantLevel = Number(
    getStyleLevel(item.node.attrs.styleName, state)
  );

  if (subsequantLevel !== 0 && selectedLevel !== subsequantLevel) {
    if (subsequantLevel - selectedLevel > 1) {
      const nextLevel = subsequantLevel - 1;
      const style = getCustomStyleByLevel(nextLevel, state);
      if (style) {
        const newattrs = { ...item.node.attrs };
        newattrs.styleName = style.styleName;
        tr = tr.setNodeMarkup(item.pos, undefined, newattrs);
        nextSelectedLevel = nextLevel;
      }
      nextCounter++;
      return {
        tr,
        selectedLevel: nextSelectedLevel,
        counter: nextCounter,
        shouldStop: false,
      };
    }
    return {
      tr,
      selectedLevel: nextSelectedLevel,
      counter: nextCounter,
      shouldStop: true,
    };
  }

  if (subsequantLevel !== 0 && nextCounter === 0 && nodeArrayLength === 0) {
    const style = getCustomStyleByLevel(1, state);
    if (style) {
      const newattrs = { ...item.node.attrs };
      newattrs.styleName = style.styleName;
      tr = addElement(newattrs, state, tr, item.pos, false, 2, 0);
    }
  }

  return {
    tr,
    selectedLevel: nextSelectedLevel,
    counter: nextCounter,
    shouldStop: false,
  };
}
// check the styles with specified levels are defined
function checkLevlsAvailable(state: EditorState) {
  let isAvailable = true;
  if (MISSED_HEIRACHY_ELEMENT.attrs) {
    for (
      let index = 1;
      index < MISSED_HEIRACHY_ELEMENT.attrs.styleLevel;
      index++
    ) {
      const styleLevel = getCustomStyleByLevel(index, state);
      if (!styleLevel) {
        isAvailable = false;
        break;
      }
    }
  }
  return isAvailable;
}
// keep the position and node details in a global variable
function setNewElementObject(attrs, startPos, previousLevel, isAfter) {
  MISSED_HEIRACHY_ELEMENT.isAfter = isAfter;
  MISSED_HEIRACHY_ELEMENT.attrs = attrs;
  MISSED_HEIRACHY_ELEMENT.startPos = startPos;
  MISSED_HEIRACHY_ELEMENT.previousLevel = previousLevel;
}

export function insertParagraph(
  nodeAttrs: MutableAttrs,
  startPos: number,
  tr: Transform,
  index: number,
  state?: EditorState
): Transform {
  if (state?.schema && nodeAttrs) {
    const paragraph = state.schema.nodes[PARAGRAPH];
    // [FS] IRAD-1202 2021-02-15
    // Handle Numbering case for None styles.
    // Use the styleName to hold the style level.
    const customStyle = getCustomStyleByLevel(index, state);
    nodeAttrs = resetNodeAttrs(nodeAttrs, customStyle);
    const paragraphNode = paragraph.create(nodeAttrs, null, null);
    tr = tr.insert(startPos, Fragment.from(paragraphNode));
  }
  return tr;
}

// [FS] IRAD-1243 2021-05-05
// To reset the previous numbering custom style attribute values.
export function resetNodeAttrs(
  nodeAttrs: MutableAttrs,
  customStyle: Partial<Style> | Record<string, unknown> | null
): MutableAttrs {
  nodeAttrs.styleName = customStyle ? customStyle.styleName : '';
  nodeAttrs.indent = null;
  nodeAttrs.lineSpacing = null;
  return nodeAttrs;
}

export function addElementEx(
  nodeAttrs: MutableAttrs,
  state: EditorState,
  tr: Transform,
  startPos: number,
  after: boolean,
  previousLevel: number,
  currentLevel?: number
): AddElementResult {
  let level = 0;
  let counter = 0;
  const nextLevel = 0;
  if (after) {
    //SL-2
    addElementAfter(nodeAttrs, state, tr, startPos, nextLevel);
  } else {
    level = previousLevel ? previousLevel - 1 : 0;
    counter = currentLevel ?? 0;
  }

  for (let index = level; index > counter; index--) {
    tr = insertParagraph(nodeAttrs, startPos, tr, index, state);
  }
  return { tr, level, counter };
}

function addElement(
  nodeAttrs: MutableAttrs,
  state: EditorState,
  tr: Transform,
  startPos: number,
  isAfter: boolean,
  appliedLevel: number,
  currentLevel: number
): Transform {
  return addElementEx(
    nodeAttrs,
    state,
    tr,
    startPos,
    isAfter,
    appliedLevel,
    currentLevel
  ).tr;
}

export function addElementAfter(
  nodeAttrs: MutableAttrs,
  state: EditorState,
  tr: Transform,
  startPos: number,
  nextLevel: number
): Transform {
  const element = addElementEx(nodeAttrs, state, tr, startPos, true, nextLevel);
  if (element) {
    tr = element.tr;
    const { counter, level } = element;
    if (level === counter) {
      tr = insertParagraph(nodeAttrs, startPos, tr, 1, state);
    }
  }
  return tr;
}

export function getStyleLevel(
  styleName: string,
  source?: CustomStyleSource
) {
  let styleLevel = 0;
  if (undefined !== styleName && styleName) {
    const styleProp = getCustomStyleByName(styleName, source);
    if (
      styleProp?.styles?.styleLevel
      // FIX: show warning if we delete a custom style with bullet list which is already applied in doucment.
      // &&styleProp?.styles?.hasNumbering
    ) {
      styleLevel = styleProp.styles.styleLevel;
    } else if (styleName.includes(RESERVED_STYLE_NONE_NUMBERING)) {
      const indices = styleName.split(RESERVED_STYLE_NONE_NUMBERING);
      if (indices?.length === 2) {
        styleLevel = Number.parseInt(indices[1], 10);
      }
    }
  }
  return styleLevel;
}

// Need to change this function code duplicates with applyStyle()
export function applyLatestStyle(
  styleName: string,
  state: EditorState,
  tr: Transaction | Transform,
  context: ApplyStyleContext,
  style?: Style
): Transaction | Transform {
  return applyStyleEx(style, styleName, state, tr, context);
}

function isAllowedNode(node) {
  return (
    node.type.name === 'paragraph' ||
    node.type.name === 'enhanced_table_figure_notes'
  );
}

// [FS] IRAD-1088 2020-10-05
// set custom style for node
function _setNodeAttribute(
  _state: EditorState,
  tr: Transform,
  from: number,
  to: number,
  attribute
) {
  // Attribute writes require a Transaction; plain Transforms (mocks,
  // non-dispatch pipelines) cannot setNodeMarkup — skip gracefully.
  if (typeof (tr as Transaction).setNodeMarkup !== 'function') {
    return tr;
  }
  // Fast path: if the range covers a single allowed node, skip the
  // nodesBetween traversal and call setNodeMarkup directly.
  if (typeof tr.doc.nodeAt === 'function') {
    const node = tr.doc.nodeAt(from);
    if (node && isAllowedNode(node) && from + node.nodeSize >= to) {
      return tr.setNodeMarkup(from, undefined, attribute);
    }
  }
  tr.doc.nodesBetween(from, to, (node, startPos) => {
    if (isAllowedNode(node)) {
      tr = tr.setNodeMarkup(startPos, undefined, attribute);
    }
  });
  return tr;
}

// [FS] IRAD-1087 2020-10-14
// Apply selected styles to document
export function applyStyle(
  style: Style,
  styleName: string,
  state: EditorState,
  tr: Transaction | Transform
): Transaction | Transform {
  const { selection } = state;
  let startPos, endPos;
  let positions = [];
  if (selection instanceof CellSelection) {
    if (isColumnCellSelected(selection)) {
      positions = getSelectedCellPositions(selection);
    } else {
      // When selecting multiple cells
      const $anchor = selection.$anchorCell;
      const $head = selection.$headCell;

      const firstCell = $anchor.pos < $head.pos ? $anchor : $head;
      const lastCell = $anchor.pos < $head.pos ? $head : $anchor;
      startPos = firstCell.pos;
      endPos = lastCell.pos + lastCell.nodeAfter.nodeSize;
    }
  } else {
    startPos = selection.$from.before(
      selection.$from.depth === 0 ? 1 : selection.$from.depth
    );
    endPos = selection.$to?.end();
  }

  return applyStyleToEachNode(
    state,
    startPos,
    endPos,
    tr,
    style,
    styleName,
    positions
  );
}

// apply style to each selected node (when style applied to multiple paragraphs)
export function applyStyleToEachNode(
  state: EditorState,
  from: number,
  to: number,
  tr: Transaction | Transform,
  style: Style,
  styleName: string,
  positions: number[] = []
): Transaction | Transform {
  if (positions.length > 0) {
    for (const pos of positions) {
      const node = tr.doc.nodeAt(pos);
      findParagraphsInNode(node, pos, (paraNode, paraPos) => {
        if (
          node &&
          (paraNode.type.name === 'paragraph' ||
            paraNode.type.name === 'enhanced_table_figure_notes')
        ) {
          tr = applyStyleForTableColumnCell(
            style,
            styleName,
            state,
            tr,
            {
              node: paraNode,
              startPos: paraPos,
            }
          );
        }
      });
    }
  } else {
    tr.doc.nodesBetween(from, to, (node, startPos) => {
      if (node.type.name === 'paragraph') {
        // Issue fix: When style applied to multiple paragraphs, some of the paragraph's objectId found in deletedObjectId's
        tr = applyStyleEx(style, styleName, state, tr, {
          node,
          startPos,
          endPos: to,
        });
      }
    });
  }

  return tr;
}

//to get the selected node
export function getNode(
  _state: EditorState,
  from: number,
  to: number,
  tr: Transform
): Node | null {
  let selectedNode: Node | null = null;
  selectedNodes.splice(0);
  tr.doc.nodesBetween(from, to, (node, startPos) => {
    if (
      node.type.name === 'paragraph' ||
      node.type.name === 'enhanced_table_figure_notes'
    ) {
      selectedNode ??= node;
      selectedNodes.push({ pos: startPos, node });
    }
  });
  return selectedNode;
}

// [FS] IRAD-1176 2021-02-08
// update the editor doc with the modified style changes.
export function updateDocument(
  state: EditorState,
  tr: Transform,
  styleName: string,
  style: Style
) {
  const { doc } = state;
  doc.descendants((child, pos) => {
    const contentLen = child.content.size;
    if (haveEligibleChildren(child, styleName)) {
      tr = applyLatestStyle(
        child.attrs.styleName,
        state,
        tr,
        {
          node: child,
          startPos: pos,
          endPos: pos + contentLen + 1,
        },
        style
      );
    }
  });
  return tr;
}

// [FS] IRAD-1223 2021-03-01
// To check if the custom style have numbering and also used in the document
export function isCustomStyleAlreadyApplied(
  styleName: string,
  editorState: EditorState
) {
  let found = false;
  const { doc } = editorState;
  doc.nodesBetween(0, doc.nodeSize - 2, (node) => {
    if (node.content && node.content.size > 0) {
      const styleLevel = getStyleLevel(styleName, editorState);
      if (!found && 0 < styleLevel && node.attrs.styleName === styleName) {
        found = true;
      }
    }
  });
  return found;
}

function haveEligibleChildren(node: Node, styleName: string) {
  return node.type.name === 'paragraph' && styleName === node.attrs.styleName;
}

// [FS] IRAD-1350 2021-05-19
// To check the style have numbering
// blocks edit if the style is already applied in editor
export function isLevelUpdated(
  state: EditorState,
  styleName: string,
  style: Style
) {
  let bOK = false;
  // [FS] IRAD-1478 2021-06-24
  // this custom style (with numbering) already applied in editor
  if (isCustomStyleAlreadyApplied(styleName, state)) {
    // now need to check if user edits the numbering level , if yes then block modify the style
    const currentLevel = getStyleLevel(styleName, state);
    // [FS] IRAD-1496 2021-06-25
    // Fix: warning message not showing if deselect numbering and save
    if (
      (style?.styles &&
        currentLevel > 0 &&
        undefined !== style.styles.hasNumbering &&
        !style.styles.hasNumbering) ||
      (style?.styles && undefined === style?.styles?.styleLevel) ||
      style?.styles?.styleLevel !== currentLevel
    ) {
      bOK = true;
    }
  }
  return bOK;
}
