/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {MarkType, Node, ResolvedPos, Schema} from '@tiptap/pm/model';
import {EditorState, SelectionRange, TextSelection, type Transaction} from '@tiptap/pm/state';
import {Transform} from '@tiptap/pm/transform';

interface MyNode {
  inlineContent: boolean; // Assuming inlineContent is of type boolean
  type: {
    allowsMarkType: (type: MarkType) => boolean; // Assuming allowsMarkType returns a boolean
  };
}

function markApplies(
  doc: Node,
  ranges: readonly SelectionRange[],
  type: MarkType
) {
  for (const {$from, $to} of ranges) {
    let can = $from.depth === 0 ? doc.type.allowsMarkType(type) : false;
    doc.nodesBetween($from.pos, $to.pos, (node: MyNode) => {
      if (can) {
        return false;
      }
      can = node.inlineContent && node.type.allowsMarkType(type);
      return true;
    });
    if (can) {
      return true;
    }
  }
  return false;
}

export function applyMark(
  tr: Transform,
  _schema: Schema,
  markType: MarkType,
  attrs?: Record<string, unknown>,
  isCustomStyleApplied?: boolean
): Transform {
  if (!(tr as Transaction).selection || !tr.doc || !markType) {
    return tr;
  }

  const {empty, $cursor, ranges} = (tr as Transaction)
    .selection as TextSelection;

  if ((empty && !$cursor) || !markApplies(tr.doc, ranges, markType)) {
    return tr;
  }

  if ($cursor) {
    tr = (tr as Transaction).removeStoredMark(
      markType
    );
    return (tr as Transaction).addStoredMark(
      markType.create(attrs)
    );
  }

  const hasMarkInRanges = ranges.some(({$from, $to}) =>
    tr.doc.rangeHasMark($from.pos, $to.pos, markType)
  );

  for (const {$from, $to} of ranges) {
    if (hasMarkInRanges && isCustomStyleApplied) {
      tr = addCustomMark(tr, $from.pos, markType, attrs);
    } else if (attrs) {
      tr = addMarkWithAttributes(
        tr,
        _schema,
        $from,
        $to,
        markType,
        attrs,
        isCustomStyleApplied
      );
    } else if (hasMarkInRanges && !isCustomStyleApplied && !attrs) {
      tr = tr.removeMark($from.pos, $to.pos, markType);
    }
  }

  return tr;
}

function addCustomMark(
  tr: Transform,
  pos: number,
  markType: MarkType,
  attrs?: Record<string, unknown>
): Transform {
  const node = tr.doc.nodeAt(pos);
  if (!node?.childCount) return tr; // Ensure the node exists and has children

  let from = pos + 1; // Start at first child
  for (let i = 0; i < node.childCount; i++) {
    const child = node.child(i);
    const to = from + child.nodeSize;
    const existingMark = child.marks.find((mark) => mark.type === markType);
    const newMark = existingMark
      ? markType.create({ ...existingMark.attrs })
      : markType.create(attrs);
    tr = tr.addMark(from, to, newMark);
    from = to;
  }

  return tr;
}

export function addMarkWithAttributes(
  tr: Transform,
  _schema: Schema,
  $from: ResolvedPos,
  $to: ResolvedPos,
  markType: MarkType,
  attrs: Record<string, unknown>,
  isCustomStyleApplied: boolean
): Transform {
  const node = tr.doc.nodeAt($from.pos);

  if (markType.name === 'link') {
    if (node?.marks.some((mark) => mark.type.name === 'mark-text-color')) {
      tr = tr.removeMark($from.pos, $to.pos, _schema?.marks['mark-text-color']);
    }
    tr = tr.addMark($from.pos, $to.pos, markType.create(attrs));
  } else if (markType.name === 'mark-text-color') {
    tr = handleTextColorMark(
      tr,
      $from,
      markType,
      attrs,
      node,
      $to,
      isCustomStyleApplied
    );
  } else {
    tr = addMarksToNode(
      tr,
      $from.pos,
      $to.pos,
      markType,
      attrs,
      node,
      isCustomStyleApplied
    );
  }

  return tr;
}

