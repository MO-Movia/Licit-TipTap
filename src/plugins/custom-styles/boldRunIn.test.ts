/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { EditorState } from '@tiptap/pm/state';
import { Schema } from '@tiptap/pm/model';
import { DecorationSet } from '@tiptap/pm/view';
import { describe, expect, it } from 'vitest';
import {
  boldRunInLength,
  createBoldRunInPlugin,
  parentRunInLength,
  styleHasBoldRunIn,
} from './boldRunIn';
import { CustomstylePlugin } from './index';
import type { Style } from './StyleRuntime';

const schema = new Schema({
  nodes: {
    doc: { content: 'paragraph+' },
    paragraph: {
      attrs: { styleName: { default: null } },
      content: 'text*',
      group: 'block',
    },
    text: {},
  },
  marks: {
    combinedStyle: {
      attrs: { bold: { default: null } },
    },
  },
});

function para(styleName: string, text: string) {
  return schema.node('paragraph', { styleName }, schema.text(text));
}

function makeState(
  doc: ReturnType<typeof para>[],
  styles: Style[] = []
) {
  return EditorState.create({
    schema,
    doc: schema.nodes.doc.create({}, doc),
    plugins: [
      new CustomstylePlugin({ styles }),
      createBoldRunInPlugin(),
    ],
  });
}

function decorationsOf(state: EditorState): DecorationSet {
  return state.plugins
    .map((plugin) => plugin.getState(state) as DecorationSet | undefined)
    .find((value) => value instanceof DecorationSet);
}

describe('boldRunInLength', () => {
  it('returns 0 without flags', () => {
    expect(boldRunInLength('Hello world.', false, false)).toBe(0);
    expect(boldRunInLength('', true, true)).toBe(0);
  });

  it('boldSentence covers the first sentence including its terminator', () => {
    expect(boldRunInLength('One. Two.', true, true)).toBe(4);
    expect(boldRunInLength('Wow! Then.', true, true)).toBe(4);
    expect(boldRunInLength('No terminator here', true, true)).toBe(0);
  });

  it('boldSentence alone does not render — legacy gated on boldPartial', () => {
    expect(boldRunInLength('One. Two.', true, false)).toBe(0);
  });

  it('boldPartial covers the first word', () => {
    expect(boldRunInLength('Word then rest', false, true)).toBe(4);
    expect(boldRunInLength('Single', false, true)).toBe(6);
  });

  it('boldSentence wins when both flags set', () => {
    expect(boldRunInLength('A b. c', true, true)).toBe(4);
  });
});

describe('boldRunIn decorations', () => {
  it('decorates the first sentence of a boldSentence-styled paragraph', () => {
    const state = makeState(
      [para('RunIn', 'Head. Body text.')],
      [
        {
          styleName: 'RunIn',
          styles: { boldSentence: true, boldPartial: true },
        },
      ]
    );
    const found = decorationsOf(state).find();
    expect(found).toHaveLength(1);
    expect(found[0].from).toBe(1);
    expect(found[0].to).toBe(6);
  });

  it('skips paragraphs without a flagged style', () => {
    const state = makeState(
      [para('Plain', 'Head. Body.')],
      [{ styleName: 'Plain', styles: {} }]
    );
    expect(decorationsOf(state).find()).toHaveLength(0);
  });

  it('skips the reserved None style despite its boilerplate flag', () => {
    const state = makeState([para('None', 'Head. Body.')]);
    expect(decorationsOf(state).find()).toHaveLength(0);
  });

  it('skips ranges carrying an explicit combinedStyle bold:false mark', () => {
    const off = schema.marks.combinedStyle.create({ bold: false });
    const state = makeState(
      [
        schema.node('paragraph', { styleName: 'RunIn' }, [
          schema.text('Head'),
          schema.text(' suppressed', [off]),
          schema.text('.'),
        ]),
      ],
      [
        {
          styleName: 'RunIn',
          styles: { boldSentence: true, boldPartial: true },
        },
      ]
    );
    // 'Head suppressed.' run-in is [1,17); the negated ' suppressed' span
    // must not be decorated — the run-in's own inline font-weight would
    // otherwise re-bold text the user un-bolded.
    const found = decorationsOf(state)
      .find()
      .map((d) => [d.from, d.to]);
    expect(found).toEqual([
      [1, 5],
      [16, 17],
    ]);
  });

  it('recomputes the boundary when punctuation is typed', () => {
    const state = makeState(
      [para('RunIn', 'Head body text.')],
      [
        {
          styleName: 'RunIn',
          styles: { boldSentence: true, boldPartial: true },
        },
      ]
    );
    const tr = state.tr.insertText('.', 5); // 'Head. body text.'
    const next = state.apply(tr);
    const found = decorationsOf(next).find();
    expect(found).toHaveLength(1);
    expect(found[0].to).toBe(6);
  });
});

describe('styleHasBoldRunIn', () => {
  it('reports true inside the run-in and false outside', () => {
    const styles = [
      {
        styleName: 'RunIn',
        styles: { boldSentence: true, boldPartial: true },
      },
    ];
    const node = para('RunIn', 'Head. Body.');
    expect(styleHasBoldRunIn(node, 0, styles)).toBe(true);
    expect(styleHasBoldRunIn(node, 4, styles)).toBe(true);
    expect(styleHasBoldRunIn(node, 5, styles)).toBe(false);
    expect(styleHasBoldRunIn(node, undefined, styles)).toBe(false);
    expect(parentRunInLength(node, styles)).toBe(5);
  });
});
