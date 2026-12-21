/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Schema } from '@tiptap/pm/model';
import { EditorState } from '@tiptap/pm/state';
import { EditorView } from '@tiptap/pm/view';
import { CustomstylePlugin } from './index';
import {
  canEditCustomStyles,
  getCustomStylesFromState,
  isCustomStyleNumberingHidden,
} from './customStyle';
import { createSetCustomStylesTransaction } from './SetCustomStylesCommand';
import { toCustomStyleDOM } from './CustomStyleNodeSpec';
import type { Style } from './StyleRuntime';

const paragraphToDOM = (node: Parameters<typeof toCustomStyleDOM>[1]) =>
  toCustomStyleDOM(() => ['p', {}, 0], node);

function createSchema() {
  return new Schema({
    nodes: {
      doc: { content: 'paragraph+' },
      paragraph: {
        attrs: { styleName: { default: null } },
        content: 'text*',
        group: 'block',
        toDOM: paragraphToDOM,
      },
      text: {},
    },
  });
}

function createState(styles: Style[]) {
  const schema = createSchema();
  return EditorState.create({
    schema,
    doc: schema.nodes.doc.create({}, [
      schema.node('paragraph', { styleName: 'Configured' }, schema.text('text')),
    ]),
    plugins: [new CustomstylePlugin({ styles, canEditStyles: true })],
  });
}

describe('custom-style plugin state', () => {
  it('stores the initial synchronous style configuration in plugin state', () => {
    const styles = [
      { styleName: 'Configured', styles: { strong: true } },
    ];
    const state = createState(styles);

    expect(getCustomStylesFromState(state)).toEqual(styles);
    expect(canEditCustomStyles(state)).toBe(true);
    expect(isCustomStyleNumberingHidden(state)).toBe(false);
  });

  it('replaces styles through command transaction metadata', () => {
    const state = createState([
      { styleName: 'Configured', styles: { strong: true } },
    ]);
    const replacement = [
      { styleName: 'Configured', styles: { em: true } },
      { styleName: 'Added', styles: { fontSize: '20' } },
    ];

    const next = state.apply(createSetCustomStylesTransaction(state, replacement));

    expect(getCustomStylesFromState(next)).toEqual(replacement);
    expect(next.doc.eq(state.doc)).toBe(true);
  });

  it('re-renders paragraph style DOM when only plugin style state changes', () => {
    const state = createState([
      { styleName: 'Configured', styles: { fontSize: '12' } },
    ]);
    const host = document.createElement('div');
    document.body.appendChild(host);
    const view = new EditorView(host, { state });
    const paragraph = view.dom.querySelector('p');

    expect(paragraph?.getAttribute('style')).toMatch(/font-size:\s*12pt/);

    view.dispatch(
      createSetCustomStylesTransaction(view.state, [
        { styleName: 'Configured', styles: { fontSize: '20' } },
      ])
    );

    expect(paragraph?.getAttribute('style')).toMatch(/font-size:\s*20pt/);
    expect(getCustomStylesFromState(view.state)[0].styles).toEqual({
      fontSize: '20',
    });
    view.destroy();
    host.remove();
  });
});
