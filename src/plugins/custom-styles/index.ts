/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {
  Plugin,
  EditorState,
  TextSelection,
  Transaction,
} from '@tiptap/pm/state';
import { canJoin } from '@tiptap/pm/transform';
import {
  applyLatestStyle,
  applyStyleToEachNode,
} from './CustomStyleCommand';
import {
  getCustomStyleByName,
  CUSTOMSTYLE_PLUGIN_KEY,
  normalizeCustomStyles,
  syncCustomStyleRenderState,
} from './customStyle';
import type { CustomStylePluginState } from './customStyle';
import { RESERVED_STYLE_NONE } from './CustomStyleNodeSpec';
import { ensureNumberingStyleSheet } from './numberingStyleSheet';
import { findParentNodeClosestToPos } from 'prosemirror-utils';
import { Node, Schema, Slice } from '@tiptap/pm/model';
import { Extension } from '@tiptap/core';
import type { Style } from './StyleRuntime';
import {
  applyStoredTableStyleAtSelection,
} from '../../licit/extensions/tableEx/tableStyle';
import { CustomStyleMenuCommand } from './CustomStyleMenuCommand';
import { createBoldRunInPlugin } from './boldRunIn';
import type { CommandGroup } from '../../licit/ui/editorToolbarConfig';
import {
  createCustomStyleParagraphNodeViewFactory,
  type CustomStyleParagraphNodeView,
} from './customStyleNodeView';
import type { SetCustomStylesMeta } from './SetCustomStylesCommand';
export * from './StyleRuntime';
export {
  boldRunInLength,
  createBoldRunInPlugin,
  styleHasBoldRunIn,
} from './boldRunIn';
export { CustomStyleMenuCommand } from './CustomStyleMenuCommand';
export { CustomstyleDropDownCommand } from './CustomstyleDropDownCommand';
export {
  createSetCustomStylesTransaction,
  SetCustomStylesCommand,
  SET_CUSTOM_STYLES_ACTION,
} from './SetCustomStylesCommand';
export type { SetCustomStylesMeta } from './SetCustomStylesCommand';
export {
  CUSTOMSTYLE_PLUGIN_KEY,
  canEditCustomStyles,
  getCustomStylePluginState,
  getCustomStylesFromState,
  isCustomStyleNumberingHidden,
  normalizeCustomStyles,
} from './customStyle';
export type { CustomStylePluginState } from './customStyle';

const ENTERKEYCODE = 13;
const BACKSPACEKEYCODE = 8;
const DELETEKEYCODE = 46;
const ENTERKEY = 'Enter';
const BACKSPACEKEY = 'Backspace';
const DELETEKEY = 'Delete';
const PARA_POSITION_DIFF = 4;
const ATTR_STYLE_NAME = 'styleName';
const TABLE_STYLE_NAME_ATTRIBUTE = 'tableStyleName';
const ENHANCED_TABLE_FIGURE_BODY = 'enhanced_table_figure_body';
const DEFAULT_CHUNK_BUDGET_MS = 100;
const DEFAULT_CHUNK_IDLE_MS = 50;

export type CustomstylePluginOptions = {
  /** Initial synchronous custom-style list owned by the plugin. */
  styles?: Style[];
  /** Whether style create/edit actions are enabled. */
  canEditStyles?: boolean;
  /** Whether numbering should be hidden. */
  hideNumbering?: boolean;
  /** Notified after a command transaction replaces the plugin-owned list. */
  onStylesChange?: (styles: Style[]) => void;
  chunkBudgetMs?: number;
  chunkIdleMs?: number;
};

type CustomStyleView = Plugin['spec']['view'] extends (view: infer T) => unknown
  ? T & { input?: { lastKeyCode?: number } }
  : { state: EditorState; input?: { lastKeyCode?: number } };

type TrLike = Transaction | null;
type SliceLike = Slice | null;
type SliceNodeInfo = {
  pos: number;
  endPos: number;
  node: Node;
  styleName: string;
  isTable: boolean;
  hasParentAttrs: boolean;
  needsMarkup: boolean;
};
type StyleWithNextLine = {
  styleName?: string;
  styles?: {
    align?: unknown;
    indent?: unknown;
    indentPosition?: unknown;
    lineHeight?: string;
    nextLineStyleName?: string;
  };
};
type LooseState = {
  doc?: Node;
  selection?: EditorState['selection'];
  tr?: Transaction;
  schema?: Schema;
};
type LooseTr = Transaction | null;
type LooseView = {
  state?: EditorState;
  input?: { lastKeyCode?: number };
};
type CSView = CustomStyleView | LooseView | null;
type KeyInput = string | number | null | undefined;

/**
 * Returns `work` when it represents real document changes, otherwise
 * `fallback` (the caller's original tr, or null). Real PM transactions
 * expose a `steps` array — handing an empty appended transaction back
 * re-triggers appendTransaction on every pass forever, so step-less
 * results are suppressed. Transform mocks without a steps array are
 * returned as-is.
 */
function trIfChanged(work: LooseTr, fallback: LooseTr): LooseTr {
  if (!work) {
    return fallback;
  }
  if (Array.isArray(work.steps) && work.steps.length === 0) {
    return fallback;
  }
  return work;
}

function isBackspaceKey(key: KeyInput): boolean {
  return BACKSPACEKEY === key || BACKSPACEKEYCODE === key;
}

function isDeleteKey(key: KeyInput): boolean {
  return DELETEKEY === key || DELETEKEYCODE === key;
}

function isEnterKey(key: KeyInput): boolean {
  return ENTERKEY === key || ENTERKEYCODE === key;
}

