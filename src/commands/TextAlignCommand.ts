/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Node, NodeType, Schema } from '@tiptap/pm/model';
import { EditorState, Selection, TextSelection, Transaction } from '@tiptap/pm/state';
import { Transform } from '@tiptap/pm/transform';
import { EditorView } from '@tiptap/pm/view';
import { BLOCKQUOTE, HEADING, LIST_ITEM, PARAGRAPH } from './NodeNames';
import { UICommand } from '../core';
import { getSelectionRange, isColumnCellSelected, getSelectedCellPositions, findParagraphsInNode } from './isNodeSelectionForNodeType';

type TextAlignTask = {
  node: Node;
  pos: number;
  nodeType: NodeType;
};

function getAllowedTextAlignNodeTypes(schema: Schema): Set<NodeType> {
  const { nodes } = schema;
  const blockquote = nodes[BLOCKQUOTE];
  const listItem = nodes[LIST_ITEM];
  const heading = nodes[HEADING];
  const paragraph = nodes[PARAGRAPH];

  return new Set(
    [blockquote, heading, listItem, paragraph].filter(
      (n): n is NodeType => n !== null && n !== undefined
    )
  );
}

function addTextAlignTask(
  tasks: TextAlignTask[],
  allowedNodeTypes: Set<NodeType>,
  node: Node,
  pos: number,
  alignment: string
): void {
  const align = node.attrs.align ?? null;
  if (align === alignment || !allowedNodeTypes.has(node.type)) {
    return;
  }

  tasks.push({
    node,
    pos,
    nodeType: node.type,
  });
}

function collectColumnCellTextAlignTasks(
  tr: Transform,
  selection: Selection,
  allowedNodeTypes: Set<NodeType>,
  alignment: string
): TextAlignTask[] {
  const tasks: TextAlignTask[] = [];
  const positions = getSelectedCellPositions(selection);

  for (const pos of positions) {
    const cellNode = tr.doc.nodeAt(pos);
    if (!cellNode) {
      continue;
    }

    findParagraphsInNode(cellNode, pos, (paragraphNode, paragraphPos) => {
      addTextAlignTask(
        tasks,
        allowedNodeTypes,
        paragraphNode,
        paragraphPos,
        alignment
      );
    });
  }

  return tasks;
}

function collectSelectionTextAlignTasks(
  doc: Transaction['doc'],
  selection: Selection,
  allowedNodeTypes: Set<NodeType>,
  alignment: string
): TextAlignTask[] {
  const tasks: TextAlignTask[] = [];
  const { from, to } = getSelectionRange(selection);

  doc.nodesBetween(from, to, (node, pos) => {
    addTextAlignTask(tasks, allowedNodeTypes, node, pos, alignment);
    return true;
  });

  return tasks;
}

function getTextAlignAttrs(node: Node, alignment: string) {
  const { attrs } = node;
  // `align` is a plain user-override attr: a user-set value goes into it
  // directly, and null/absent inherits from the paragraph's style.
  return {
    ...attrs,
    align: alignment || null
  };
}

export function setTextAlign(
  tr: Transform,
  schema: Schema,
  alignment: string = null
): Transform {
  const { selection, doc } = tr as Transaction;
  if (!selection || !doc) {
    return tr;
  }
  const allowedNodeTypes = getAllowedTextAlignNodeTypes(schema);
  const tasks = isColumnCellSelected(selection)
    ? collectColumnCellTextAlignTasks(tr, selection, allowedNodeTypes, alignment)
    : collectSelectionTextAlignTasks(doc, selection, allowedNodeTypes, alignment);

  if (!tasks.length) {
    return tr;
  }

  for (const job of tasks) {
    const { node, pos, nodeType } = job;
    const attrs = getTextAlignAttrs(node, alignment);
    tr.setNodeMarkup(pos, nodeType, attrs, node.marks);
  }

  return tr;
}

export class TextAlignCommand extends UICommand {
  _alignment: string;

  constructor(alignment: string) {
    super();
    this._alignment = alignment;
  }

  isActive = (state: EditorState): boolean => {
    const { selection, doc } = state;
    const { from, to } = selection;
    let keepLooking = true;
    let active = false;
    doc.nodesBetween(from, to, (node, _pos) => {
      if (keepLooking && node.attrs.align === this._alignment) {
        keepLooking = false;
        active = true;
      }
      return keepLooking;
    });
    return active;
  };

  isEnabled = (state: EditorState): boolean => {
    if (state) {
      return true;
    }
    return false;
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

  execute = (
    state: EditorState,
    dispatch?: (tr: Transform) => void,
    _view?: EditorView
  ): boolean => {
    const { schema, selection } = state;
    const tr = setTextAlign(
      state.tr.setSelection(selection),
      schema,
      this._alignment
    );
    if (tr.docChanged) {
      // The user-set value is already in the plain `align` attr — nothing
      // further to write; the `overriddenAlign*` attrs no longer exist.
      dispatch?.(tr);
      return true;
    } else {
      return false;
    }
  };
  // New method to execute new styling implementation  text align
  executeCustom = (
    state: EditorState,
    tr: Transform,
    from: number,
    to: number
  ): Transform => {
    const { schema } = state;
    tr = setTextAlign(
      (tr as Transaction).setSelection(TextSelection.create(tr.doc, from, to)),
      schema,
      this._alignment
    );
    return tr;
  };

  executeCustomStyleForTable = (
    state: EditorState,
    tr: Transform,
    _from: number,
    _to: number
  ): Transform => {
    const { schema, selection } = state;
    if (isColumnCellSelected(selection)) {
      tr = setTextAlign(
        tr,
        schema,
        this._alignment
      );
    }
    return tr;
  };

  renderLabel() {
    return null;
  }
}
