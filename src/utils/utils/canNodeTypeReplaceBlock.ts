/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import type { Node as ProseMirrorNode, NodeType } from '@tiptap/pm/model';

// Commands that insert or replace block nodes must verify that the block
// containing the target position lives in a parent that accepts the node
// type before calling tr.insert / replaceSelection*. Inside a restrictive
// parent (e.g. enhanced_table_figure_notes), ProseMirror's replacement
// fitting moves an unsupported node outside the parent and splits the
// surrounding structure, which can produce malformed documents.
export function canNodeTypeReplaceBlockAt(
  doc: ProseMirrorNode,
  pos: number,
  nodeType: NodeType
): boolean {
  // Guard: lightweight doc mocks (tests) may not implement resolve() —
  // without a resolved position the check can't run, so defer to the
  // caller's insertion logic.
  if (typeof doc?.resolve !== 'function') {
    return true;
  }
  const $pos = doc.resolve(pos);
  if ($pos.depth === 0) {
    return !!doc.contentMatchAt($pos.index()).matchType(nodeType);
  }
  if ($pos.parent.inlineContent) {
    // Inside a block: whether the block itself can be replaced in its parent.
    const depth = $pos.depth - 1;
    return $pos
      .node(depth)
      .canReplaceWith($pos.index(depth), $pos.index(depth) + 1, nodeType);
  }
  // At a boundary between children: the containing parent's content must
  // accept the type.
  return $pos.parent.canReplaceWith(
    $pos.index(),
    $pos.index() + 1,
    nodeType
  );
}