function isEnhancedTableFigureBody(node?: Node | null): boolean {
  return node?.type?.name === ENHANCED_TABLE_FIGURE_BODY;
}

function isEnhancedTableFigureImageParagraph(
  paragraph?: Node | null,
  parentContainer?: Node | null
): boolean {
  return (
    paragraph?.type?.name === 'paragraph' &&
    paragraph.childCount === 1 &&
    paragraph.firstChild?.type?.name === 'image' &&
    isEnhancedTableFigureBody(parentContainer)
  );
}

function isSelectionInEnhancedTableFigureImageParagraph(
  selection?: EditorState['selection']
): boolean {
  const $from = selection?.$from;
  if (!$from || typeof $from.node !== 'function') {
    return false;
  }
  const paragraph = $from.parent ?? $from.node($from.depth);
  const parentContainer =
    $from.depth > 0 ? $from.node($from.depth - 1) : null;
  return isEnhancedTableFigureImageParagraph(paragraph, parentContainer);
}


const isNodeHasAttribute = (
  node: Node | null | undefined,
  attrName: string
): boolean => {
  return attrName in (node?.attrs || {});
};
const requiredAddAttr = (node: Node | null | undefined): boolean => {
  return (
    'paragraph' === node?.type?.name &&
    isNodeHasAttribute(node, ATTR_STYLE_NAME)
  );
};

export class CustomstylePlugin extends Plugin {
  constructor(options: CustomstylePluginOptions = {}) {
    let csview: CustomStyleView | null = null;
    let pendingKey: string | null = null;
    let firstTime = true;
    let loaded = false;
    // Per-instance chunked style-load state. These used to be module-level
    // globals, which made every editor instance share the same timer and
    // pasted slice: a second editor could steal/clear another's pending
    // batch and stall its chunked style load.
    let slice1: Slice | null = null;
    let styleChunkTimer: ReturnType<typeof setTimeout> | null = null;
    let styleChunkLastInteractionAt = 0;
    const chunkBudgetMs = options?.chunkBudgetMs ?? DEFAULT_CHUNK_BUDGET_MS;
    const chunkIdleMs = options?.chunkIdleMs ?? DEFAULT_CHUNK_IDLE_MS;
    const configuredStyles = normalizeCustomStyles(options.styles);
    const canEditStyles = options.canEditStyles ?? false;
    const hideNumbering = options.hideNumbering ?? false;
    const paragraphNodeViews = new Set<CustomStyleParagraphNodeView>();
    // Internal continuation position for time-based batched style application.
    // When non-null, appendTransaction knows it should resume from this pos.
    let resumePos: number | null = null;

    // Schedule the next time-based style batch. Uses setTimeout(0) to yield
    // to the browser (pending user input is processed first). During initial
    // load (no user interaction yet), batches fire ASAP. Once the user has
    // interacted, batches only fire after chunkIdleMs of idle time so active
    // editing is not interrupted.
    const scheduleNextChunk = (nextPos: number) => {
      if (!csview || typeof nextPos !== 'number') {
        return;
      }
      if (styleChunkTimer !== null) {
        clearTimeout(styleChunkTimer);
        styleChunkTimer = null;
      }
      const tick = () => {
        styleChunkTimer = null;
        if (!csview?.dispatch || (csview as { isDestroyed?: boolean }).isDestroyed) {
          return;
        }
        // During initial load (no interaction yet), dispatch immediately.
        // Once the user has interacted, wait for chunkIdleMs of idle time
        // before dispatching so we don't block active typing/editing.
        if (
          styleChunkLastInteractionAt > 0 &&
          Date.now() - styleChunkLastInteractionAt < chunkIdleMs
        ) {
          styleChunkTimer = setTimeout(tick, chunkIdleMs);
          return;
        }
        resumePos = nextPos;
        const hadFocus =
          typeof (csview as { hasFocus?: () => boolean }).hasFocus === 'function'
            ? (csview as { hasFocus: () => boolean }).hasFocus()
            : false;
        const continuationTr = (
          csview as { state: EditorState }
        ).state.tr.setMeta('addToHistory', false);
        (csview as { dispatch: (tr: Transaction) => void }).dispatch(continuationTr);
        if (
          hadFocus &&
          typeof (csview as { hasFocus?: () => boolean }).hasFocus === 'function' &&
          !(csview as { hasFocus: () => boolean }).hasFocus()
        ) {
          (csview as { focus: () => void }).focus();
        }
      };
      // setTimeout(0) yields to the browser — any pending input events are
      // processed before the callback fires.
      styleChunkTimer = setTimeout(tick, 0);
    };

    super({
      key: CUSTOMSTYLE_PLUGIN_KEY,
      state: {
        init() {
          loaded = false;
          firstTime = true;
          const initialState: CustomStylePluginState = {
            styles: [...configuredStyles],
            canEditStyles,
            hideNumbering,
          };
          syncCustomStyleRenderState(initialState);
          return initialState;
        },
        apply(
          tr: Transaction,
          prev: CustomStylePluginState | undefined
        ) {
          const meta = tr.getMeta(CUSTOMSTYLE_PLUGIN_KEY) as
            | SetCustomStylesMeta
            | undefined;
          if (meta?.type !== 'set-custom-styles' || !prev) {
            return prev;
          }
          const next: CustomStylePluginState = {
            ...prev,
            styles: [...meta.styles],
          };
          syncCustomStyleRenderState(next);
          return next;
        },
      },
      view: (view) => {
        // dummy plugin view so that EditorView is accessible when refreshing the document
        // to apply styles after getting the styles.
        csview = view;
        // Inject the configured numbering/negation stylesheet once.
        ensureNumberingStyleSheet(view?.dom?.ownerDocument);
        let lastStyleState = CUSTOMSTYLE_PLUGIN_KEY.getState(view.state);
        return {
          update: (updatedView) => {
            const nextStyleState = CUSTOMSTYLE_PLUGIN_KEY.getState(
              updatedView.state
            );
            if (nextStyleState !== lastStyleState) {
              const previousStyles = lastStyleState?.styles;
              lastStyleState = nextStyleState;
              for (const nodeView of paragraphNodeViews) {
                nodeView.refresh();
              }
              if (nextStyleState && nextStyleState.styles !== previousStyles) {
                options.onStylesChange?.([...nextStyleState.styles]);
              }
            }
          },
          destroy: () => {
            if (styleChunkTimer !== null) {
              clearTimeout(styleChunkTimer);
              styleChunkTimer = null;
            }
            resumePos = null;
          },
        };
      },

      props: {
        handlePaste(_view, _event, slice) {
          if ((slice.content as unknown as Slice)?.content[0]?.attrs) {
            slice1 = slice;
          }
          return false;
        },
        handleDOMEvents: {
          keydown(view, event) {
            styleChunkLastInteractionAt = Date.now();
            csview = view;
            pendingKey = event.key;
          },
          keyup(_view, event) {
            if (pendingKey === event.key) {
              pendingKey = null;
            }
          },
          mousedown(view) {
            styleChunkLastInteractionAt = Date.now();
            csview = view;
            return false;
          },
          focus(view) {
            styleChunkLastInteractionAt = Date.now();
            csview = view;
            return false;
          },
          blur() {
            pendingKey = null;
          },
        },
        nodeViews: {
          paragraph: createCustomStyleParagraphNodeViewFactory(
            paragraphNodeViews
          ),
        },
      },
      appendTransaction: (transactions, prevState, nextState) => {
        let tr: TrLike = null;
        const ref = { firstTime, loaded, currentKey: pendingKey };
        const isChunking = resumePos !== null;
        if (!loaded || isChunking) {
          const startPos = isChunking ? resumePos : 0;
          if (isChunking) {
            resumePos = null;
          }
          tr = onInitAppendTransaction(
            ref,
            tr,
            nextState,
            startPos,
            chunkBudgetMs,
            scheduleNextChunk
          );
          if (tr?.docChanged) {
            tr.setMeta('styleInitialLoad', true);
          }
        } else if (isDocChanged(transactions)) {
          // Avoid infinite recursion: skip when any plugin-generated update already is present.

          tr = onUpdateAppendTransaction(
            ref,
            tr,
            nextState,
            prevState,
            csview,
            transactions,
            slice1
          );
          pendingKey = null;
        }
        firstTime = ref.firstTime;
        loaded = ref.loaded;
        if (tr?.docChanged) {
          slice1 = null;
        }
        return tr;
      },
    });
  }

