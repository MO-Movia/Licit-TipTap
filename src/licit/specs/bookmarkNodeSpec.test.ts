/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import type { Node, DOMOutputSpec } from '@tiptap/pm/model';
import BookmarkNode, {
  ATTRIBUTE_BOOKMARK_ID,
  ATTRIBUTE_BOOKMARK_VISIBLE,
} from './bookmarkNodeSpec';
import { BOOKMARK } from '../../commands/NodeNames';

const parseDOM = BookmarkNode.config.parseHTML?.call(BookmarkNode.config) ?? [];
const renderHTML = (node: Node): DOMOutputSpec =>
  BookmarkNode.config.renderHTML?.call(BookmarkNode.config, {
    node,
    HTMLAttributes: {},
  }) as DOMOutputSpec;

describe('BookmarkNode', () => {
  it('is an inline, draggable node in the inline group', () => {
    expect(BookmarkNode.name).toBe(BOOKMARK);
    expect(BookmarkNode.config.inline).toBe(true);
    expect(BookmarkNode.config.group).toBe('inline');
    expect(BookmarkNode.config.draggable).toBe(true);
    const attrs = BookmarkNode.config.addAttributes?.call(BookmarkNode.config);
    expect(attrs?.id?.default).toBeNull();
    expect(attrs?.visible?.default).toBeNull();
  });

  it('parses `a[data-bookmark-id]` elements', () => {
    const parseRule = parseDOM[0];
    expect(parseRule?.tag).toBe('a[data-bookmark-id]');

    const el = document.createElement('a');
    el.setAttribute(ATTRIBUTE_BOOKMARK_ID, 'bm-1');
    el.setAttribute(ATTRIBUTE_BOOKMARK_VISIBLE, 'true');
    const getAttrs = parseRule?.getAttrs;
    expect(getAttrs?.(el)).toEqual({ id: 'bm-1', visible: true });
  });

  it('parses missing/ false visible flag', () => {
    const parseRule = parseDOM[0];
    const el = document.createElement('a');
    el.setAttribute(ATTRIBUTE_BOOKMARK_ID, 'bm-2');
    const getAttrs = parseRule?.getAttrs;
    expect(getAttrs?.(el)).toEqual({ id: 'bm-2', visible: false });
  });

  it('serializes id and visible attrs in renderHTML', () => {
    const node = {
      attrs: { id: 'bm-3', visible: true },
    } as unknown as Node;
    expect(renderHTML(node)).toEqual([
      'a',
      {
        [ATTRIBUTE_BOOKMARK_ID]: 'bm-3',
        [ATTRIBUTE_BOOKMARK_VISIBLE]: true,
        id: 'bm-3',
      },
    ]);
  });

  it('emits an empty attr map when id is missing', () => {
    const node = { attrs: { id: null, visible: null } } as unknown as Node;
    expect(renderHTML(node)).toEqual(['a', {}]);
  });
});
