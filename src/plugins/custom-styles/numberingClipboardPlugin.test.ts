/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Schema } from '@tiptap/pm/model';
import {
  NumberingCounterState,
  getParagraphNumberingInfo,
} from './numberingClipboardPlugin';

vi.mock('./customStyle', () =>
  mockModule(() => ({
    getCustomStyleByName: vi.fn((name: string) =>
      name === 'Lvl1'
        ? { styleName: 'Lvl1', styles: { hasNumbering: true, styleLevel: 1 } }
        : name === 'Lvl2'
          ? {
              styleName: 'Lvl2',
              styles: { hasNumbering: true, styleLevel: 2 },
            }
          : null
    ),
  }))
);

const schema = new Schema({
  nodes: {
    doc: { content: 'paragraph+' },
    paragraph: {
      attrs: {
        styleName: { default: null },
        reset: { default: null },
        indent: { default: null },
      },
      content: 'text*',
      group: 'block',
    },
    text: {},
  },
});

function para(attrs: Record<string, unknown>, text = 'x') {
  const node = schema.node('paragraph', attrs, schema.text(text));
  return getParagraphNumberingInfo(node);
}

describe('NumberingCounterState', () => {
  it('increments level-1 counters in sequence', () => {
    const counters = new NumberingCounterState();
    const info = para({ styleName: 'Lvl1' });
    expect(counters.advance(info)).toBe('1.');
    expect(counters.advance(info)).toBe('2.');
    expect(counters.advance(info)).toBe('3.');
  });

  it('restarts numbering at 1 for paragraphs with reset=true', () => {
    const counters = new NumberingCounterState();
    const normal = para({ styleName: 'Lvl1' });
    const reset = para({ styleName: 'Lvl1', reset: true });
    expect(counters.advance(normal)).toBe('1.');
    expect(counters.advance(normal)).toBe('2.');
    // counter-set semantics: the reset paragraph restarts at 1.
    expect(counters.advance(reset)).toBe('1.');
    expect(counters.advance(normal)).toBe('2.');
  });

  it('restarts deeper levels when a shallower level is reset', () => {
    const counters = new NumberingCounterState();
    const l1 = para({ styleName: 'Lvl1' });
    const l2 = para({ styleName: 'Lvl2' });
    const l1Reset = para({ styleName: 'Lvl1', reset: true });
    expect(counters.advance(l1)).toBe('1.');
    expect(counters.advance(l2)).toBe('1.1');
    expect(counters.advance(l2)).toBe('1.2');
    // Level-1 reset re-seeds C1..C1 to 1 and clears deeper counters, so
    // the next level-2 label is 1.1 again.
    expect(counters.advance(l1Reset)).toBe('1.');
    expect(counters.advance(l2)).toBe('1.1');
  });

  it('accepts a string "true" reset attr', () => {
    const counters = new NumberingCounterState();
    const normal = para({ styleName: 'Lvl1' });
    const reset = para({ styleName: 'Lvl1', reset: 'true' });
    counters.advance(normal);
    counters.advance(normal);
    expect(counters.advance(reset)).toBe('1.');
  });

  it('returns null for unnumbered paragraphs', () => {
    expect(para({ styleName: null })).toBeNull();
    expect(para({ styleName: 'None' })).toBeNull();
  });
});