  static setLevelCounter(styleCounter) {
    document.documentElement.style.counterSet = `C1 ${styleCounter - 1}`;
  }

  /**
   * Toolbar button contribution — the custom-styles selector, matching the
   * legacy plugin contract consumed by the toolbar's `initButtonCommands`
   * scan.
   */
  initButtonCommands(): CommandGroup {
    return { Styles: STYLES_MENU_COMMAND };
  }
}

const STYLES_MENU_COMMAND = new CustomStyleMenuCommand();

/**
 * Options for {@link CustomstyleExtension}.
 */
export interface CustomstyleExtensionOptions {
  /** Initial synchronous custom-style list owned by the plugin. */
  styles?: Style[];
  /** Whether style create/edit actions are enabled. */
  canEditStyles?: boolean;
  /** Whether numbering should be hidden. */
  hideNumbering?: boolean;
  /** Notified after a command transaction replaces the plugin-owned list. */
  onStylesChange?: (styles: Style[]) => void;
  /** Time budget per style-application chunk (ms). */
  chunkBudgetMs?: number;
  /** Idle delay between chunks once the user has interacted (ms). */
  chunkIdleMs?: number;
}

/**
 * Tiptap extension form of the custom-styles plugin.
 *
 * The underlying ProseMirror plugin is unchanged — this only converts
 * registration to the Tiptap extension API (ADR-0001). Schema concerns
 * (`styleName` attr, style DOM rendering) now live in the paragraph
 * extension.
 */
export const CustomstyleExtension = Extension.create<CustomstyleExtensionOptions>(
  {
    name: 'customstyle',

    addOptions() {
      return {
        styles: [],
        canEditStyles: false,
        hideNumbering: false,
        chunkBudgetMs: DEFAULT_CHUNK_BUDGET_MS,
        chunkIdleMs: DEFAULT_CHUNK_IDLE_MS,
        onStylesChange: undefined,
      };
    },

    addProseMirrorPlugins() {
      const {
        styles,
        canEditStyles,
        hideNumbering,
        onStylesChange,
        chunkBudgetMs,
        chunkIdleMs,
      } = this.options;
      return [
        new CustomstylePlugin({
          styles,
          canEditStyles,
          hideNumbering,
          onStylesChange,
          chunkBudgetMs,
          chunkIdleMs,
        }),
        createBoldRunInPlugin(),
      ];
    },
  }
);

