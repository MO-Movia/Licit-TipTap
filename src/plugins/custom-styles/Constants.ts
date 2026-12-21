/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Node } from '@tiptap/pm/model';
import { Transform } from '@tiptap/pm/transform';
export const MARK_TEXT_HIGHLIGHT = 'mark-text-highlight';
export const PARAGRAPH = 'paragraph';
 
export type KeyValuePair = { [key: string]: unknown };

export const DEFAULT_STYLE = {
  styleName: 'None',
  mode: 0,
  description: 'None',
  styles: {
    align: 'left',
    boldNumbering: true,
    boldSentence: true,
    fontName: 'Tahoma',
    fontSize: '12',
    nextLineStyleName: 'None',
    paragraphSpacingAfter: '3',
    toc: false,
    tot: false,
    tof: false,
    hideCapco: false,
    contNumber: false,
    selectedStyleMode: 'none',
  },
};

//to get the selected node
export function getNode(from: number, to: number, tr: Transform): Node | null {
  let selectedNode: Node | null = null;
  tr.doc.nodesBetween(from, to, (node) => {
    if (node.type.name === 'paragraph' || node.type.name === 'enhanced_table_figure_notes') {
      selectedNode ??= node;
    }
  });
  return selectedNode;
}
