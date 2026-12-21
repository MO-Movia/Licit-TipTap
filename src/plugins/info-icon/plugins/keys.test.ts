/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Mark } from '@tiptap/pm/model';
import { marks } from './keys';

describe('ProseMirror marks', () => {
  test('serializes to em tag', () => {
    const emNode = marks.em?.toDOM?.({} as Mark, false);
    expect(emNode).toEqual(['em', 0]);
  });
});
