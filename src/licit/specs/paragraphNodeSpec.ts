/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Node, mergeAttributes } from '@tiptap/core';
import toCSSLineSpacing from '../toCSSLineSpacing';
import convertToCSSPTValue from '../convertToCSSPTValue';
import { DOMOutputSpec } from '@tiptap/pm/model';
import {
  toCustomStyleDOM,
  ATTRIBUTE_STYLE_NAME,
} from '../../plugins/custom-styles/CustomStyleNodeSpec';

// This assumes that every 36pt maps to one indent level.
export const INDENT_MARGIN_PT_SIZE = 36;
export const MIN_INDENT_LEVEL = 0;
export const MAX_INDENT_LEVEL = 7;
export const ATTRIBUTE_INDENT = 'data-indent';
export const ATTRIBUTE_STYLE_LEVEL = 'data-style-level';
export const ATTRIBUTE_PARAGRAPH_SPACING_BEFORE =
  'data-paragraph-spacing-before';
export const ATTRIBUTE_PARAGRAPH_SPACING_AFTER =
  'data-paragraph-spacing-after';
const cssVal = new Set<string>(['', '0%', '0pt', '0px']);

export const EMPTY_CSS_VALUE = cssVal;

export type AttrType = {
  align?;
  lineSpacing?;
  marginTop?;
  marginBottom?;
  marginLeft?;
  marginRight?;
  paddingTop?;
  paddingBottom?;
  pageBreak?: boolean;
  style?: string;
  id?;
  level?;
  type?;
  visible?;
  indent?;
  reset?: boolean | string | null;
  listStyleType?;
  class?;
  latex?;
  name?;
  size?;
  paragraphSpacingBefore?;
  paragraphSpacingAfter?;
};

const ALIGN_PATTERN = /(left|right|center|justify)/;
const REGEX_SPECIAL_CHARS = /[.*+?^${}()|[\]\\]/g;

/**
 * Compiled `getInlineStyleProperty` patterns keyed by CSS property name.
 * Property names come from a small fixed set, so this stays bounded.
 */
const INLINE_STYLE_PATTERN_CACHE = new Map<string, RegExp>();

/**
 * Every paragraph `parseHTML` attribute handler used to recompute the same
 * derived attrs (~9 calls per `<p>`). Memoize on the element so a single
 * parse computes them once.
 */
const PARAGRAPH_DOM_ATTRS_CACHE = new WeakMap<
  HTMLElement,
  Record<string, unknown>
>();

type ParagraphStyleAttrs = Pick<
  AttrType,
  | 'align'
  | 'lineSpacing'
  | 'paragraphSpacingBefore'
  | 'paragraphSpacingAfter'
>;

function getAttrs(dom: HTMLElement): Record<string, unknown> {
  const cached = PARAGRAPH_DOM_ATTRS_CACHE.get(dom);
  if (cached) {
    return cached;
  }

  const attrs = computeAttrs(dom);
  PARAGRAPH_DOM_ATTRS_CACHE.set(dom, attrs);
  return attrs;
}

function computeAttrs(dom: HTMLElement): Record<string, unknown> {
  const { lineHeight, textAlign, marginLeft, marginTop, marginBottom } =
    dom.style;

  let align = dom.getAttribute('align') || textAlign || 'left';
  align = ALIGN_PATTERN.test(align) ? align : null;

  let indent = Number.parseInt(dom.getAttribute(ATTRIBUTE_INDENT), 10);

  if (!indent && marginLeft) {
    indent = convertMarginLeftToIndentValue(marginLeft);
  }

  indent = indent || MIN_INDENT_LEVEL;

  const lineSpacing = lineHeight ? toCSSLineSpacing(lineHeight) : null;

  // `reset` marks a numbered paragraph whose list counters restart
  // (serialized as `reset="true"`; any other value parses back to null).
  const reset = dom.getAttribute('reset') === 'true' ? true : null;
  const id = dom.getAttribute('id') || '';
  // Absent ids parse to `null` (not '') so they stay equal to the schema
  // defaults and do not dirty round-tripped nodes.
  const selectionId = dom.getAttribute('selectionId') || null;
  const objectId = dom.getAttribute('objectId') || null;
  // Set by the ObjectId plugin on edited paragraphs; plain attr so it
  // round-trips through document JSON.
  const dirty = dom.getAttribute('dirty') === 'true' || null;
  // Decoration flags read by the floating-menu/slice plugins.
  const isDeco = {
    isTag: dom.getAttribute('isTag') === 'true',
    isComment: dom.getAttribute('isComment') === 'true',
    isSlice: dom.getAttribute('isSlice') === 'true',
  };
  // Per-paragraph spacing overrides are plain string attrs holding pt values.
  // They parse back from the rendered margin-top/margin-bottom inline styles
  // (or the explicit data attrs) so HTML round-trips cleanly.
  const paragraphSpacingBefore = resolveParagraphSpacingValue(
    dom,
    'margin-top',
    marginTop,
    ATTRIBUTE_PARAGRAPH_SPACING_BEFORE
  );
  const paragraphSpacingAfter = resolveParagraphSpacingValue(
    dom,
    'margin-bottom',
    marginBottom,
    ATTRIBUTE_PARAGRAPH_SPACING_AFTER
  );
  return {
    align,
    indent,
    lineSpacing,
    paragraphSpacingBefore,
    paragraphSpacingAfter,
    reset,
    id,
    selectionId,
    objectId,
    dirty,
    isDeco,
  };
}

