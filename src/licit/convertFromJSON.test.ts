/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Extension, Mark, Node } from '@tiptap/core';
import { Plugin } from '@tiptap/pm/state';
import { isTiptapExtension, partitionPlugins } from './convertFromJSON';

describe('isTiptapExtension', () => {
  test('returns true for Extension/Node/Mark instances', () => {
    expect(isTiptapExtension(Extension.create({ name: 'ext' }))).toBe(true);
    expect(isTiptapExtension(Node.create({ name: 'node' }))).toBe(true);
    expect(isTiptapExtension(Mark.create({ name: 'mark' }))).toBe(true);
  });

  test('returns false for plain ProseMirror plugins', () => {
    expect(isTiptapExtension(new Plugin({}))).toBe(false);
    expect(isTiptapExtension({})).toBe(false);
    expect(isTiptapExtension(null)).toBe(false);
  });
});

describe('partitionPlugins', () => {
  test('returns empty lists for nullish input', () => {
    expect(partitionPlugins(null)).toEqual({ extensions: [], legacy: [] });
    expect(partitionPlugins(undefined)).toEqual({
      extensions: [],
      legacy: [],
    });
  });

  test('splits extensions and PM plugins into separate lists', () => {
    const ext = Extension.create({ name: 'ext' });
    const node = Node.create({ name: 'node' });
    const pm = new Plugin({});

    const { extensions, legacy } = partitionPlugins([ext, pm, node]);

    expect(extensions).toEqual([ext, node]);
    expect(legacy).toEqual([pm]);
  });
});