export function onInitAppendTransaction(
  ref: { loaded?: boolean; firstTime?: boolean },
  tr: LooseTr,
  nextState: LooseState,
  startPos: number = 0,
  budgetMs: number = DEFAULT_CHUNK_BUDGET_MS,
  scheduleNext: ((nextPos: number) => void) | null = null
): LooseTr {
  // Styles are synchronous plugin configuration, so the first post-init
  // transaction can always complete the initial normalization pass — even
  // when the configured list is intentionally empty.
  ref.loaded = true;
  if (ref.loaded) {
    const result = applyStylesTimeBatched(nextState, startPos, budgetMs);
    if (!result.done && scheduleNext) {
      // Continue batched style application asynchronously so host app
      // focus/update work does not break the appendTransaction chain.
      scheduleNext(result.lastPos);
    }
    // A step-less batch result still produces a transaction — returning
    // it dispatches an empty transaction every appendTransaction pass.
    tr = trIfChanged(result.tr, null);
  }

  return tr;
}

export function onUpdateAppendTransaction(
  ref: { firstTime?: boolean; loaded?: boolean; currentKey?: KeyInput },
  tr: LooseTr,
  nextState: EditorState,
  prevState: EditorState,
  csview: CSView,
  transactions: readonly Transaction[],
  slice1: SliceLike
): LooseTr {
  tr = applyStyleForEmptyParagraph(nextState, tr);
  ref.firstTime = false;

  tr = handleUpdateKeyStyling(
    prevState,
    nextState,
    tr,
    csview,
    ref.currentKey
  );

  const isPaste = transactions.length && transactions[0].getMeta('paste');
  tr = handlePasteUpdateStyling(
    isPaste,
    slice1,
    prevState,
    nextState,
    csview,
    tr
  );
  if (isPaste) {
    tr = applyStoredTableStyleAtSelection(
      nextState,
      tr ?? nextState.tr
    ) as unknown as Transaction;
  }

  return tr;
}

function handleUpdateKeyStyling(
  prevState: LooseState,
  nextState: LooseState,
  tr: LooseTr,
  csview: CSView,
  currentKey?: KeyInput
): LooseTr {
  if (!csview) {
    return tr;
  }

  let lastKey = currentKey ?? csview.input?.lastKeyCode;
  if (currentKey === null) {
    lastKey = null;
  }

  if (isBackspaceKey(lastKey)) {
    const updatedTr = handleBackspaceStyleUpdate(prevState, nextState, tr);
    if (updatedTr) {
      return updatedTr;
    }
  }

  if (isDeleteKey(lastKey)) {
    const updatedTr = handleDeleteStyleUpdate(prevState, nextState, tr);
    if (updatedTr) {
      return updatedTr;
    }
  }

  if (!isEnterKey(lastKey)) {
    return tr;
  }

  // `tr` may be null when earlier helpers made no changes — fall back to
  // the state's own selection for the cursor check.
  const selection = tr?.selection ?? nextState.selection;
  if (
    selection &&
    selection.$from.start() === selection.$from.end()
  ) {
    return applyStyleForNextParagraph(prevState, nextState, tr, csview, lastKey);
  }
  return tr;
}

function handleBackspaceStyleUpdate(
  prevState: LooseState,
  nextState: LooseState,
  tr: LooseTr
): LooseTr | null {

  const paraPositionDiff = prevState.selection.from - nextState.selection.from;
  if (paraPositionDiff !== 2 && paraPositionDiff !== 0) {
    return null;
  }

  const selectionHead = tr?.selection?.$head ?? nextState.selection?.$head;
  if (!selectionHead) {
    return tr;
  }

  const para = findCurrentParagraph(selectionHead, nextState.schema);
  if (!para) {
    return tr;
  }

  return reapplyParagraphStyle(nextState, tr, para);
}

function handleDeleteStyleUpdate(
  prevState: LooseState,
  nextState: LooseState,
  tr: LooseTr
): LooseTr | null {
  if (!isDeleteParagraphJoin(prevState, nextState)) {
    return null;
  }

  const selectionHead = tr?.selection?.$head;
  if (!selectionHead) {
    return tr;
  }

  const para = findCurrentParagraph(selectionHead, nextState.schema);
  if (!para) {
    return tr;
  }

  return reapplyParagraphStyle(nextState, tr, para);
}

function isDeleteParagraphJoin(
  prevState: LooseState,
  nextState: LooseState
): boolean {
  const prevSelection = prevState.selection;
  const nextSelection = nextState.selection;
  const $from = prevSelection?.$from;

  if (
    !prevState.doc ||
    !prevSelection?.empty ||
    !nextSelection?.empty ||
    !$from ||
    $from.depth === 0 ||
    prevSelection.from !== nextSelection.from
  ) {
    return false;
  }

  if ($from.parentOffset !== $from.parent.content.size) {
    return false;
  }

  return canJoin(prevState.doc, $from.after());
}

function findCurrentParagraph(selectionHead, schema) {
  return findParentNodeClosestToPos(selectionHead, (node: Node) => {
    return node.type === schema.nodes.paragraph;
  });
}

function reapplyParagraphStyle(
  nextState: LooseState,
  tr: LooseTr,
  para
): LooseTr {
  tr ??= nextState.tr;
  let styleName = para.node.attrs.styleName;
  if (RESERVED_STYLE_NONE === styleName || undefined === styleName) {
    const newattrs = { ...para.node.attrs, styleName: RESERVED_STYLE_NONE };
    tr = tr.setNodeMarkup(para.pos, undefined, newattrs);
    styleName = RESERVED_STYLE_NONE;
  }

  tr = applyLatestStyle(styleName, nextState as EditorState, tr, {
    node: para.node,
    startPos: para.pos,
    endPos: para.pos + para.node.nodeSize - 1,
  }) as Transaction;

  return tr.setSelection(
    TextSelection.create(tr.doc, nextState.selection.from)
  );
}

