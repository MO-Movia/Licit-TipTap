/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Node as TiptapNode, getSchema } from '@tiptap/core';
import { LICIT_NODE_EXTENSIONS } from './editorNodes';
import { BOOKMARK, BULLET_LIST, LIST_ITEM, ORDERED_LIST } from '../commands';

const LANDSCAPE_SECTION = 'landscape_section';

const DocStub = TiptapNode.create({
  name: 'doc',
  topNode: true,
  content: 'block+',
});
const TextStub = TiptapNode.create({ name: 'text', group: 'inline' });
const ParagraphStub = TiptapNode.create({
  name: 'paragraph',
  group: 'block',
  content: 'inline*',
});

describe('LICIT_NODE_EXTENSIONS', () => {
  test('contains the licit node extensions in legacy addToEnd order', () => {
    expect(LICIT_NODE_EXTENSIONS.map((ext) => ext.name)).toEqual([
      BULLET_LIST,
      ORDERED_LIST,
      LIST_ITEM,
      LANDSCAPE_SECTION,
      BOOKMARK,
    ]);
  });

  test('produces schema node specs for every licit node', () => {
    const schema = getSchema([
      DocStub,
      TextStub,
      ParagraphStub,
      ...LICIT_NODE_EXTENSIONS,
    ]);

    for (const ext of LICIT_NODE_EXTENSIONS) {
      expect(schema.nodes[ext.name]).toBeDefined();
    }

    expect(schema.nodes[BULLET_LIST].spec.content).toBe('list_item+');
    expect(schema.nodes[ORDERED_LIST].spec.content).toBe('list_item+');
    expect(schema.nodes[LIST_ITEM].spec.content).toBe('paragraph block*');
    expect(schema.nodes[LANDSCAPE_SECTION].spec.isolating).toBe(true);
    expect(schema.nodes[BOOKMARK].spec.inline).toBe(true);
  });
});
