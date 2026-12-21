/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import type {Node as ProseMirrorNode} from '@tiptap/pm/model';
import {EditorState} from '@tiptap/pm/state';
import {Transform} from '@tiptap/pm/transform';
import {EditorView} from '@tiptap/pm/view';
import {
  CellSelection,
  isInTable,
  selectionCell,
  setCellAttr,
} from '@tiptap/pm/tables';

import {UICommand} from '../../core';
import {CLOCKWISE_TEXT_ROTATION} from '../extensions/tableTextRotation';

export const TABLE_TEXT_ROTATION_ATTRIBUTE = 'textRotation';

function getSelectedCells(state: EditorState): ProseMirrorNode[] {
  if (!isInTable(state)) {
    return [];
  }

  const cells: ProseMirrorNode[] = [];
  if (state.selection instanceof CellSelection) {
    state.selection.forEachCell((node) => cells.push(node));
    return cells;
  }

  const node = state.doc.nodeAt(selectionCell(state).pos);
  if (node) {
    cells.push(node);
  }
  return cells;
}

class TableTextRotationCommand extends UICommand {
  constructor(private readonly rotation: string | null = CLOCKWISE_TEXT_ROTATION) {
    super();
  }

  isEnabled = (state: EditorState): boolean => isInTable(state);

  isActive = (state: EditorState): boolean => {
    const cells = getSelectedCells(state);
    return (
      cells.length > 0 &&
      cells.every(
        (cell) =>
          cell.attrs[TABLE_TEXT_ROTATION_ATTRIBUTE] === this.rotation
      )
    );
  };

  execute = (
    state: EditorState,
    dispatch?: (tr: Transform) => void,
    _view?: EditorView
  ): boolean => {
    if (!this.isEnabled(state)) {
      return false;
    }

    return setCellAttr(TABLE_TEXT_ROTATION_ATTRIBUTE, this.rotation)(
      state,
      dispatch
    );
  };

  waitForUserInput(
    _state: EditorState,
    _dispatch?: (tr: Transform) => void,
    _view?: EditorView,
    _event?: Event
  ): Promise<null> {
    return Promise.resolve(null);
  }

  executeWithUserInput(
    _state: EditorState,
    _dispatch?: (tr: Transform) => void,
    _view?: EditorView,
    _inputs?: unknown
  ): boolean {
    return false;
  }

  cancel(): void {
    return null;
  }

  executeCustom(
    _state: EditorState,
    tr: Transform,
    _from: number,
    _to: number
  ): Transform {
    return tr;
  }

  executeCustomStyleForTable(
    _state: EditorState,
    tr: Transform
  ): Transform {
    return tr;
  }
}

export default TableTextRotationCommand;