function handlePasteUpdateStyling(
  isPaste,
  slice1: SliceLike,
  prevState: LooseState,
  nextState: LooseState,
  csview: CSView,
  tr: LooseTr
): LooseTr {
  if (!isPaste) {
    return tr;
  }

  if (slice1 && slice1.content.childCount > 20) {
    tr = applyMinimalPasteStyling(slice1, prevState, nextState, csview, tr);
  } else if (slice1) {
    tr = optimizedPasteHandler(slice1, prevState, nextState, csview, tr);
  }

  return tr?.scrollIntoView();
}

// NEW: Minimal styling for large pastes
function applyMinimalPasteStyling(
  slice1: SliceLike,
  prevState: LooseState,
  nextState: LooseState,
  _csview: CSView,
  tr: LooseTr
): LooseTr {
  // Only set styleName attributes without calling expensive style functions
  const demoPos = prevState.selection.from;
  const parentNode = prevState.doc.resolve(demoPos).parent;
  const defaultStyle = parentNode.attrs?.styleName ?? RESERVED_STYLE_NONE;

  // The pasted top-level nodes occupy consecutive sibling slots in the
  // updated document, starting at the block that held the paste selection
  // (the first slice node merges into that block). Resolve each target
  // position from the actual sibling chain — skipped (table/doc) slice
  // nodes still consume a slot, so the previous `pos += nodeSize` walk
  // drifted out of alignment and styled the wrong nodes.
  const $from = prevState.selection?.$from;
  const startPos = $from?.before($from.depth === 0 ? 1 : $from.depth);
  const $pos =
    startPos === undefined ? null : nextState.doc.resolve(startPos);
  if (!$pos) {
    return tr;
  }
  tr ??= nextState.tr;
  const container = $pos.parent;
  let index = $pos.index();

  // Just set attributes, skip applyLatestStyle and applyStyleToEachNode
  forEachSliceNode(slice1, (sliceNode) => {
    if (index >= container.childCount) {
      return;
    }
    const targetNode = container.child(index);
    const targetPos = $pos.posAtIndex(index);
    index++;
    if (sliceNode.type.name === 'table' || sliceNode.type.name === 'doc') {
      return;
    }

    const styleName = sliceNode.attrs?.styleName ?? defaultStyle;
    const newattrs = { ...targetNode.attrs, styleName };

    // Only set markup, skip expensive style application
    tr = tr.setNodeMarkup(targetPos, undefined, newattrs);
  });

  return tr;
}

// OPTIMIZED: For small pastes - batch all markup changes first
function optimizedPasteHandler(
  slice1: SliceLike,
  prevState: LooseState,
  nextState: LooseState,
  csview: CSView,
  tr: LooseTr
): LooseTr {
  const demoPos = prevState.selection.from;
  const parentNode = prevState.doc.resolve(demoPos).parent;
  const hasParentAttrs = !!parentNode.content?.content[0]?.attrs;

  const currentPos = csview.state.selection.$from.before(
    csview.state.selection.$from.depth === 0
      ? 1
      : csview.state.selection.$from.depth
  );

  // STEP 1: Collect node information
  const nodeInfos = collectNodeInfos(
    slice1,
    demoPos,
    hasParentAttrs,
    currentPos,
    csview,
    nextState,
    parentNode
  );

  // STEP 2: Apply fast markups first
  tr = applyAllMarkups(nodeInfos, tr);

  // STEP 3 & 4: Group by style and apply styles per group
  tr = applyGroupedStyles(nodeInfos, nextState, tr);

  return tr;
}

function collectNodeInfos(
  slice: SliceLike,
  demoPos: number,
  hasParentAttrs: boolean,
  startPos: number,
  csview: CSView,
  nextState: LooseState,
  parentNode: Node
): SliceNodeInfo[] {
  const infos: SliceNodeInfo[] = [];
  let currentPos = startPos;

  forEachSliceNode(slice, (sliceNode, index) => {
    if (sliceNode.type.name === 'table' || sliceNode.type.name === 'doc') {
      return;
    }

    const currentNode =
      index === 0
        ? csview.state.tr.doc.nodeAt(currentPos)
        : csview.state.tr.doc.nodeAt(demoPos);

    if (index === 0 && !hasParentAttrs && currentNode?.type?.name !== 'table') {
      currentPos = csview.state.selection.from - 1;
    }

    const targetNode = nextState.tr.doc.nodeAt(currentPos);
    if (!targetNode) {
      return;
    }

    const endPos = currentPos + targetNode.nodeSize;

    let styleName: string;
    if (hasParentAttrs) {
      styleName = parentNode.attrs.styleName ?? RESERVED_STYLE_NONE;
    } else if (currentNode?.type?.name === 'table') {
      styleName = sliceNode.attrs.styleName ?? RESERVED_STYLE_NONE;
    } else {
      styleName =
        null === sliceNode?.attrs?.styleName
          ? targetNode?.attrs?.styleName
          : sliceNode?.attrs?.styleName;
      styleName = styleName ?? RESERVED_STYLE_NONE;
    }

    infos.push({
      pos: currentPos,
      endPos:
        hasParentAttrs || currentNode?.type?.name === 'table'
          ? endPos
          : endPos - 1,
      node: targetNode,
      styleName,
      isTable: currentNode?.type?.name === 'table',
      hasParentAttrs,
      needsMarkup: !hasParentAttrs && currentNode?.type?.name !== 'table',
    });

    currentPos = endPos;
  });

  return infos;
}

function applyAllMarkups(nodeInfos: SliceNodeInfo[], tr: LooseTr): LooseTr {
  for (const info of nodeInfos) {
    if (info.needsMarkup) {
      const newattrs = { ...info.node.attrs, styleName: info.styleName };
      tr = tr.setNodeMarkup(info.pos, undefined, newattrs);
    }
  }
  return tr;
}

