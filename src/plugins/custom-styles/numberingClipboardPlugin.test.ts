/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Fragment, Schema, Slice } from '@tiptap/pm/model';
import { EditorState, TextSelection } from '@tiptap/pm/state';
import {
  NumberingClipboardPlugin,
  NumberingCounterState,
  getParagraphNumberingInfo,
} from './numberingClipboardPlugin';
import { getCustomStyleByName } from './customStyle';

vi.mock('./customStyle', () =>
  mockModule(() => ({
    getCustomStyleByName: vi.fn(),
  }))
);

const schema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: {
      attrs: {
        styleName: { default: null },
        reset: { default: null },
        indent: { default: null },
      },
      content: 'text*',
      group: 'block',
    },
    section: {
      content: 'paragraph+',
      group: 'block',
    },
    embed: {
      group: 'block',
      atom: true,
    },
    text: {},
  },
});

const STYLE_FIXTURES = {
  Lvl1: { hasNumbering: true, styleLevel: 1 },
  Lvl2: { hasNumbering: true, styleLevel: 2 },
  AlphaLower: {
    hasNumbering: true,
    styleLevel: 1,
    numberingStyle: 'lower-alpha',
  },
  AlphaUpper: {
    hasNumbering: true,
    styleLevel: 1,
    numberingStyle: 'upper-alpha-period',
  },
  RomanLower: {
    hasNumbering: true,
    styleLevel: 1,
    numberingStyle: 'lower-roman',
  },
  Paren: {
    hasNumbering: true,
    styleLevel: 2,
    numberingStyle: 'decimal-parenthesis',
  },
  Bracket: {
    hasNumbering: true,
    styleLevel: 2,
    numberingStyle: 'decimal-bracket',
  },
  Bullet: { hasBullet: true, bulletLevel: '25CB' },
  BulletFallback: { hasBullet: true, bulletLevel: 'unknown' },
  Hidden: { hasNumbering: true, hideNumbering: true, styleLevel: 1 },
  ListItem: { isList: true, styleLevel: 3 },
  Numberless: { styleLevel: 1 },
  Prefix: {
    hasNumbering: true,
    prefixValue: 'Section ',
    styleLevel: 1,
  },
  Figure: { hasNumbering: true, styleLevel: 1, tof: true },
  Table: { hasNumbering: true, styleLevel: 1, tot: true },
};

function useStyleFixtures(fixtures: Record<string, unknown> = STYLE_FIXTURES) {
  vi.mocked(getCustomStyleByName).mockImplementation((name: string) => {
    const styles = fixtures[name];
    return styles ? { styleName: name, styles } : null;
  });
}

function para(attrs: Record<string, unknown>, text = 'x') {
  const node = schema.node('paragraph', attrs, schema.text(text));
  return getParagraphNumberingInfo(node);
}

type NumberingInfoInput = Parameters<NumberingCounterState['advance']>[0];

function numberingInfo(
  overrides: Partial<NumberingInfoInput> = {}
): NumberingInfoInput {
  return {
    family: 'C',
    level: 1,
    prefix: '',
    numberingStyle: 'decimal',
    hideNumbering: false,
    tot: false,
    tof: false,
    contNumber: false,
    bulletSymbol: '',
    reset: false,
    ...overrides,
  };
}

function resetStyleFixtures(): void {
  useStyleFixtures();
}

