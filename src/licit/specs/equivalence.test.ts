/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 *
 * TEMPORARY equivalence check (delete before reporting): verifies that the
 * TipTap-extension-derived schema specs are behaviorally identical to the
 * legacy raw NodeSpec/MarkSpec objects.
 */

import { getSchema, Node as TiptapNode } from '@tiptap/core';
import OrderedMap from 'orderedmap';
import {
  Schema,
  DOMSerializer,
  DOMParser,
  MarkSpec,
  NodeSpec,
} from '@tiptap/pm/model';

// New extensions
import BulletListNode from './bulletListNodeSpec';
import OrderedListNode, {
  ATTRIBUTE_COUNTER_RESET,
  ATTRIBUTE_FOLLOWING,
} from './orderedListNodeSpec';
import ListItemNode, { ATTRIBUTE_LIST_STYLE_TYPE } from './listItemNodeSpec';
import BookmarkNode from './bookmarkNodeSpec';
import LandscapeSectionNode, {
  LandscapeSectionNodeSpec,
} from './landscapeSectionNodeSpec';
import LinkMark from './linkMarkSpec';
import CodeMark from './codeMarkSpec';
import TextNoWrapMark from './textNoWrapMarkSpec';
import TextSelectionMark from './textSelectionMarkSpec';
import TextSubMark from './textSubMarkSpec';
import TextSuperMark from './textSuperMarkSpec';
import FontSizeMark, { FontSizeMarkSpec } from './fontSizeMarkSpec';
import FontTypeMark, { FontTypeMarkSpec } from './fontTypeMarkSpec';
import LetterSpacingMark from './LetterSpacingMarkSpec';
import TextColorMark from './textColorMarkSpec';
import TextHighlightMark from './textHighlightMarkSpec';
import {
  CombinedStyleMark,
  createCombinedStyleSpec,
} from '../../plugins/combined-style';

// ---------- legacy raw specs (copied verbatim from git HEAD) ----------

import { ATTRIBUTE_INDENT, MIN_INDENT_LEVEL } from './paragraphNodeSpec';

// The legacy spec exported this constant; the verbatim replica below needs it.
const RESERVED_STYLE_NONE = 'None';
import convertToCSSPTValue from '../convertToCSSPTValue';
import { toCSSColor, isTransparent } from '../toCSSColor';

const BulletListNodeSpec: NodeSpec = {
  attrs: {
    id: { default: null },
    indent: { default: 0 },
    listStyleType: { default: null },
  },
  group: 'block',
  content: 'list_item+',
  parseDOM: [
    {
      tag: 'ul',
      getAttrs(dom: HTMLElement): Record<string, unknown> {
        const listStyleType =
          dom.getAttribute(ATTRIBUTE_LIST_STYLE_TYPE) || null;
        const indent = dom.hasAttribute(ATTRIBUTE_INDENT)
          ? Number.parseInt(dom.getAttribute(ATTRIBUTE_INDENT), 10)
          : MIN_INDENT_LEVEL;
        return { indent, listStyleType };
      },
    },
  ],
  toDOM(node): import('@tiptap/pm/model').DOMOutputSpec {
    const { indent, listStyleType } = node.attrs;
    const attrs = { type: '' };
    attrs[ATTRIBUTE_INDENT] = indent;
    if (listStyleType) {
      attrs[ATTRIBUTE_LIST_STYLE_TYPE] = listStyleType;
    }
    let htmlListStyleType = listStyleType;
    const AUTO = ['disc', 'square', 'circle'];
    if (!htmlListStyleType || htmlListStyleType === 'disc') {
      htmlListStyleType = AUTO[indent % AUTO.length];
    }
    attrs.type = htmlListStyleType;
    return ['ul', attrs, 0];
  },
};