function resolveParagraphSpacingValue(
  dom: HTMLElement,
  cssProperty: string,
  styleValue: string,
  attrName: string
): string | null {
  const dataValue = dom.getAttribute(attrName);
  if (dataValue !== null && dataValue !== '') {
    return dataValue;
  }

  const raw = styleValue || getInlineStyleProperty(dom, cssProperty);
  if (!raw) {
    return null;
  }
  const ptValue = convertToCSSPTValue(raw);
  return ptValue ? String(ptValue) : '0';
}

function getInlineStyleProperty(
  dom: HTMLElement,
  propertyName: string
): string | null {
  const inlineStyle = dom.getAttribute('style') || '';
  if (!inlineStyle) {
    return null;
  }

  let regexp = INLINE_STYLE_PATTERN_CACHE.get(propertyName);
  if (!regexp) {
    const escapedProperty = propertyName.replaceAll(
      REGEX_SPECIAL_CHARS,
      String.raw`\$&`
    );
    regexp = new RegExp(
      String.raw`(?:^|;)\s*${escapedProperty}\s*:\s*([^;]+)`,
      'i'
    );
    INLINE_STYLE_PATTERN_CACHE.set(propertyName, regexp);
  }
  const match = regexp.exec(inlineStyle);
  if (!match?.[1]) {
    return null;
  }

  const value = match[1].trim();
  return value || null;
}

function getStyle(attrs: { [key: string]: unknown }): string {
  return getStyleEx(attrs);
}

function getStyleEx({
  align,
  lineSpacing,
  paragraphSpacingBefore,
  paragraphSpacingAfter,
}: ParagraphStyleAttrs): string {
  let style = '';
  if (align && align !== 'left') {
    style += `text-align: ${align};`;
  }

  if (lineSpacing) {
    const cssLineSpacing = toCSSLineSpacing(lineSpacing);
    style +=
      `line-height: ${cssLineSpacing};` +
      // This creates the local css variable `--ltt-content-line-height`
      // that its children may apply.
      `--ltt-content-line-height: ${cssLineSpacing};`;
  }

  if (
    paragraphSpacingBefore !== null &&
    paragraphSpacingBefore !== undefined &&
    paragraphSpacingBefore !== ''
  ) {
    style += `margin-top: ${paragraphSpacingBefore}pt;`;
  }

  if (
    paragraphSpacingAfter !== null &&
    paragraphSpacingAfter !== undefined &&
    paragraphSpacingAfter !== ''
  ) {
    style += `margin-bottom: ${paragraphSpacingAfter}pt;`;
  }

  return style;
}

function toDOM(node): DOMOutputSpec {
  const { indent, id, selectionId, reset, isDeco } = node.attrs;
  const attrs = { ...node.attrs };
  const style = getStyle(node.attrs);

  // `isDeco` is an object attr; emitting it verbatim would serialize as
  // `isDeco="[object Object]"`. Decompose into the legacy `isTag`/
  // `isComment`/`isSlice` flags instead.
  delete attrs.isDeco;
  if (isDeco) {
    if (isDeco.isTag !== undefined) {
      attrs.isTag = String(isDeco.isTag);
    }
    if (isDeco.isComment !== undefined) {
      attrs.isComment = String(isDeco.isComment);
    }
    if (isDeco.isSlice !== undefined) {
      attrs.isSlice = String(isDeco.isSlice);
    }
  }

  if (style) {
    attrs.style = style;
  }

  // Normalize the tri-state `reset` attr: only emit `reset="true"`,
  // never `reset="false"`/`reset="null"`.
  if (reset === true || reset === 'true') {
    attrs.reset = 'true';
  } else {
    delete attrs.reset;
  }

  if (indent) {
    attrs[ATTRIBUTE_INDENT] = String(indent);
  }
  if (id) {
    attrs.id = id;
  }

  if (selectionId) {
    attrs.selectionId = selectionId;
  }

  return ['p', attrs, 0];
}

export const toParagraphDOM = toDOM;
export const getParagraphNodeAttrs = getAttrs;
export const getParagraphStyle = getStyle;

