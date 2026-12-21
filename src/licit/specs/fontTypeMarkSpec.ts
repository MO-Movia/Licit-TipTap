/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Mark } from '@tiptap/core';
import type { DOMOutputSpec, MarkSpec, Mark as PMMark } from '@tiptap/pm/model';
import { MARK_FONT_TYPE } from '../../commands/MarkNames';

// [FS] IRAD-1061 2020-09-19
// Now loaded locally, so that it works in closed networks as well.

export const FONT_TYPE_NAMES = [
  'Aclonica',
  'Acme',
  'Alegreya',
  'Arial',
  'Arial Black',
  'Georgia',
  'Tahoma',
  'Times New Roman',
  'Times',
  'Verdana',
  'Courier New',
];

// FS IRAD-988 2020-06-18
// Preload fonts that are listed by default,
// so that even if the font is not available locally, load from web.
export function preLoadFonts(): void {
  for (const name of FONT_TYPE_NAMES) {
    loadAndCacheFont(name);
  };
}

// resolve each font after it is loaded.
const RESOLVED_FONT_NAMES = new Set([]);

function loadAndCacheFont(name) {
  // Cache custom fonts
  RESOLVED_FONT_NAMES.add(name);
}

function getAttrs(domNode: HTMLElement): { name: string } {
  let name = domNode.style?.fontFamily || '';
  let parentFontName =
    (domNode.parentNode as HTMLElement | null)?.style?.fontFamily || '';

  if (name !== '') {
    name = name ? name.replaceAll(/["']/g, '') : '';
  }
  if (parentFontName !== '') {
    parentFontName = parentFontName
      ? parentFontName.replaceAll(/["']/g, '')
      : '';
  }

  return {
    name: name || parentFontName || 'Arial', // Clean up the font name
  };
}

function toDOM(node: PMMark): DOMOutputSpec {
  const { name } = node.attrs;
  const attrs = { style: '' };
  if (name) {
    if (!RESOLVED_FONT_NAMES.has(name)) {
      loadAndCacheFont(name);
    }
    attrs.style = `font-family: ${name}`;
  }
  return ['span', attrs, 0];
}

/**
 * Raw ProseMirror {@link MarkSpec} kept for OrderedMap-based consumers
 * (legacy test schemas) that cannot consume a TipTap extension. The
 * TipTap extension below delegates to the same `getAttrs`/`toDOM`
 * functions so both registration paths stay byte-for-byte identical.
 */
export const FontTypeMarkSpec: MarkSpec = {
  attrs: {
    name: { default: 'Arial' }, // Default font name
  },
  inline: true,
  group: 'inline',
  parseDOM: [{ tag: 'span[style*=font-family]', getAttrs }],
  toDOM,
};

// TipTap Mark Definition
const FontTypeMark = Mark.create({
  name: MARK_FONT_TYPE,

  group: 'inline',

  addAttributes() {
    // Attribute values are parsed exclusively by the `parseHTML` rules'
    // `getAttrs`; `parseHTML: () => null` keeps TipTap from additionally
    // reading `getAttribute(<name>)`, which the legacy spec never did.
    return {
      name: { default: 'Arial', parseHTML: () => null },
    };
  },

  parseHTML() {
    return [{ tag: 'span[style*=font-family]', getAttrs }];
  },

  renderHTML({ mark }) {
    return toDOM(mark);
  },
});

export default FontTypeMark;