const OrderedListNodeSpec: NodeSpec = {
  attrs: {
    id: { default: null },
    counterReset: { default: null },
    indent: { default: MIN_INDENT_LEVEL },
    following: { default: null },
    listStyleType: { default: null },
    name: { default: null },
    start: { default: 1 },
    type: { default: 'decimal' },
  },
  group: 'block',
  content: 'list_item+',
  parseDOM: [
    {
      tag: 'ol',
      getAttrs(dom: HTMLElement): Record<string, unknown> {
        const listStyleType = dom.getAttribute(ATTRIBUTE_LIST_STYLE_TYPE);
        const counterReset =
          dom.getAttribute(ATTRIBUTE_COUNTER_RESET) || undefined;
        const start = dom.hasAttribute('start')
          ? Number.parseInt(dom.getAttribute('start'), 10)
          : 1;
        const indent = dom.hasAttribute(ATTRIBUTE_INDENT)
          ? Number.parseInt(dom.getAttribute(ATTRIBUTE_INDENT), 10)
          : MIN_INDENT_LEVEL;
        const name = dom.getAttribute('name') || undefined;
        const following = dom.getAttribute(ATTRIBUTE_FOLLOWING) || undefined;
        const type = dom.getAttribute('type') || undefined;
        return {
          counterReset,
          following,
          indent,
          listStyleType,
          name,
          start,
          type,
        };
      },
    },
  ],
  toDOM(node): import('@tiptap/pm/model').DOMOutputSpec {
    const {
      start,
      indent,
      listStyleType,
      counterReset,
      following,
      name,
      type,
    } = node.attrs;
    const attrs: Record<string, unknown> = { [ATTRIBUTE_INDENT]: indent };
    if (counterReset === 'none') attrs[ATTRIBUTE_COUNTER_RESET] = counterReset;
    if (following) attrs[ATTRIBUTE_FOLLOWING] = following;
    if (listStyleType) attrs[ATTRIBUTE_LIST_STYLE_TYPE] = listStyleType;
    if (start !== 1) attrs.start = start;
    if (name) attrs.name = name;
    let htmlListStyleType = listStyleType;
    const AUTO = ['decimal', 'lower-alpha', 'lower-roman'];
    if (!htmlListStyleType || htmlListStyleType === 'decimal') {
      htmlListStyleType = AUTO[indent % AUTO.length];
    }
    const cssCounterName = `ltt-counter-${indent}`;
    const counterIsLinked = counterReset === 'none' || !!following;
    if ('x.x.x' === type) {
      if (RESERVED_STYLE_NONE === node.attrs.styleName) {
        attrs.style =
          `--ltt-counter-name: ${cssCounterName};` +
          `--ltt-counter-reset: ${counterIsLinked ? 'none' : start - 1};` +
          `--ltt-list-style-type: ${htmlListStyleType}`;
      } else {
        const cssName = `ltt-counter-${indent}`;
        let cssReset = `ltt-counter-${indent} ${start - 1} `;
        for (let i = 0; i < indent; i++) cssReset += `ltt-counter-${i} 1 `;
        attrs.style =
          `--ltt-counter-name: ${cssName};` + `counter-reset: ${cssReset};`;
      }
    } else {
      attrs.style =
        `--ltt-counter-name: ${cssCounterName};` +
        `--ltt-counter-reset: ${counterIsLinked ? 'none' : start - 1};` +
        `--ltt-list-style-type: ${htmlListStyleType}`;
    }
    attrs.type = type;
    return ['ol', attrs, 0];
  },
};

const ListItemNodeSpec: NodeSpec = {
  attrs: { align: { default: null } },
  content: 'paragraph block*',
  parseDOM: [
    {
      tag: 'li',
      getAttrs(dom: HTMLElement): Record<string, unknown> {
        const attrs: Record<string, unknown> = {};
        const { textAlign } = dom.style;
        let align: string | null = dom.dataset.align || textAlign || '';
        align = /(left|right|center|justify)/.test(align) ? align : null;
        if (align) attrs.align = align;
        return attrs;
      },
    },
  ],
  toDOM(node): import('@tiptap/pm/model').DOMOutputSpec {
    const attrs = {};
    const { align } = node.attrs;
    if (align) attrs['data-align'] = align;
    return ['li', attrs, 0];
  },
};

const BookmarkNodeSpec: NodeSpec = {
  inline: true,
  attrs: { id: { default: null }, visible: { default: null } },
  group: 'inline',
  draggable: true,
  parseDOM: [
    {
      tag: 'a[data-bookmark-id]',
      getAttrs(dom: HTMLElement) {
        return {
          id: dom.getAttribute('data-bookmark-id'),
          visible: dom.getAttribute('data-bookmark-visible') === 'true',
        };
      },
    },
  ],
  toDOM(node) {
    const { id, visible } = node.attrs;
    const attrs = id
      ? {
          'data-bookmark-id': id,
          'data-bookmark-visible': visible,
          id,
        }
      : {};
    return ['a', attrs];
  },
};