describe('NumberingCounterState', () => {
  beforeEach(resetStyleFixtures);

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

describe('getParagraphNumberingInfo', () => {
  beforeEach(resetStyleFixtures);

  it('ignores non-paragraphs, unknown styles, and styles without numbering data', () => {
    expect(getParagraphNumberingInfo(schema.node('embed'))).toBeNull();
    expect(para({ styleName: 'Unknown' })).toBeNull();
    expect(para({ styleName: 'Numberless' })).toBeNull();
  });

  it('derives levels from reserved none-numbering style names', () => {
    expect(para({ styleName: 'None-@#$-2' })).toMatchObject({
      family: 'C',
      level: 2,
      prefix: '',
      bulletSymbol: '',
    });
    expect(para({ styleName: 'None-@#$-0' })).toBeNull();
    expect(para({ styleName: 'None-@#$-not-a-number' })).toBeNull();
    expect(para({ styleName: 'None-@#$-2-None-@#$-3' })).toBeNull();
  });

  it('uses the configured bullet symbol and falls back for unknown bullet keys', () => {
    expect(para({ styleName: 'Bullet' })).toMatchObject({
      level: 0,
      bulletSymbol: '○ ',
    });
    expect(para({ styleName: 'BulletFallback' })).toMatchObject({
      bulletSymbol: '● ',
    });
  });

  it('uses indentation for list styles and style levels for paragraph styles', () => {
    expect(para({ styleName: 'ListItem' })).toMatchObject({
      family: 'L',
      level: 3,
    });
    expect(para({ styleName: 'ListItem', indent: 1 })).toMatchObject({
      family: 'L',
      level: 2,
    });
    expect(para({ styleName: 'Prefix' })).toMatchObject({
      family: 'C',
      level: 1,
      prefix: 'Section ',
    });
  });

  it('carries boolean and string reset attributes into numbering metadata', () => {
    expect(para({ styleName: 'Lvl1', reset: true })).toMatchObject({
      reset: true,
    });
    expect(para({ styleName: 'Lvl1', reset: 'true' })).toMatchObject({
      reset: true,
    });
    expect(para({ styleName: 'Lvl1', reset: false })).toMatchObject({
      reset: false,
    });
  });
});

describe('NumberingCounterState formatting', () => {
  beforeEach(resetStyleFixtures);

  it('formats alphabetic and roman counters', () => {
    expect(new NumberingCounterState().advance(para({ styleName: 'AlphaLower' }))).toBe('a.');
    expect(new NumberingCounterState().advance(para({ styleName: 'AlphaUpper' }))).toBe('A.');
    expect(new NumberingCounterState().advance(para({ styleName: 'RomanLower' }))).toBe('i.');
  });

  it('formats parenthesized and bracketed multilevel labels', () => {
    expect(new NumberingCounterState().advance(para({ styleName: 'Paren' }))).toBe('0).1)');
    expect(new NumberingCounterState().advance(para({ styleName: 'Bracket' }))).toBe('(0).(1)');
  });

  it('returns no label for hidden numbering while still advancing counters', () => {
    const counters = new NumberingCounterState();
    expect(counters.advance(para({ styleName: 'Hidden' }))).toBeNull();
    expect(counters.advance(para({ styleName: 'Lvl1' }))).toBe('2.');
  });

  it('composes continued and standalone figure/table numbers from the base counter', () => {
    const counters = new NumberingCounterState();
    const base = para({ styleName: 'Lvl1' });
    expect(counters.advance(base)).toBe('1.');
    expect(counters.advance(numberingInfo({ tof: true }))).toBe('1.1');
    expect(
      counters.advance(numberingInfo({ tof: true, contNumber: true }))
    ).toBe('1.1');
    expect(counters.advance(numberingInfo({ tot: true }))).toBe('1.1');
    expect(
      counters.advance(numberingInfo({ tot: true, contNumber: true }))
    ).toBe('1.1');
    expect(counters.advance(base)).toBe('2.');
    expect(counters.advance(numberingInfo({ tof: true }))).toBe('2.1');
  });

  it('suppresses hidden standalone labels and returns bullet labels unchanged', () => {
    const counters = new NumberingCounterState();
    expect(
      counters.advance(numberingInfo({ tof: true, hideNumbering: true }))
    ).toBeNull();
    expect(
      counters.advance(numberingInfo({ tot: true, hideNumbering: true }))
    ).toBeNull();
    expect(
      counters.advance(numberingInfo({ bulletSymbol: '✓ ', level: 0 }))
    ).toBe('✓ ');
  });
});

describe('NumberingClipboardPlugin serialization', () => {
  beforeEach(resetStyleFixtures);

  function paragraph(styleName: string | null, text: string) {
    return schema.node('paragraph', { styleName }, schema.text(text));
  }

  function serialize(sliceNodes, selectionPos: number, docNodes) {
    const doc = schema.node('doc', null, docNodes);
    const state = EditorState.create({
      schema,
      doc,
      selection: TextSelection.create(doc, selectionPos),
    });
    const plugin = new NumberingClipboardPlugin();
    const serializer = plugin.spec.props?.clipboardTextSerializer;
    expect(serializer).toBeTypeOf('function');
    return serializer(
      new Slice(Fragment.from(sliceNodes), 0, 0),
      { state }
    );
  }

  it('seeds counters before the selection and serializes nested numbered content', () => {
    const beforeOne = paragraph('Lvl1', 'one');
    const beforeTwo = paragraph('Lvl1', 'two');
    const selectionPos = beforeOne.nodeSize + 2;

    const copied = serialize(
      [
        paragraph('Lvl1', 'copied'),
        paragraph('Hidden', 'hidden'),
        paragraph(null, 'plain'),
        schema.node('section', null, [
          paragraph('Bullet', 'nested bullet'),
        ]),
        schema.node('embed'),
      ],
      selectionPos,
      [beforeOne, beforeTwo]
    );

    const lines = copied.split('\n');
    expect(lines[0]).toBe('2.\tcopied');
    expect(lines[1]).toBe('hidden');
    expect(lines[2]).toBe('plain');
    expect(lines[3]).toBe('○ \tnested bullet');
    expect(lines[4]).toBe('');
  });

  it('continues numbering after all fully preceding paragraphs', () => {
    const first = paragraph('Lvl1', 'first');
    const second = paragraph('Lvl1', 'second');
    const tail = paragraph(null, 'tail');
    const doc = schema.node('doc', null, [first, second, tail]);
    const end = doc.content.size - 2;

    const copied = serialize(
      [paragraph('Prefix', 'continued')],
      end,
      [first, second, tail]
    );

    expect(copied).toBe('Section 3.\tcontinued');
  });
});
