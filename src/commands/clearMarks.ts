/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Mark, Node, Schema } from '@tiptap/pm/model';
import { Transform } from '@tiptap/pm/transform';
import { HEADING, PARAGRAPH } from './NodeNames';
import * as MarkNames from './MarkNames';
import { Transaction } from '@tiptap/pm/state';
import { getSelectionRange } from './isNodeSelectionForNodeType';

const {
  MARK_COMBINED_STYLE,
  MARK_FONT_SIZE,
  MARK_FONT_TYPE,
  MARK_TEXT_COLOR,
  MARK_TEXT_HIGHLIGHT,
  MARK_SUB,
  MARK_SUPER,
} = MarkNames;

const FORMAT_MARK_NAMES = [
  MARK_COMBINED_STYLE,
  MARK_FONT_SIZE,
  MARK_FONT_TYPE,
  MARK_TEXT_COLOR,
  MARK_TEXT_HIGHLIGHT,
  MARK_SUB,
  MARK_SUPER,
];

export function clearMarks(tr: Transform, schema: Schema): Transform {
  const { doc, selection } = tr as Transaction;
  if (!selection || !doc) {
    return tr;
  }
  const { empty } = selection;
  const { from, to } = getSelectionRange(selection);
  if (empty) {
    return tr;
  }

  const markTypesToRemove = new Set(
    FORMAT_MARK_NAMES.map((n) => schema.marks[n]).filter(Boolean)
  );

  if (!markTypesToRemove.size) {
    return tr;
  }

  const tasks: {
    node: Node;
    pos: number;
    mark: Mark;
  }[] = [];
  doc.nodesBetween(from, to, (node, pos) => {
    if (node?.marks.length) {
      for (const mark of node.marks) {
        if (markTypesToRemove.has(mark.type)) {
          tasks.push({ node, pos, mark });
        }
      }
    }
    return true;
  });


  for (const job of tasks) {
    const { mark } = job;
    // [FS] IRAD-1043 2020-10-27
    // Issue fix on when clear the format of a selected word, the entire paragraphs style removed
    tr = tr.removeMark(from, to, mark.type);
  };

  // Reset indent and align attributes for nodes inside the selection when clearing formats.
  const nodesToReset: { node: Node; pos: number }[] = [];
  doc.nodesBetween(from, to, (node, pos) => {
    if (node?.attrs) {
      const indentVal = node.attrs.indent;
      const alignVal = node.attrs.align;

      const needsIndentReset =
        indentVal !== undefined && indentVal !== null && String(indentVal) !== '0';
      const needsAlignReset =
        alignVal !== undefined && alignVal !== null && String(alignVal) !== 'left';

      if (needsIndentReset || needsAlignReset) {
        nodesToReset.push({ node, pos });
      }
    }
    return true;

  });

  for (const { node, pos } of nodesToReset) {
    const newAttrs = {
      ...node.attrs,
      // Clearing overrides restores style inheritance.
      indent: null,
      align: null,
    };
    tr = tr.setNodeMarkup(pos, node.type, newAttrs, node.marks);
  }

  return tr;
}

// [FS] IRAD-948 2020-05-22
// Clear Header formatting
export function clearHeading(tr: Transform, schema: Schema): Transform {
  const { doc, selection } = tr as Transaction;

  if (!selection || !doc) {
    return tr;
  }
  const { from, to, empty } = selection;
  if (empty) {
    return tr;
  }
  const { nodes } = schema;

  const heading = nodes[HEADING];
  const paragraph = nodes[PARAGRAPH];

  const tasks: {
    node: Node;
    pos: number;
  }[] = [];

  doc.nodesBetween(from, to, (node, pos) => {
    if (heading === node.type) {
      tasks.push({ node, pos });
    }
    return true;
  });

  if (!tasks.length) {
    return tr;
  }

  for (const job of tasks) {
    const { node, pos } = job;
    tr = tr.setNodeMarkup(pos, paragraph, node.attrs, node.marks);
  };
  return tr;
}