const LinkMarkSpec: MarkSpec = {
  attrs: {
    href: { default: null },
    rel: { default: 'noopener noreferrer nofollow' },
    target: { default: 'blank' },
    title: { default: null },
    selectionId: { default: null },
  },
  inclusive: false,
  parseDOM: [
    {
      tag: 'a[href]',
      getAttrs: (dom: HTMLElement) => {
        const href = dom.getAttribute('href');
        const target = href?.startsWith('#') ? '' : 'blank';
        const selectionId = dom.getAttribute('selectionId') || '';
        return {
          href: dom.getAttribute('href'),
          title: dom.getAttribute('title'),
          target,
          selectionId,
        };
      },
    },
  ],
  toDOM(node) {
    return ['a', { ...node.attrs, onclick: 'return false' }, 0];
  },
};

const CodeMarkSpec: MarkSpec = {
  parseDOM: [{ tag: 'code' }],
  toDOM() {
    return ['code', 0];
  },
};

const TextNoWrapMarkSpec: MarkSpec = {
  parseDOM: [{ tag: 'nobr' }],
  toDOM() {
    return ['nobr', 0];
  },
};

const TextSelectionMarkSpec: MarkSpec = {
  attrs: { id: { default: '' } },
  inline: true,
  group: 'inline',
  parseDOM: [{ tag: 'ltt-text-selection' }],
  toDOM() {
    return ['ltt-text-selection', { class: 'ltt-text-selection' }, 0];
  },
};

const TextSubMarkSpec: MarkSpec = {
  parseDOM: [
    {
      tag: 'sub',
      priority: 150,
    },
    {
      style: 'vertical-align',
      getAttrs: (value) => (value === 'sub' ? {} : null),
    },
  ],
  toDOM() {
    return ['sub', 0];
  },
};

const TextSuperMarkSpec: MarkSpec = {
  parseDOM: [
    {
      tag: 'sup',
    },
    {
      style: 'vertical-align',
      getAttrs: (value) => (value === 'sup' ? {} : null),
    },
  ],
  toDOM() {
    return ['sup', 0];
  },
};

const TextColorMarkSpec: MarkSpec = {
  attrs: {
    color: { default: null },
  },
  inline: true,
  group: 'inline',
  parseDOM: [
    {
      tag: 'span[style*=color]',
      getAttrs: (dom: HTMLElement) => {
        const { color } = dom.style;
        return { color: toCSSColor(color) };
      },
    },
  ],
  toDOM(node) {
    const { color } = node.attrs;
    const attrs: Record<string, unknown> = { style: '' };
    if (color) {
      attrs.style = `color: ${color};`;
    }
    return ['span', attrs, 0];
  },
};

const TextHighlightMarkSpec: MarkSpec = {
  attrs: {
    highlightColor: { default: null },
  },
  inline: true,
  group: 'inline',
  parseDOM: [
    {
      tag: 'span[style*=background-color]',
      priority: 100,
      getAttrs: (dom: HTMLElement) => {
        const { backgroundColor } = dom.style;
        const color = toCSSColor(backgroundColor);
        return {
          highlightColor: isTransparent(color) ? '' : color,
        };
      },
    },
  ],
  toDOM(node) {
    const { highlightColor } = node.attrs;
    const attrs: Record<string, unknown> = { style: '' };
    if (highlightColor) {
      attrs.style = `background-color: ${highlightColor};`;
    }
    return ['span', attrs, 0];
  },
};

const LetterSpacingMarkSpec: MarkSpec = {
  attrs: {
    letterSpacing: { default: null },
  },
  inline: true,
  group: 'inline',
  parseDOM: [
    {
      tag: 'span[style*=letter-spacing]',
      getAttrs: (dom: HTMLElement) => ({
        letterSpacing: dom.style.letterSpacing || null,
      }),
    },
  ],
  toDOM(mark) {
    const { letterSpacing } = mark.attrs;
    const attrs: Record<string, unknown> = {};
    if (letterSpacing) {
      attrs.style = `letter-spacing: ${letterSpacing};`;
    }
    return ['span', attrs, 0];
  },
};

const _parseFontPointSize = (value: string): number =>
  Math.round(convertToCSSPTValue(value) * 1000) / 1000;

// ---------- build both schemas ----------

const DocStub = TiptapNode.create({
  name: 'doc',
  topNode: true,
  content: 'block+',
  renderHTML() {
    return ['div', 0];
  },
});
const TextStub = TiptapNode.create({ name: 'text', group: 'inline' });
const ParagraphStub = TiptapNode.create({
  name: 'paragraph',
  group: 'block',
  content: 'inline*',
  renderHTML() {
    return ['p', 0];
  },
});

