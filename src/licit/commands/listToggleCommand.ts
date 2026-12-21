/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {EditorState} from '@tiptap/pm/state';
import {Transform} from '@tiptap/pm/transform';
import {ContentNodeWithPos, findParentNodeOfType} from 'prosemirror-utils';
import {EditorView} from '@tiptap/pm/view';

import {
  ORDERED_LIST,
  BULLET_LIST,
  IMAGE,
  toggleList,
  isNodeSelectionForNodeType,
  noop,
} from '../../commands';
import { canNodeTypeReplaceBlockAt } from '../../utils/utils/canNodeTypeReplaceBlock';
import { UICommand } from '../../core';
import {Editor} from '@tiptap/core';

export class ListToggleCommand extends UICommand {
  _ordered: boolean;
  _orderedListType: string;

  constructor(ordered: boolean, type: string) {
    super();
    this._ordered = ordered;
    this._orderedListType = type;
  }

  isActive = (state: EditorState): boolean => {
    let bOK = false;
    if (this._ordered) {
      bOK = !!this._findList(state, ORDERED_LIST);
    } else {
      bOK = !!this._findList(state, BULLET_LIST);
    }
    return bOK;
  };

  isEnabled = (state: EditorState, _view?: EditorView): boolean => {
    if (hasImageNode(state)) {
      return false;
    }
    // Disable when the block containing the selection lives in a parent
    // that cannot hold a list (e.g. enhanced_table_figure_notes), so the
    // toggle cannot escape that boundary via replacement fitting.
    const nodeType = state.schema.nodes[
      this._ordered ? ORDERED_LIST : BULLET_LIST
    ];
    if (!nodeType) {
      return false;
    }
    return canNodeTypeReplaceBlockAt(
      state.doc,
      state.selection.from,
      nodeType
    );
  };

  waitForUserInput = (
    _state: EditorState,
    _dispatch?: (tr: Transform) => void,
    _view?: EditorView,
    _event?: Event
  ): Promise<undefined> => {
    return Promise.resolve(undefined);
  };

  executeWithUserInput = (
    _state: EditorState,
    _dispatch?: (tr: Transform) => void,
    _view?: EditorView,
    _inputs?: string
  ): boolean => {
    return false;
  };

  cancel(): void {
    return null;
  }

  getEditor = (): Editor => {
    return UICommand.prototype.editor;
  };

  executeCustom(
    _state: EditorState,
    tr: Transform,
    _from: number,
    _to: number
  ): Transform {
    return tr;
  }

  execute = (
    state: EditorState,
    dispatch?: (tr: Transform) => void,
    _view?: EditorView
  ): boolean => {
    const {selection, schema} = state;
    const nodeType = schema.nodes[this._ordered ? ORDERED_LIST : BULLET_LIST];
    let {tr} = state;
    tr = tr.setSelection(selection);
    if (!nodeType) {
      return tr as unknown as boolean;
    }
    (tr as unknown as Transform) = toggleList(tr, schema, nodeType, this._orderedListType);
    if (tr.docChanged) {
      if (dispatch) dispatch(tr);
      return true;
    } else {
      return false;
    }
  };

  _findList(state: EditorState, type: string): ContentNodeWithPos | void {
    const {nodes} = state.schema;
    const list = nodes[type];
    const findList = list ? findParentNodeOfType(list) : noop;
    return findList(state.selection);
  }
  executeCustomStyleForTable(_state: EditorState, tr: Transform): Transform {
    return tr;
  }
}

// [FS] IRAD-1317 2021-05-06
// To disable the list menu in toolbar when select an image
export function hasImageNode(state: EditorState): boolean {
  const {selection, schema} = state;
  const imageNodeType = schema.nodes[IMAGE];
  return imageNodeType && isNodeSelectionForNodeType(selection, imageNodeType);
}
