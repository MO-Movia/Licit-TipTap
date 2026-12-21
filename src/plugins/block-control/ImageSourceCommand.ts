/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Fragment, Schema } from '@tiptap/pm/model';
import { EditorState, Transaction, TextSelection } from '@tiptap/pm/state';
import { Transform } from '@tiptap/pm/transform';
import { EditorView } from '@tiptap/pm/view';
import {
  hideCursorPlaceholder,
  showCursorPlaceholder,
} from './CursorPlaceholderPlugin';
import { UICommand } from '../../core';
import { getUiHost } from '../../licit/uiHost';
import {
  ENHANCED_TABLE_FIGURE,
  ENHANCED_TABLE_FIGURE_IMAGE,
  LANDSCAPE_SECTION,
} from './Constants';
import { canNodeTypeReplaceBlockAt } from '../../utils/utils/canNodeTypeReplaceBlock';

import type { ImageProps } from './Types';


// Command to insert the Enhanced Table/Figure node (for image)
export function insertEnhancedImageFigure(
  tr: Transaction,
  schema: Schema,
  imageUrl: string,
  altText = '',
  width?: number,
  height?: number,
  withLandscapeSection = false
): Transaction {
  if (
    withLandscapeSection &&
    isSelectionInsideLandscapeSection(tr.selection)
  ) {
    return tr;
  }

  const { selection } = tr;
  const { from, to } = selection;
  if (from !== to) {
    return tr;
  }

  const figureNodeType = schema.nodes.enhanced_table_figure;
  if (!figureNodeType) {
    return tr;
  }

  const insertType = withLandscapeSection
    ? schema.nodes[LANDSCAPE_SECTION] || figureNodeType
    : figureNodeType;
  if (!canNodeTypeReplaceBlockAt(tr.doc, from, insertType)) {
    return tr;
  }

  // Create the body that contains an image.
  const bodyType = schema.nodes.enhanced_table_figure_body;
  const eicImageType = schema.nodes[ENHANCED_TABLE_FIGURE_IMAGE];
  const imageNodeType = schema.nodes['image'];
  const paragraphType = schema.nodes.paragraph;
  if (!bodyType || !eicImageType || !imageNodeType || !paragraphType) {
    return tr;
  }
  const imageAttrs: Record<string, unknown> = {
    src: imageUrl,
    alt: altText,
    simpleImg: 'false',
    cropData: null,
  };
  if (width && height) {
    imageAttrs.width = width;
    imageAttrs.height = height;
  }
  const imageNode = imageNodeType.create(imageAttrs, null);
  const imageWrapper = eicImageType.create({}, imageNode);
  const bodyNode = bodyType.create({}, imageWrapper);

  // No notes by default.
  // Create a blank CAPCO (footer) node.
  const capcoType = schema.nodes.enhanced_table_figure_capco;
  const capcoNode = capcoType.create({}, schema.text(' '));

  // Assemble the composite in the order: [body, capco]
  const content = Fragment.fromArray([bodyNode, capcoNode]);
  // Set the figureType to 'figure'.
  const figureNode = figureNodeType.create({ figureType: 'figure', orientation: 'landscape' }, content);
  const insertNode =
    (withLandscapeSection &&
      schema.nodes[LANDSCAPE_SECTION]?.create(null, figureNode)) ||
    figureNode;

  // Insert the figure node.
  tr = tr.insert(from, insertNode);

  // Insert a new paragraph after the figure.
  const paragraphNode = paragraphType.createAndFill();
  if (paragraphNode) {
    const after = from + insertNode.nodeSize;
    tr = tr.insert(after, paragraphNode);
    tr = tr.setSelection(TextSelection.create(tr.doc, after + 1));
  }
  return tr;
}

function hasImageDimensions(width?: number, height?: number): width is number {
  return (
    Number.isFinite(width) &&
    Number.isFinite(height) &&
    width > 0 &&
    height > 0
  );
}

export class ImageSourceCommand extends UICommand {
  _pending = false;
  _withLandscapeSection: boolean;