const nodeExts = [
  BulletListNode,
  OrderedListNode,
  ListItemNode,
  LandscapeSectionNode,
  BookmarkNode,
];
const markExts = [
  LinkMark,
  TextNoWrapMark,
  CodeMark,
  CombinedStyleMark,
  FontSizeMark,
  FontTypeMark,
  TextSuperMark,
  TextSubMark,
  TextColorMark,
  TextHighlightMark,
  TextSelectionMark,
  LetterSpacingMark,
];

const extSchema = getSchema([
  DocStub,
  TextStub,
  ParagraphStub,
  ...nodeExts,
  ...markExts,
]);

const legacyNodeSpecs: Record<string, NodeSpec> = {
  bullet_list: BulletListNodeSpec,
  ordered_list: OrderedListNodeSpec,
  list_item: ListItemNodeSpec,
  landscape_section: LandscapeSectionNodeSpec,
  bookmark: BookmarkNodeSpec,
};
const legacyMarkSpecs: Record<string, MarkSpec> = {
  link: LinkMarkSpec,
  'mark-no-break': TextNoWrapMarkSpec,
  code: CodeMarkSpec,
  combinedStyle: createCombinedStyleSpec('combinedStyle'),
  'mark-font-size': FontSizeMarkSpec,
  'mark-font-type': FontTypeMarkSpec,
  super: TextSuperMarkSpec,
  sub: TextSubMarkSpec,
  'mark-text-color': TextColorMarkSpec,
  'mark-text-highlight': TextHighlightMarkSpec,
  'mark-text-selection': TextSelectionMarkSpec,
  'mark-letter-spacing': LetterSpacingMarkSpec,
};

const legacySchema = new Schema({
  nodes: OrderedMap.from({
    doc: { content: 'block+', toDOM: () => ['div', 0] },
    paragraph: {
      group: 'block',
      content: 'inline*',
      toDOM: () => ['p', 0],
    },
    text: { group: 'inline' },
    ...legacyNodeSpecs,
  }),
  marks: OrderedMap.from(legacyMarkSpecs),
});

function serialize(schema: Schema, html: string): string {
  const dom = document.createElement('div');
  dom.innerHTML = html;
  const parsed = DOMParser.fromSchema(schema).parse(dom);
  const frag = DOMSerializer.fromSchema(schema).serializeFragment(
    parsed.content
  );
  const out = document.createElement('div');
  out.appendChild(frag);
  return out.innerHTML;
}

describe('schema equivalence (legacy specs vs TipTap extensions)', () => {
  const cases: Array<[string, string]> = [
    [
      'bullet list',
      '<ul data-indent="1" data-list-style-type="square"><li><p>x</p></li></ul>',
    ],
    // ordered_list intentionally diverges: its `x.x.x` counter behaviour no
    // longer reads `styleName` (the attr never existed on ordered_list);
    // orderedListNodeSpec.test.ts pins the new output instead.
    ['link', '<p><a href="https://x.com" title="T">lnk</a></p>'],
    ['anchor link', '<p><a href="#inner">lnk</a></p>'],
    ['code', '<p><code>y</code></p>'],
    ['nobr', '<p><nobr>z</nobr></p>'],
    [
      'font size',
      '<p><span style="font-size: 14pt" overridden="true">s</span></p>',
    ],
    ['font family', '<p><span style="font-family: Tahoma">t</span></p>'],
    ['sub', '<p><sub overridden="true">d</sub></p>'],
    ['sup', '<p><sup>u</sup></p>'],
    ['text color', '<p><span style="color: #ff0000">c</span></p>'],
    ['highlight', '<p><span style="background-color: #00ff00">h</span></p>'],
    ['letter spacing', '<p><span style="letter-spacing: 2px">l</span></p>'],
    ['selection', '<p><ltt-text-selection>s</ltt-text-selection></p>'],
  ];

  it.each(cases)('%s', (_name, html) => {
    const legacy = serialize(legacySchema, html);
    const ext = serialize(extSchema, html);
    expect(ext).toBe(legacy);
  });

  it('parsed attrs are identical for tricky inputs', () => {
    const dom = document.createElement('div');
    dom.innerHTML =
      '<ul id="weird" indent="9" data-indent="1"><li data-align="right"><p>x</p></li></ul>' +
      '<ol name="n" type="bad"><li><p>y</p></li></ol>' +
      '<p><a href="https://a" rel="noopener">r</a></p>';
    const l = DOMParser.fromSchema(legacySchema).parse(dom);
    const e = DOMParser.fromSchema(extSchema).parse(dom);
    expect(e.toJSON()).toEqual(l.toJSON());
  });
});