function applyGroupedStyles(
  nodeInfos: SliceNodeInfo[],
  nextState: LooseState,
  tr: LooseTr
): LooseTr {
  const styleGroups = new Map<string, SliceNodeInfo[]>();
  for (const info of nodeInfos) {
    const key = `${info.styleName}-${info.hasParentAttrs}`;
    if (!styleGroups.has(key)) {
      styleGroups.set(key, []);
    }
    styleGroups.get(key).push(info);
  }

  const opt = 1;
  for (const infos of styleGroups.values()) {
    const info = infos[0];
    if (info.hasParentAttrs) {
      const styleProp = getCustomStyleByName(
        info.styleName,
        nextState as EditorState
      );
      for (const nodeInfo of infos) {
        tr = applyStyleToEachNode(
          nextState as EditorState,
          nodeInfo.pos,
          nodeInfo.endPos,
          tr,
          styleProp,
          info.styleName
        ) as Transaction;
      }
    } else {
      for (const nodeInfo of infos) {
        tr = applyLatestStyle(
          info.styleName ?? '',
          nextState as EditorState,
          tr,
          {
            node: nodeInfo.node,
            startPos: nodeInfo.pos,
            endPos: nodeInfo.endPos,
            opt,
          },
          null
        ) as Transaction;
      }
    }
  }

  return tr;
}

function forEachSliceNode(
  slice: SliceLike,
  callback: (node: Node, index: number) => void
): void {
  const content = slice?.content;
  if (!content) {
    return;
  }
  if (typeof content.forEach === 'function') {
    const size = content.childCount;
    for (let i = 0; i < size; i++) {
      const node = content.child(i);
      callback(node, i);
    }
    return;
  }
  if (Array.isArray(content?.content)) {
    for (const [index, item] of content.content.entries()) {
      callback(item, index);
    }
    return;
  }
  if (Array.isArray(content)) {
    for (const [index, item] of (content as Node[]).entries()) {
      callback(item, index);
    }
  }
}

//LIC-254 Create new line by placing cursor at the beginning of a paragraph applies the current style instead of Normal style
export function applyStyleForPreviousEmptyParagraph(
  nextState: LooseState,
  tr: LooseTr
): LooseTr {
  const selection = tr.selection;
  if (selection.$from.parentOffset === 0) {
    const previousNodeEndPos = selection.$anchor.pos - 1;
    const prevNode = nextState.doc.resolve(previousNodeEndPos).nodeBefore;
    if (prevNode) {
      const style = getCustomStyleByName(
        prevNode.attrs.styleName,
        nextState as EditorState
      );
      const emptyParaStyleName =
        prevNode.attrs.styleName === style?.styles?.nextLineStyleName
          ? prevNode?.attrs?.styleName
          : RESERVED_STYLE_NONE;
      const previousNodeStartPos = Math.max(
        previousNodeEndPos - prevNode.nodeSize,
        0
      );
      tr = applyLatestStyle(
        emptyParaStyleName,
        nextState as EditorState,
        tr,
        {
          node: prevNode,
          startPos: previousNodeStartPos,
          endPos:
            previousNodeStartPos +
            (prevNode.content?.size ?? Math.max(prevNode.nodeSize - 2, 0)),
        },
        null
      ) as Transaction;
    }
  }
  return tr;
}

// Apply styles using a time-based budget. Processes nodes from startPos until
// the time budget (budgetMs) is exhausted, then returns the last processed
// position so the caller can schedule the next batch.
export function applyStylesTimeBatched(
  state: LooseState,
  startPos: number = 0,
  budgetMs: number = DEFAULT_CHUNK_BUDGET_MS
): { tr: Transaction; lastPos: number; done: boolean } {
  let tr = state.tr ?? null;
  if (!tr?.doc?.content) {
    return { tr: null, lastPos: startPos, done: true };
  }
  const docSize = tr.doc.content.size;
  const startTime = Date.now();
  let lastPos = startPos;
  let stopped = false;

  tr.doc.nodesBetween(startPos, docSize, (child: Node, pos: number) => {
    if (stopped || pos < startPos) {
      return true;
    }
    // Check time budget after each eligible node. If exceeded, stop
    // processing — remaining nodes will be handled in the next batch.
    if (Date.now() - startTime >= budgetMs) {
      stopped = true;
      return false;
    }

    const contentLen = child.content.size;
    if (haveEligibleChildren(child, contentLen)) {
      const docLen = tr.doc.content.size;
      const end = Math.min(pos + contentLen, docLen);
      const styleName = child.attrs?.styleName ?? RESERVED_STYLE_NONE;
      tr = applyLatestStyle(styleName, state as EditorState, tr, {
        node: child,
        startPos: pos,
        endPos: end,
      }) as Transaction;
      lastPos = Math.max(lastPos, pos + child.nodeSize);
      // Don't descend into the paragraph's inline/text children —
      // applyLatestStyle already handled its content.
      return false;
    }
    return true;
  });

  const done = !stopped;
  return {
    tr,
    lastPos: done ? docSize : lastPos,
    done,
  };
}

function validateStyleName(node: Node | null | undefined): boolean {
  return 'styleName' in (node?.attrs || {});
}