export function convertMarginLeftToIndentValue(marginLeft: string): number {
  const ptValue = convertToCSSPTValue(marginLeft);
  return Math.min(
    Math.max(Math.floor(ptValue / INDENT_MARGIN_PT_SIZE), MIN_INDENT_LEVEL),
    MAX_INDENT_LEVEL
  );
}

// TipTap Node Definition
const ParagraphNode = Node.create({
  name: 'paragraph',

  priority: 1000,

  addOptions() {
    return {
      HTMLAttributes: {},
    };
  },

  group: 'block',

  content: 'inline*',

  defining: true,

  addAttributes() {
    return {
      align: {
        default: null,
        parseHTML: (element) =>
          getAttrs(element).align,
        renderHTML: (attributes) => {
          if (!attributes.align) return {};
          return { align: String(attributes.align) };
        },
      },
      id: {
        default: null,
        parseHTML: (element) => getAttrs(element).id,
        renderHTML: (attributes) => {
          if (!attributes.id) return {};
          return { id: attributes.id };
        },
      },
      indent: {
        default: null,
        parseHTML: (element) => getAttrs(element).indent,
        renderHTML: (attributes) => {
          if (!attributes.indent) return {};
          return { [ATTRIBUTE_INDENT]: String(attributes.indent) };
        },
      },
      lineSpacing: {
        default: null,
        parseHTML: (element) => getAttrs(element).lineSpacing,
        renderHTML: (attributes) => {
          if (!attributes.lineSpacing) return {};
          return {};
        },
      },
      paragraphSpacingBefore: {
        default: null,
        parseHTML: (element) => getAttrs(element).paragraphSpacingBefore,
        renderHTML: (attributes) => {
          if (
            attributes.paragraphSpacingBefore === null ||
            attributes.paragraphSpacingBefore === undefined
          )
            return {};
          return {
            [ATTRIBUTE_PARAGRAPH_SPACING_BEFORE]: String(
              attributes.paragraphSpacingBefore
            ),
          };
        },
      },
      paragraphSpacingAfter: {
        default: null,
        parseHTML: (element) => getAttrs(element).paragraphSpacingAfter,
        renderHTML: (attributes) => {
          if (
            attributes.paragraphSpacingAfter === null ||
            attributes.paragraphSpacingAfter === undefined
          )
            return {};
          return {
            [ATTRIBUTE_PARAGRAPH_SPACING_AFTER]: String(
              attributes.paragraphSpacingAfter
            ),
          };
        },
      },
      reset: {
        default: null,
        parseHTML: (element) => getAttrs(element).reset,
        renderHTML: (attributes) => {
          if (!attributes.reset || attributes.reset === 'false') return {};
          return { reset: 'true' };
        },
      },
      selectionId: {
        default: null,
        parseHTML: (element) => getAttrs(element).selectionId,
        renderHTML: (attributes) => {
          if (!attributes.selectionId) return {};
          return { selectionId: attributes.selectionId };
        },
      },
      objectId: {
        default: null,
        parseHTML: (element) => getAttrs(element).objectId,
        renderHTML: (attributes) => {
          if (!attributes.objectId) return {};
          return { objectId: attributes.objectId };
        },
      },
      dirty: {
        default: null,
        parseHTML: (element) => getAttrs(element).dirty,
        renderHTML: (attributes) => {
          if (!attributes.dirty) return {};
          return { dirty: 'true' };
        },
      },
      isDeco: {
        default: null,
        parseHTML: (element) => getAttrs(element).isDeco,
        renderHTML: (attributes) => {
          const isDeco = attributes.isDeco as {
            isTag?: boolean;
            isComment?: boolean;
            isSlice?: boolean;
          } | null;
          if (!isDeco) return {};
          const rendered: Record<string, string> = {};
          if (isDeco.isTag !== undefined) {
            rendered.isTag = String(isDeco.isTag);
          }
          if (isDeco.isComment !== undefined) {
            rendered.isComment = String(isDeco.isComment);
          }
          if (isDeco.isSlice !== undefined) {
            rendered.isSlice = String(isDeco.isSlice);
          }
          return rendered;
        },
      },
      styleName: {
        default: null,
        // Read both the new `data-style-name` and the legacy `styleName`
        // attr so previously serialized HTML keeps parsing.
        parseHTML: (element) =>
          element.getAttribute(ATTRIBUTE_STYLE_NAME) ??
          element.getAttribute('styleName'),
        renderHTML: () => ({}),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'p' }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const baseToDOM = (): DOMOutputSpec => {
      const style = getStyle(HTMLAttributes);
      const attrs = { ...HTMLAttributes };

      if (style) {
        attrs.style = style;
      }

      return ['p', mergeAttributes(this.options.HTMLAttributes, attrs), 0];
    };

    // Style/numbering decorations (data-style-name, counter rules,
    // data-style-* negation attrs) are appended here — the same role the
    // removed `EditorSchema` toDOM binding played.
    return toCustomStyleDOM(baseToDOM, node);
  },
});

export default ParagraphNode;
