/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import type { Node } from '@tiptap/pm/model';
import { InfoIconNodeSpec } from './infoIconNodeSpec';

const node = {
  attrs: {
    from: 0,
    to: 9,
    description: 'Test description',
    // "{"name":"fa fa-adn","unicode":"&#xf170;","selected":false}"
    infoIcon: {
      name: 'fa fa-adn',
      selected: false,
      unicode: '&#xf170',
    },
  },
} as unknown as Node;

describe('InfoIconNodeSpec', () => {
  it('dom should have matching node attributes', () => {
    const outputspec = InfoIconNodeSpec.toDOM(node);
    const infoDom = [];
    const { from, to, description, infoIcon } = node.attrs;

    const attrs: Record<string, unknown> = {
      from,
      to,
      description,
      infoIcon,
    };
    attrs.from = from;
    attrs.to = to;
    attrs.description = description;
    attrs.infoIcon = JSON.stringify(infoIcon);

    infoDom.push('infoicon', attrs, 0);
    expect(outputspec).toEqual(infoDom);
  });
  it('parse dom attributes', () => {
    const dom = document.createElement('span');
    dom.setAttribute('from', '0');
    dom.setAttribute('to', '9');
    dom.setAttribute('description', node.attrs.description);
    dom.setAttribute('infoIcon', JSON.stringify(node.attrs.infoIcon));

    const { from, to, description, infoIcon } = node.attrs;

    const attsOutput: Record<string, unknown> = {
      from,
      to,
      description,
      infoIcon,
    };
    const attrs: Record<string, unknown> = {
      from,
      to,
      description,
      infoIcon,
    };
    attrs.from = dom.getAttribute('from');
    attrs.to = dom.getAttribute('to');
    attrs.description = dom.getAttribute('description');
    attrs.infoIcon = dom.getAttribute('infoIcon');

    attsOutput.from = dom.getAttribute('from');
    attsOutput.to = dom.getAttribute('to');
    attsOutput.description = dom.getAttribute('description');
    const jsonStr = JSON.stringify(node.attrs.infoIcon);
    attsOutput.infoIcon = JSON.parse(jsonStr);

    const getAttrs = InfoIconNodeSpec.parseDOM[0].getAttrs(dom);
    expect(getAttrs).toEqual(attsOutput);
  });

  it('parse dom attributes with null', () => {
    const dom = document.createElement('span');
    const { from, to, description, infoIcon } = node.attrs;

    const attrs: Record<string, unknown> = {
      from,
      to,
      description,
      infoIcon,
    };
    attrs.from = dom.getAttribute('from');
    attrs.to = dom.getAttribute('to');
    attrs.description = dom.getAttribute('description');
    attrs.infoIcon = dom.getAttribute('infoIcon');

    const getAttrs = InfoIconNodeSpec.parseDOM[0].getAttrs(dom);
    expect(getAttrs).toStrictEqual(attrs);
  });

  it('survives a malformed infoIcon JSON attribute', () => {
    const dom = document.createElement('span');
    dom.setAttribute('from', 'a');
    dom.setAttribute('infoIcon', '{not valid json');

    let getAttrs;
    expect(() => {
      getAttrs = InfoIconNodeSpec.parseDOM[0].getAttrs(dom);
    }).not.toThrow();
    // The other attrs still parse; infoIcon falls back to null.
    expect(getAttrs).toMatchObject({ from: 'a', infoIcon: null });
  });
});