  /**
   * @param options - `withLandscapeSection` wraps the inserted figure in a
   *   `landscape_section` node (legacy "Landscape Figure" menu behavior).
   */
  constructor(options?: { withLandscapeSection?: boolean }) {
    super();
    this._withLandscapeSection = !!options?.withLandscapeSection;
  }

  /**
   * Runs the host prompt that collects the image input. Subclasses provide
   * the concrete host method (URL entry, upload, ...). Defaults to the
   * image-URL prompt.
   * @param view - The editor view, when available.
   * @returns The prompt result, or `undefined` on cancel.
   */
  promptUserInput(view?: EditorView): Promise<unknown> {
    return (
      getUiHost(view?.state)?.promptImageUrl?.({}) ??
      Promise.resolve(undefined)
    );
  }

  isEnabled = (state: EditorState, view: EditorView): boolean => {
    return this.__isEnabled(state, view);
  };

  waitForUserInput = (
    state: EditorState,
    dispatch: (tr: Transform) => void,
    view: EditorView,
    _event?: Event
  ): Promise<unknown> => {
    if (this._pending) {
      return Promise.resolve(undefined);
    }

    if (!getUiHost(view?.state ?? state)) {
      return Promise.resolve(undefined);
    }

    if (dispatch) {
      dispatch(showCursorPlaceholder(state));
    }

    this._pending = true;
    return this.promptUserInput(view).finally(() => {
      this._pending = false;
    });
  };

  executeWithUserInput = (
    state: EditorState,
    dispatch: (tr: Transform) => void,
    view: EditorView,
    inputs: ImageProps
  ): boolean => {
    if (dispatch) {
      const { selection, schema } = state;
      let { tr } = state;
      tr = view ? (hideCursorPlaceholder(view.state) as Transaction) : tr;
      tr = tr.setSelection(selection);
      if (inputs) {
        const { src, width, height } = inputs;
        tr = insertEnhancedImageFigure(
          tr,
          schema,
          src,
          '',
          hasImageDimensions(width, height) ? width : undefined,
          hasImageDimensions(width, height) ? height : undefined,
          this._withLandscapeSection
        );
      }
      dispatch(tr);
      view?.focus();
    }

    return false;
  };

  __isEnabled = (state: EditorState, _view: EditorView): boolean => {
    if (this._withLandscapeSection && !state.schema.nodes[LANDSCAPE_SECTION]) {
      return false;
    }
    if (
      this._withLandscapeSection &&
      isSelectionInsideLandscapeSection(state.selection)
    ) {
      return false;
    }
    // The figure is a block node; refuse when the block containing the
    // selection lives in a parent that cannot hold it (e.g.
    // enhanced_table_figure_notes), so insertion cannot escape that
    // boundary via replacement fitting.
    const insertType = this._withLandscapeSection
      ? state.schema.nodes[LANDSCAPE_SECTION]
      : state.schema.nodes[ENHANCED_TABLE_FIGURE];
    if (
      !insertType ||
      !canNodeTypeReplaceBlockAt(
        state.doc,
        state.selection.from,
        insertType
      )
    ) {
      return false;
    }

    const tr = state;
    const { selection } = tr;
    if (selection instanceof TextSelection) {
      return selection.from === selection.to;
    }
    return true;
  };

  cancel(): void {
    return null;
  }

  renderLabel() {
    return null;
  }

  isActive(): boolean {
    return true;
  }

  executeCustom(_state: EditorState, tr: Transform): Transform {
    return tr;
  }

  executeCustomStyleForTable(_state: EditorState, tr: Transform, _from: number, _to: number): Transform {
    return tr;
  }
}

/**
 * Whether the selection sits inside a `landscape_section` ancestor.
 * @param selection - The editor selection.
 * @returns True when a landscape section wraps the selection.
 */
function isSelectionInsideLandscapeSection(selection: {
  $from: {depth: number; node: (depth: number) => {type: {name: string}}};
}): boolean {
  for (let depth = selection.$from.depth; depth > 0; depth--) {
    if (selection.$from.node(depth).type.name === LANDSCAPE_SECTION) {
      return true;
    }
  }
  return false;
}