export function applyStyleForEmptyParagraph(
  nextState: LooseState,
  tr: LooseTr
): LooseTr {
  const opt = 1;
  const inputTr = tr;
  let work = tr ?? nextState.tr;
  if (!work) {
    return inputTr;
  }
  if (isSelectionInEnhancedTableFigureImageParagraph(nextState.selection)) {
    return inputTr;
  }
  const startPos = nextState.selection?.$from.before(
    nextState.selection?.$from.depth === 0
      ? 1
      : nextState.selection?.$from.depth
  );
  const endPos = nextState.selection?.$to?.end();

  const node = nextState.tr?.doc?.nodeAt(startPos);
  const style = getCustomStyleByName(
    node?.attrs?.styleName,
    nextState as EditorState
  );
  if (!style?.styles?.isList) {
    if (validateStyleName(node)) {
      if (
        node.content?.content &&
        0 < node.content.content.length &&
        0 === node.content.content[0].marks?.length
      ) {
        work = applyLatestStyle(
          node.attrs.styleName ?? RESERVED_STYLE_NONE,
          nextState as EditorState,
          work,
          {
            node,
            startPos,
            endPos,
            opt,
          },
          null
        ) as Transaction;
      }
    }
  }
  // Returning a transaction with no steps re-dispatches an empty
  // transaction on every appendTransaction pass — only hand back a tr
  // that actually changed the document (or the one the caller gave us).
  return trIfChanged(work, inputTr);
}

export function applyStyleForNextParagraph(
  prevState: LooseState,
  nextState: LooseState,
  tr: LooseTr,
  view: CSView,
  currentKey?: KeyInput
): LooseTr {
  if (!nextState?.selection) {
    return tr;
  }

  const { $from } = nextState.selection;
  if (!view || !isNewParagraph(prevState, nextState, view, currentKey)) {
    // Returning null here used to drop every step the earlier helpers had
    // already recorded on `tr` — always propagate the incoming tr.
    return tr;
  }

  const context = getNextParagraphStyleContext(prevState, nextState, $from);
  if (!context) {
    return tr;
  }
  // Select style for next line not working continuously for more that 2 paragraphs
  const workingTr =
    typeof tr?.setNodeMarkup === 'function' ? tr : nextState.tr;
  if (typeof workingTr?.setNodeMarkup !== 'function') {
    return tr;
  }
  return workingTr.setNodeMarkup(
    context.nextNodePos,
    undefined,
    context.attrs
  );
}

function getNextParagraphStyleContext(
  prevState: LooseState,
  nextState: LooseState,
  $from: EditorState['selection']['$from']
): {
  attrs: Record<string, unknown>;
  nextNode: Node;
  nextNodePos: number;
  styleName: string;
} | null {
  const prevParagraph = findPreviousParagraph($from);
  if (!requiredAddAttr(prevParagraph)) {
    return null;
  }

  const nextNodePos = nextState.selection.from - 1;
  const nextNode = nextState.doc.nodeAt(nextNodePos);
  if (!isActiveNextParagraph(nextNode, nextNodePos, prevState, nextState)) {
    return null;
  }

  const tableStyleName = getEnclosingTableStyleName($from);
  const style = tableStyleName
    ? getTableContinuationStyle(tableStyleName, nextState as EditorState)
    : getCustomStyleByName(
      prevParagraph.attrs.styleName,
      nextState as EditorState
    );
  if (!style?.styles?.nextLineStyleName) {
    return null;
  }

  const attrs = getNextParagraphAttrs(
    prevParagraph,
    style,
    prevState,
    nextState,
    $from
  );
  const styleName =
    tableStyleName ?? getNextParagraphStyleName(style, $from);
  if (tableStyleName) {
    attrs.styleName = tableStyleName;
  }
  return { attrs, nextNode, nextNodePos, styleName };
}

function getEnclosingTableStyleName(
  $from: EditorState['selection']['$from']
): string | null {
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth);
    if (node.type.name !== 'table') {
      continue;
    }

    if (node.attrs?.vignette === true || node.attrs?.vignette === 'true') {
      return null;
    }

    const styleName = node.attrs?.[TABLE_STYLE_NAME_ATTRIBUTE];
    return typeof styleName === 'string' && styleName
      ? resetTheDefaultStyleNameToNone(styleName)
      : null;
  }

  return null;
}

function getTableContinuationStyle(
  styleName: string,
  state: EditorState
): StyleWithNextLine {
  const style = getCustomStyleByName(styleName, state) as StyleWithNextLine | null;

  return {
    ...style,
    styleName,
    styles: {
      ...style?.styles,
      nextLineStyleName: styleName,
    },
  };
}

function isActiveNextParagraph(
  nextNode: Node | null | undefined,
  nextNodePos: number,
  prevState: LooseState,
  nextState: LooseState
): nextNode is Node {
  return (
    nextNode?.type.name === 'paragraph' &&
    nextNodePos >= prevState.selection.from &&
    nextNodePos <= nextState.selection.from
  );
}

function getNextParagraphAttrs(
  prevParagraph: Node,
  style,
  prevState: LooseState,
  nextState: LooseState,
  $from: EditorState['selection']['$from']
): Record<string, unknown> {
  let attrs: Record<string, unknown> = {
    styleName: prevParagraph.attrs.styleName,
    indent: prevParagraph.attrs.indent,
    align: prevParagraph.attrs.align,
  };

  if (!isInsideListItem($from)) {
    attrs = setNodeAttrs(
      resetTheDefaultStyleNameToNone(style.styles.nextLineStyleName),
      attrs,
      nextState as EditorState
    );
  }

  return applyListIndent(attrs, style, prevState);
}

function applyListIndent(
  attrs: Record<string, unknown>,
  style,
  prevState: LooseState
): Record<string, unknown> {
  if (style.styles.isList !== true) {
    return attrs;
  }

  const posList = prevState.selection.from - 1;
  const listNode = prevState.doc.nodeAt(posList);
  if (!listNode) {
    return attrs;
  }

  if (listNode.isText === false) {
    attrs.indent = listNode.attrs.indent;
    return attrs;
  }

  const listNodeAlt = prevState.doc.nodeAt(posList - listNode.nodeSize);
  attrs.indent = listNodeAlt?.attrs?.indent;
  return attrs;
}

