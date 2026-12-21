/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import BulletListNode from './specs/bulletListNodeSpec';
import OrderedListNode from './specs/orderedListNodeSpec';
import ListItemNode from './specs/listItemNodeSpec';
import LandscapeSectionNode from './specs/landscapeSectionNodeSpec';
import BookmarkNode from './specs/bookmarkNodeSpec';

/**
 * Licit node extensions in schema registration order.
 *
 * Order matters for schema parse precedence — this preserves the legacy
 * `updateEditorNodes` `addToEnd` order:
 * bullet_list, ordered_list, list_item, landscape_section, bookmark.
 */
export const LICIT_NODE_EXTENSIONS = [
  BulletListNode,
  OrderedListNode,
  ListItemNode,
  LandscapeSectionNode,
  BookmarkNode,
];
