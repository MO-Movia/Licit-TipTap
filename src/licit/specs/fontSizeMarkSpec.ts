/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Mark } from '@tiptap/core';
import type { DOMOutputSpec, MarkSpec, Mark as PMMark } from '@tiptap/pm/model';
import { MARK_FONT_SIZE } from '../../commands/MarkNames';

import convertToCSSPTValue from '../convertToCSSPTValue';

const parseFontPointSize = (value: string): number =>
  Math.round(convertToCSSPTValue(value) * 1000) / 1000;

function getAttrs(domNode: HTMLElement): { pt: number } {
  const fontSize = domNode.style?.fontSize || '';
  let ptValue = 0;
  let _mptValue = 0;

  const parentFontsize =
    (domNode.parentNode as HTMLElement | null)?.style.fontSize || '';

  if (fontSize !== '') {
    ptValue = parseFontPointSize(fontSize);
  }
  if (parentFontsize !== '') {
    _mptValue = parseFontPointSize(parentFontsize);
  }

  return { pt: ptValue || _mptValue };
}

function toDOM(node: PMMark): DOMOutputSpec {
  const { pt } = node.attrs;
  const attrs = { style: '', class: '' };

  if (pt) {
    attrs.style = `font-size: ${pt}pt;`;
    attrs.class = 'ltt-font-size-mark';
  }

  return ['span', attrs, 0];
}

/**
 * Raw ProseMirror {@link MarkSpec} kept for OrderedMap-based consumers
 * (legacy test schemas) that cannot consume a TipTap extension. The
 * TipTap extension below delegates to the same `getAttrs`/`toDOM`
 * functions so both registration paths stay byte-for-byte identical.
 */
export const FontSizeMarkSpec: MarkSpec = {
  attrs: {
    pt: { default: null },
  },
  inline: true,
  group: 'inline',
  parseDOM: [{ tag: 'span[style*=font-size]', getAttrs }],
  toDOM,
};

// TipTap Mark Definition
const FontSizeMark = Mark.create({
  name: MARK_FONT_SIZE,

  group: 'inline',

  addAttributes() {
    // Attribute values are parsed exclusively by the `parseHTML` rules'
    // `getAttrs`; `parseHTML: () => null` keeps TipTap from additionally
    // reading `getAttribute(<name>)`, which the legacy spec never did.
    return {
      pt: { default: null, parseHTML: () => null },
    };
  },

  parseHTML() {
    return [{ tag: 'span[style*=font-size]', getAttrs }];
  },

  renderHTML({ mark }) {
    return toDOM(mark);
  },
});

export default FontSizeMark;
