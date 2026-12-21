/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { REFERENCE } from './ReferenceNodeSpec';
import { EditorView } from '@tiptap/pm/view';
import { canNodeTypeReplaceBlockAt } from '../../utils/utils/canNodeTypeReplaceBlock';

export function insertReference(
  view: EditorView,
  id: string,
  docId: string,
  docLabel: string,
  scrollId:string
) {
  const nodeType = view.state?.schema.nodes[REFERENCE];
  if (!nodeType) {
    return;
  }
  const node = nodeType.create({
    docId,
    docLabel,
    id,
    scrollId
  });
  // The reference is a block node; refuse when the block containing the
  // selection lives in a parent that cannot hold it (e.g.
  // enhanced_table_figure_notes), so insertion cannot escape that
  // boundary via replacement fitting.
  if (
    !canNodeTypeReplaceBlockAt(
      view.state.doc,
      view.state.selection.from,
      nodeType
    )
  ) {
    return;
  }
  const tr = view.state.tr.replaceSelectionWith(node);
  view.dispatch(tr);
}