export function handleTextColorMark(
  tr: Transform,
  $from: ResolvedPos,
  markType: MarkType,
  attrs: Record<string, unknown>,
  node: Node | null,
  $to: ResolvedPos,
  isCustomStyleApplied?: boolean
): Transform {
  // Issue fix: Custom style not get applied after override the style in the paragraph.
  if (isCustomStyleApplied || isCustomStyleApplied === undefined) {
    tr = tr.addMark($from.pos, $to.pos, markType.create(attrs));
  } else if (node) {
    let from = $from.pos;
    if (0 === node.content.size) {
      tr = tr.addMark(from, $to.pos, markType.create(attrs));
    }
    node.descendants((child) => {
      // Inline children are contiguous: each child ends exactly one
      // nodeSize after it starts. The old `+ 1` overshoot stamped the
      // mark onto the next sibling's first character — including onto
      // children carrying a link mark that this loop is meant to skip.
      const to = from + child.nodeSize;

      if (!child.marks.some((mark) => mark.type.name === 'link')) {
        tr = tr?.addMark(from, to, markType.create(attrs));
      }

      from = to;
      // The child was marked as a unit — don't descend into it with a
      // stale position tracker.
      return false;
    });
  }
  return tr;
}

export function addMarksToNode(
  tr: Transform,
  from: number,
  to: number,
  markType: MarkType,
  attrs: Record<string, unknown>,
  node: Node | null,
  isCustomStyleApplied?: boolean
): Transform {
  // Issue fix: Custom style not get applied after override the style in the paragraph.
  if (isCustomStyleApplied || isCustomStyleApplied === undefined) {
    tr = tr.addMark(from, to, markType.create(attrs));
  } else if (node) {
    if (0 === node.content.size) {
      tr = tr.addMark(from, to, markType.create(attrs));
    }
    node.descendants((child) => {
      // Same off-by-one fix as handleTextColorMark: contiguous inline
      // children advance by exactly nodeSize; the extra `+ 1` bled the
      // mark into the next sibling (and into link-marked children this
      // loop must skip).
      const childTo = from + child.nodeSize;

      if (!child.marks.some((mark) => mark.type.name === 'link')) {
        tr = tr?.addMark(from, childTo, markType.create(attrs));
      }

      from = childTo;
      return false;
    });
  }
  return tr;
}

function buildStyleMarkAttrs(
  value: number | string,
  attrName: string
): Record<string, unknown> | null {
  if (!value) {
    return null;
  }

  return {
    [attrName]: value,
  };
}

function getUpdatedMarkAttrs(
  markName: string,
  value: number | string
): Record<string, unknown> | null {
  switch (markName) {
    case 'mark-text-color':
      return buildStyleMarkAttrs(value, 'color');
    case 'mark-font-size':
      return buildStyleMarkAttrs(value, 'pt');
    case 'mark-font-type':
      return buildStyleMarkAttrs(value, 'name');
    case 'mark-text-highlight':
      return buildStyleMarkAttrs(value, 'highlightColor');
    default:
      return null;
  }
}

function applyUpdatedMarkAttrs(
  tr: Transform,
  markType: MarkType,
  node: Node,
  pos: number,
  startPos: number,
  value: number | string
): void {
  if (pos > startPos) {
    return;
  }

  const nodeMark = node.marks.find((mark) => mark.type.name === markType.name);
  if (!nodeMark) {
    return;
  }

  const attrs = getUpdatedMarkAttrs(nodeMark.type.name, value);
  if (!attrs || !Object.keys(attrs).length) {
    return;
  }

  tr.addMark(pos, pos + node.nodeSize, markType.create(attrs));
}

export function updateMarksAttrs(
  markType: MarkType,
  tr: Transform,
  state: EditorState,
  value: number | string
) {
  const startPos = tr.doc?.resolve(state.selection.from);
  const endPos = tr.doc?.resolve(state.selection.to);
  let _startPos = startPos?.pos;

  // Walk up the ancestor chain to find the paragraph or table cell that
  // contains the selection start. A CellSelection anchor resolves with a
  // row (not a cell or paragraph) as its direct parent, so the earlier
  // `while (startPos.parent ...)` form had an invariant condition and
  // looped forever on multi-cell selections. Iterating ancestors by depth
  // is robust to any intermediate node name (row, header, etc.).
  for (let d = startPos?.depth ?? 0; d > 0; d--) {
    const parent = startPos?.node(d);
    if (
      parent?.type.name === 'paragraph' ||
      parent?.type.name === 'table_cell' ||
      parent?.type.name === 'tableCell'
    ) {
      _startPos = startPos?.before(d);
      break;
    }
  }

  tr.doc?.nodesBetween(startPos?.pos, endPos?.pos, (node, pos) => {
    if (node.type.name === 'table') {
      return;
    }

    applyUpdatedMarkAttrs(tr, markType, node, pos, _startPos, value);
  });
}
