/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {Mark, MarkType, Node} from '@tiptap/pm/model';

interface Result {
  mark: Mark;
  from: {
    node: Node | null;
    pos: number;
  };
  to: {
    node: Node | null;
    pos: number;
  };
}

function findFirstMark(
  doc: Node,
  from: number,
  to: number,
  markType: MarkType,
  flagName?: string
) {
  let firstMark = null;
  let fromNode = null;
  let toNode = null;
  if (from > to) {
    to = from;
  }
  let iterationIndex = 0;
  for (let ii = from; ii <= to; ii++) {
    iterationIndex++;
    const node = doc.nodeAt(ii);
    if (
      iterationIndex > 1 &&
      ii === to &&
      node?.isText &&
      node.text?.startsWith(' ')
    ) {
      break;
    }
    if (!node?.marks) {
      return null;
    }
    // When a flag name is given (e.g. a `combinedStyle` flag), the mark
    // only "matches" if the flag is explicitly `true`.
    const mark = node.marks.find(
      (mark) =>
        mark.type === markType && (!flagName || mark.attrs[flagName] === true)
    );
    if (!mark) {
      return null;
    }
    if (firstMark) {
      // Mark.eq, not ===: adjacent text nodes carry equal-but-distinct
      // mark instances, so reference equality breaks a contiguous run.
      const sameMark = flagName
        ? mark.attrs[flagName] === firstMark.attrs[flagName]
        : mark.eq(firstMark);
      if (!sameMark) {
        return null;
      }
    } else {
      firstMark = mark;
      fromNode = node;
    }
    toNode = node;
  }

  return {firstMark, fromNode, toNode};
}

function extendMarkRange(
  doc: Node,
  from: number,
  to: number,
  markType: MarkType,
  firstMark: Mark,
  flagName?: string
) {
  let fromPos = from;
  let toPos = to;
  let node = null;

  const hasSameMark = (candidate: Node | null): boolean =>
    !!candidate?.marks.find(
      (mark) =>
        mark.type === markType &&
        (flagName
          ? mark.attrs[flagName] === firstMark.attrs[flagName]
          : mark.eq(firstMark))
    );

  for (let ii = from - 1; ii >= 0; ii--) {
    node = doc.nodeAt(ii);
    if (!hasSameMark(node)) {
      break;
    }
    fromPos = ii;
  }

  for (let ii = to + 1, jj = doc.nodeSize - 2; ii <= jj; ii++) {
    node = doc.nodeAt(ii);
    if (!hasSameMark(node)) {
      break;
    }
    toPos = ii;
  }

  return {fromPos, toPos};
}

/**
 * Finds a contiguous run of nodes carrying `markType`. When `flagName` is
 * provided — used for the tri-state `combinedStyle` mark — a node counts as
 * carrying the mark only when the mark is present AND `attrs[flagName]` is
 * `true`.
 */
export function findNodesWithSameMark(
  doc: Node,
  from: number,
  to: number,
  markType: MarkType,
  flagName?: string
): Result | null {
  const firstMarkResult = findFirstMark(doc, from, to, markType, flagName);
  if (!firstMarkResult) {
    return null;
  }

  const {firstMark, fromNode, toNode} = firstMarkResult;
  const {fromPos, toPos} = extendMarkRange(
    doc,
    from,
    to,
    markType,
    firstMark,
    flagName
  );

  return {
    mark: firstMark,
    from: {
      node: fromNode,
      pos: fromPos,
    },
    to: {
      node: toNode,
      pos: toPos,
    },
  };
}