function getNextParagraphStyleName(
  style: StyleWithNextLine,
  $from: EditorState['selection']['$from']
): string {
  if (isInsideListItem($from)) {
    return style.styleName ?? RESERVED_STYLE_NONE;
  }
  return style.styles?.nextLineStyleName ?? RESERVED_STYLE_NONE;
}

function isInsideListItem($from: EditorState['selection']['$from']): boolean {
  // `node(-1)` resolves to node(depth - 1); at depth 0 there is no such
  // ancestor and PM throws, so guard before indexing.
  return (
    $from.depth > 0 && $from.node(-1)?.type?.name === 'list_item'
  );
}

function findPreviousParagraph(
  $from: EditorState['selection']['$from']
): Node | null {
  const prevParagraph: Node | null = null;

  // Traverse up to find the previous paragraph
  for (let i = $from?.depth; i > 0; i--) {
    const parent = $from.node(i - 1); // Get parent node
    const index = $from.index(i - 1); // Get index of the current node in its parent

    // Traverse backwards within the parent
    for (let j = index - 1; j >= 0; j--) {
      const beforeNode = parent.child(j);
      if (beforeNode.type.name === 'paragraph') {
        return beforeNode; // Found previous paragraph
      } else if (beforeNode.isBlock) {
        // If it's a block node, check inside it
        const found = findLastParagraph(beforeNode);
        if (found) return found;
      }
    }
  }

  return prevParagraph;
}

/*
 * Finds the last paragraph inside a given node (e.g., inside a list item).
 */
function findLastParagraph(node: Node | null | undefined): Node | null {
  if (!node?.isBlock) return null;

  for (let i = node.childCount - 1; i >= 0; i--) {
    const child = node.child(i);
    if (child.type.name === 'paragraph') return child;
    if (child.isBlock) {
      const found = findLastParagraph(child);
      if (found) return found;
    }
  }
  return null;
}

export function resetTheDefaultStyleNameToNone(styleName: string): string {
  if ('Default' === styleName) {
    styleName = RESERVED_STYLE_NONE;
  }
  return styleName;
}

// [FS] IRAD-1217 2021-02-24
// get the style object using the nextlineStyleName and set the attribute values to the node.
export function setNodeAttrs(
  nextLineStyleName: string,
  newattrs: Record<string, unknown>,
  state?: EditorState
): Record<string, unknown> {
  if (!nextLineStyleName) {
    return newattrs;
  }

  const nextLineStyle = getCustomStyleByName(nextLineStyleName, state);
  if (nextLineStyle?.styles) {
    return applyNextLineStyleAttrs(newattrs, nextLineStyleName, nextLineStyle);
  }

  if (RESERVED_STYLE_NONE === nextLineStyleName) {
    return resetNodeAttrs(newattrs, nextLineStyleName);
  }

  return newattrs;
}

function applyNextLineStyleAttrs(
  newattrs: Record<string, unknown>,
  nextLineStyleName: string,
  _nextLineStyle: StyleWithNextLine
): Record<string, unknown> {
  newattrs.styleName = nextLineStyleName;
  if (newattrs.innerLink) {
    newattrs.innerLink = null;
  }
  // `align`/`lineSpacing`/`indent` are plain per-paragraph override attrs now
  // (resolved from the style at render time) — do not copy style values into
  // them, or they would stick as stale overrides.
  return newattrs;
}

function resetNodeAttrs(
  newattrs: Record<string, unknown>,
  nextLineStyleName: string
): Record<string, unknown> {
  newattrs.styleName = nextLineStyleName;
  newattrs.indent = null;
  newattrs.lineSpacing = null;
  newattrs.align = 'left';
  return newattrs;
}

function isNewParagraph(
  prevState: LooseState,
  nextState: LooseState,
  view: CSView,
  currentKey?: KeyInput
): boolean {
  let bOk = false;
  const key = currentKey ?? view.input?.lastKeyCode;
  if (isEnterKey(key)) {
    const delta = nextState.selection.from - prevState.selection.from;
    // Only treat as a new paragraph when selection actually moved (user Enter) and not on repeated plugin reflow.
    if (delta > 0 && delta <= PARA_POSITION_DIFF) {
      bOk = true;
    }
  }
  return bOk;
}

export function isDocChanged(transactions: readonly LooseTr[]): boolean {
  return transactions.some((transaction) => transaction.docChanged);
}

export function applyNormalIfNoStyle(
  nextState: LooseState,
  tr: LooseTr,
  node: Node,
  opt?: number | boolean
): LooseTr {
  tr ??= nextState.tr;
  node.descendants((child, pos, parent) => {
    const contentLen = child.content.size;
    if (
      tr &&
      !isEnhancedTableFigureImageParagraph(child, parent) &&
      haveEligibleChildren(child, contentLen)
    ) {
      const docLen = tr.doc.content.size;
      // Validate end position.
      const end = Math.min(pos + contentLen, docLen);
      const styleName = child.attrs.styleName ?? RESERVED_STYLE_NONE;
      tr = applyLatestStyle(
        styleName,
        nextState as EditorState,
        tr,
        {
          node: child,
          startPos: pos,
          endPos: end + 1,
          opt: typeof opt === 'boolean' ? Number(opt) : opt,
        },
        null
      ) as Transaction;
    }
  });
  return tr;
}

export default {
  isDocChanged,
};
// using this function we can find if the user overrided the align,line spacing,indent.

function haveEligibleChildren(node: Node, contentLen: number): boolean {
  return (
    node instanceof Node && 0 < contentLen && node.type.name === 'paragraph'
  );
}

