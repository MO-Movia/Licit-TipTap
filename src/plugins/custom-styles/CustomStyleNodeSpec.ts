/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Node, DOMOutputSpec } from '@tiptap/pm/model';
import type { EditorState } from '@tiptap/pm/state';
import type { KeyValuePair } from './Constants';
import { getLineSpacingValue, toCSSLineSpacing } from '../../commands/ui/toCSSLineSpacing';
import {
  RESERVED_STYLE_NONE,
  RESERVED_STYLE_NONE_NUMBERING,
} from './customStyleConstants';
export {
  RESERVED_STYLE_NONE,
  RESERVED_STYLE_NONE_NUMBERING,
} from './customStyleConstants';

import {
  getCustomStyleByName,
  getHidenumberingFlag,
  isCustomStyleNumberingHidden,
} from './customStyle';
import type { CustomStyleSource } from './customStyle';

// This assumes that every 36pt maps to one indent level.
export const ATTRIBUTE_PREFIX = 'prefix';
export const ATTRIBUTE_NUMBERING_STYLE = 'numbering-style';
export const ATTRIBUTE_TOT = 'tot';
export const ATTRIBUTE_TOF = 'tof';
export const ATTRIBUTE_HIDENUMBERING = 'hideNumbering';
export const ATTRIBUTE_HIDECAPCO = 'hideCapco';
export const ATTRIBUTE_CONTNUMBER = 'contNumber';
export const INDENT_MARGIN_PT_SIZE = 36;
export const MIN_INDENT_LEVEL = 0;
export const MAX_INDENT_LEVEL = 7;
export const ATTRIBUTE_INDENT = 'data-indent';
export const ATTRIBUTE_STYLE_LEVEL = 'data-style-level';
export const ATTRIBUTE_LIST_STYLE_LEVEL = 'list-style-level';
export const HIDE_STYLE_LEVEL = 'hide-style-level';
export const ATTRIBUTE_BULLET_SYMBOL = 'data-bullet-symbol';
export const ATTRIBUTE_SHOW_SYMBOL = 'data-show-bullet';
export const ATTRIBUTE_BULLET_COLOR = 'data-bullet-color';
export const ATTRIBUTE_STYLE_NAME = 'data-style-name';
export const ATTRIBUTE_RESET = 'reset';
/*
Symbols are grabbed from
https://en.wikipedia.org/wiki/List_of_Unicode_characters
https://en.wikipedia.org/wiki/List_of_Unicode_characters#Number_Forms
*/
export const BULLET_POINTS = [
  { key: '25CF', symbol: '● ', color: '#000000' },
  { key: '25CB', symbol: '○ ', color: '#000000' },
  { key: '2B9A', symbol: '⮚ ', color: '#000000' },
  { key: '2713', symbol: '✓ ', color: '#000000' },
  { key: '272A', symbol: '✪ ', color: '#0000FF' },
  { key: '272A272A', symbol: '✪✪ ', color: '#0000FF' },
];

// Always append to base calls.
const STYLENAME = 'styleName';
const MAX_COUNTER_LEVEL = 10;
const LIST_COUNTER_FAMILY = 'L';
const STYLE_COUNTER_FAMILY = 'C';
const FIGURE_COUNTER = 'F1';
const TABLE_COUNTER = 'D1';

type toDOMFn = (node: Node) => DOMOutputSpec;
type getAttrsFn = (p: Node | string | HTMLElement) => KeyValuePair;

type BulletDetails = { symbol: string; color: string };

type StyleDOMData = {
  /** Inline CSS declarations for the <p> element. */
  css: string[];
  /** Resolved counter/numbering level (0 = not numbered). */
  styleLevel: number;
  isListStyle: boolean;
  prefix: string;
  numberingStyle: string;
  tot: boolean;
  tof: boolean;
  hideNumbering: boolean;
  hideCapco?: boolean;
  contNumber?: boolean;
  bulletDetails?: BulletDetails;
  /** Toggle decorations the style applies (negation CSS targets these). */
  decorations: Record<string, boolean>;
  /** Style-provided indent level, emitted as `data-indent` when the
   * paragraph `indent` attr is unset. */
  styleIndent?: string | number;
};

function createStyleData(): StyleDOMData {
  return {
    css: [],
    styleLevel: 0,
    isListStyle: false,
    prefix: '',
    numberingStyle: '',
    tot: false,
    tof: false,
    hideNumbering: false,
    hideCapco: undefined,
    contNumber: undefined,
    bulletDetails: undefined,
    decorations: {},
  };
}

function getAttrs(base: getAttrsFn | undefined, dom: HTMLElement) {
  const attrs = base(dom);
  if (!attrs) {
    return attrs;
  }
  // Read both the new `data-style-name` and the legacy `styleName` attr so
  // previously serialized HTML keeps parsing.
  attrs[STYLENAME] =
    dom.getAttribute(ATTRIBUTE_STYLE_NAME) ?? dom.getAttribute(STYLENAME);
  return attrs;
}

const CUSTOM_STYLE_DOM_ATTRIBUTES = [
  ATTRIBUTE_PREFIX,
  ATTRIBUTE_NUMBERING_STYLE,
  ATTRIBUTE_TOT,
  ATTRIBUTE_TOF,
  ATTRIBUTE_HIDENUMBERING,
  ATTRIBUTE_HIDECAPCO,
  ATTRIBUTE_CONTNUMBER,
  ATTRIBUTE_STYLE_LEVEL,
  ATTRIBUTE_LIST_STYLE_LEVEL,
  HIDE_STYLE_LEVEL,
  ATTRIBUTE_BULLET_SYMBOL,
  ATTRIBUTE_SHOW_SYMBOL,
  ATTRIBUTE_BULLET_COLOR,
  ATTRIBUTE_STYLE_NAME,
  ATTRIBUTE_RESET,
  ATTRIBUTE_INDENT,
];

/**
 * Remove style-derived DOM attributes before recomputing them. Besides making
 * serialization deterministic, this lets editor nodeViews re-resolve the same
 * schema output against plugin state when the configured style list changes.
 */
function resetCustomStyleDOMAttrs(output: DOMOutputSpec, node: Node): void {
  const attrs = output[1] as Record<string, unknown>;
  for (const name of CUSTOM_STYLE_DOM_ATTRIBUTES) {
    delete attrs[name];
  }
  for (const name of Object.keys(attrs)) {
    if (name.startsWith('data-style-')) {
      delete attrs[name];
    }
  }
  delete attrs.style;

  // `data-indent` is shared between the base paragraph spec (the explicit
  // user override) and style resolution. Restore the base value; style-driven
  // indentation is applied below only when no override exists.
  if (node.attrs.indent) {
    attrs[ATTRIBUTE_INDENT] = String(node.attrs.indent);
  }
}

function hideNumberingForSource(source?: CustomStyleSource): boolean {
  if (source && !Array.isArray(source)) {
    if ('hideNumbering' in source && 'styles' in source) {
      return Boolean(source.hideNumbering);
    }
    return isCustomStyleNumberingHidden(source as EditorState);
  }
  return getHidenumberingFlag();
}

function toDOM(
  base: toDOMFn | undefined,
  node: Node,
  source?: CustomStyleSource
) {
  const output = base(node);
  resetCustomStyleDOMAttrs(output, node);
  const styleName = node.attrs[STYLENAME];
  if (styleName) {
    output[1][ATTRIBUTE_STYLE_NAME] = styleName;
  }

  const data = getStyleDOMData(node, source);

  if (data.css.length > 0) {
    output[1].style = data.css.join('');
  }

  if (data.styleIndent !== undefined && data.styleIndent !== null) {
    output[1][ATTRIBUTE_INDENT] = String(data.styleIndent);
  }
  applyStyleLevelDOMAttrs(output, node, data, hideNumberingForSource(source));
  applyResetDOMAttr(output, node, data);
  applyDecorationDOMAttrs(output, data.decorations);
  applyNumberingDOMAttrs(output, {
    prefix: data.prefix,
    numberingStyle: data.numberingStyle,
    tot: data.tot,
    tof: data.tof,
    hideNumbering: data.hideNumbering,
    hideCapco: data.hideCapco,
    contNumber: data.contNumber,
  });
  applyBulletDOMAttrs(output, data.bulletDetails);

  return output;
}

function applyStyleLevelDOMAttrs(
  output: DOMOutputSpec,
  node: Node,
  data: StyleDOMData,
  hideNumbering: boolean
) {
  if (!data.styleLevel) {
    return;
  }

  if (data.isListStyle) {
    output[1][ATTRIBUTE_LIST_STYLE_LEVEL] =
      node.attrs.indent === null || node.attrs.indent === undefined
        ? data.styleLevel
        : Number(node.attrs.indent) + 1;
    return;
  }

  output[1][ATTRIBUTE_STYLE_LEVEL] = String(data.styleLevel);
  output[1][HIDE_STYLE_LEVEL] = hideNumbering;
}

/**
 * Emit `reset="true"` on a numbered paragraph whose `reset` attr is set —
 * the runtime stylesheet generates `[reset='true']` `counter-set` rules
 * that re-seed the family counters. The base paragraph toDOM spreads raw
 * node attrs, so a stray `reset` flag on a non-numbered paragraph is
 * stripped here to keep the DOM meaningful.
 */
function applyResetDOMAttr(
  output: DOMOutputSpec,
  node: Node,
  data: StyleDOMData
) {
  if (
    data.styleLevel &&
    (node.attrs[ATTRIBUTE_RESET] === true ||
      node.attrs[ATTRIBUTE_RESET] === 'true')
  ) {
    output[1][ATTRIBUTE_RESET] = 'true';
  } else {
    delete output[1][ATTRIBUTE_RESET];
  }
}

function applyDecorationDOMAttrs(
  output: DOMOutputSpec,
  decorations: Record<string, boolean>
) {
  for (const key of Object.keys(decorations)) {
    if (decorations[key]) {
      output[1][`data-style-${key}`] = 'true';
    }
  }
}

function applyNumberingDOMAttrs(
  output: DOMOutputSpec,
  options: {
    prefix: string;
    numberingStyle: string;
    tot: boolean;
    tof: boolean;
    hideNumbering: boolean;
    hideCapco?: boolean;
    contNumber?: boolean;
  }
) {
  const {
    prefix,
    numberingStyle,
    tot,
    tof,
    hideNumbering,
    hideCapco,
    contNumber,
  } = options;
  if (prefix) {
    output[1][ATTRIBUTE_PREFIX] = prefix;
  }
  if (numberingStyle) {
    output[1][ATTRIBUTE_NUMBERING_STYLE] = numberingStyle;
  }
  if (tot) {
    output[1][ATTRIBUTE_TOT] = tot;
  }
  if (tof) {
    output[1][ATTRIBUTE_TOF] = tof;
  }
  if (hideNumbering) {
    output[1][ATTRIBUTE_HIDENUMBERING] = hideNumbering;
  }
  if (hideCapco !== undefined) {
    output[1][ATTRIBUTE_HIDECAPCO] = hideCapco;
  }
  if (contNumber !== undefined) {
    output[1][ATTRIBUTE_CONTNUMBER] = contNumber;
  }
}

function applyBulletDOMAttrs(
  output: DOMOutputSpec,
  bulletDetails?: BulletDetails
) {
  if (!bulletDetails?.symbol?.length) {
    return;
  }

  output[1][ATTRIBUTE_BULLET_SYMBOL] = bulletDetails.symbol;
  output[1][ATTRIBUTE_SHOW_SYMBOL] = bulletDetails.symbol.length > 0;
  output[1][ATTRIBUTE_BULLET_COLOR] = bulletDetails.color || '#000000';
}

/**
 * Emit the inline `counter-increment` / `counter-reset` declarations for a
 * numbered paragraph.
 *
 * Semantics preserved from the old ltt-cust-style-numbered.css rules:
 * - Every level-N paragraph increments `<fam><N>` and resets the FULL list of
 *   deeper counters `<fam><N+1> … <fam><10>` (this keeps the
 *   skipped-level-renders-0 behavior).
 * - Level-1 paragraphs also reset the standalone `F1` (figure) and `D1`
 *   (table/doc-level) counters, exactly like the old static rules.
 * - `tof`/`tot` level-2 paragraphs increment `F1`/`D1` instead of the family
 *   counter (`contNumber` suppresses the increment entirely).
 */
function applyCounterStyles(data: StyleDOMData, node: Node) {
  if (!data.styleLevel) {
    return;
  }

  if (data.tof || data.tot) {
    const standalone = data.tof ? FIGURE_COUNTER : TABLE_COUNTER;
    if (data.contNumber) {
      data.css.push('counter-increment: none;');
    } else {
      data.css.push(`counter-increment: ${standalone};`);
    }
    data.css.push('counter-reset: none;');
    return;
  }

  const family = data.isListStyle
    ? LIST_COUNTER_FAMILY
    : STYLE_COUNTER_FAMILY;
  const level =
    data.isListStyle &&
    node.attrs.indent !== null &&
    node.attrs.indent !== undefined
      ? Number(node.attrs.indent) + 1
      : data.styleLevel;

  data.css.push(`counter-increment: ${family}${level};`);

  const resets: string[] = [];
  for (let i = level + 1; i <= MAX_COUNTER_LEVEL; i++) {
    resets.push(`${family}${i}`);
  }
  if (level === 1) {
    resets.push(FIGURE_COUNTER, TABLE_COUNTER);
  }
  if (resets.length > 0) {
    data.css.push(`counter-reset: ${resets.join(' ')};`);
  }
}

function getBulletDetails(code) {
  const bulletData = {
    symbol: '',
    color: '',
  };
  for (const bullet of BULLET_POINTS) {
    if (bullet.key === code) {
      bulletData.symbol = bullet.symbol;
      bulletData.color = bullet.color;
    }
  };
  return bulletData;
}

function appendBaseStyle(
  css: string[],
  align: string | null,
  lineSpacing: string | null,
  styleAlign: string | undefined,
  styleLineHeight: string | undefined
) {
  // The paragraph `align`/`lineSpacing` attrs are per-paragraph overrides;
  // when unset the resolved style provides the value. Legacy parity: an
  // explicit 'left' counts as unset — the style's align still applies
  // (left is the natural default; older importers stamped align='Left' on
  // every paragraph, so the check is case-insensitive).
  const effectiveAlign =
    align && align.toLowerCase() !== 'left' ? align : styleAlign;
  if (effectiveAlign && effectiveAlign !== 'left') {
    css.push(`text-align: ${effectiveAlign};`);
  }

  const effectiveLineSpacing =
    lineSpacing ??
    (styleLineHeight ? getLineSpacingValue(styleLineHeight) : null);
  if (effectiveLineSpacing) {
    const cssLineSpacing = toCSSLineSpacing(effectiveLineSpacing);
    css.push(
      `line-height: ${cssLineSpacing};`,
      `--ltt-content-line-height: ${cssLineSpacing};`
    );
  }
}

function applyIndentPositionStyle(css: string[], indentPosition: string) {
  if (!indentPosition) {
    return;
  }

  const hIndentpx = Number(indentPosition) * 96;
  // Hanging indent: first line starts at the margin, wrapped lines indent.
  css.push(`padding-left: ${hIndentpx}px;`);
  css.push(`text-indent: -${hIndentpx}px;`);
  css.push(`--hangingIndentMargin: ${hIndentpx}px;`);
}

function applyParagraphSpacingStyle(css: string[], attrs, styles): void {
  // Per-paragraph spacing overrides win over the style's spacing values.
  const spacingBefore =
    attrs.paragraphSpacingBefore ?? styles.paragraphSpacingBefore;
  const spacingAfter =
    attrs.paragraphSpacingAfter ?? styles.paragraphSpacingAfter;
  if (spacingBefore !== null && spacingBefore !== undefined && spacingBefore !== '') {
    css.push(`margin-top: ${spacingBefore}pt;`);
  }
  if (spacingAfter !== null && spacingAfter !== undefined && spacingAfter !== '') {
    css.push(`margin-bottom: ${spacingAfter}pt;`);
  }
}

function applyTextFormattingStyle(css: string[], styles, data: StyleDOMData) {
  if (styles.strong) {
    css.push('font-weight: bold;');
    data.decorations.bold = true;
  }
  if (styles.em) {
    css.push('font-style: italic;');
    data.decorations.italic = true;
  }
  const textDecorations: string[] = [];
  if (styles.underline) {
    textDecorations.push('underline');
    data.decorations.underline = true;
  }
  if (styles.strike) {
    textDecorations.push('line-through');
    data.decorations.strike = true;
  }
  if (textDecorations.length) {
    css.push(`text-decoration: ${textDecorations.join(' ')};`);
  }
  if (styles.super) {
    css.push('vertical-align: super;');
    data.decorations.super = true;
  }
  if (styles.sub) {
    css.push('vertical-align: sub;');
    data.decorations.sub = true;
  }
  if (styles.boldNumbering) {
    css.push(' --ltt-counter-bold: bold;');
  }
  if (styles.color) {
    css.push(`color: ${styles.color};`);
  }
  if (styles.textHighlight) {
    css.push(`background-color: ${styles.textHighlight};`);
  }
  if (styles.fontSize) {
    css.push(`font-size: ${styles.fontSize}pt;`);
  }
  if (styles.fontName) {
    css.push(`font-family: ${styles.fontName};`);
  }
}

function applyIndentStyle(attrs, styles, data: StyleDOMData): void {
  // The paragraph `indent` attr is the user override (already emitted as
  // `data-indent` by the base toDOM); the style's indent is emitted as
  // `data-indent` only when the attr is unset.
  if (
    (attrs.indent === null ||
      attrs.indent === undefined ||
      attrs.indent === 0) &&
    styles.indent !== null &&
    styles.indent !== undefined &&
    styles.indent !== ''
  ) {
    data.styleIndent = styles.indent;
  }
}

function getReservedStyleLevel(styleName: string): number {
  const indices = styleName.split(RESERVED_STYLE_NONE_NUMBERING);
  const styleLevel = 0;
  if (indices?.length === 2) {
    const styleLevel = Number.parseInt(indices[1], 10);
    return Number.isNaN(styleLevel) ? 0 : styleLevel;
  }
  return styleLevel;
}

function applyBulletStyleData(data: StyleDOMData, styles) {
  if (!styles.hasBullet) {
    return;
  }

  data.bulletDetails = getBulletDetails(styles.bulletLevel);
}

function applyNumberingStyleData(data: StyleDOMData, styles) {
  if (!styles.styleLevel) {
    return;
  }

  data.styleLevel =
    styles.hasNumbering || styles.isList ? styles.styleLevel : 0;
  data.isListStyle = !!styles.isList;
  data.tot = !!styles.tot;
  data.tof = !!styles.tof;
  data.prefix = styles.prefixValue;
  data.numberingStyle = styles.numberingStyle || '';
  data.hideNumbering = !!styles.hideNumbering;
  data.contNumber = styles.contNumber;
}

/**
 * Resolve the DOM payload (inline style + data attrs) for a paragraph from
 * its attrs and the style looked up by `styleName` (via the runtime style
 * list — no `resolvedStyle` attr is stored on the node).
 */
function getStyleDOMData(
  node: Node,
  source?: CustomStyleSource
): StyleDOMData {
  const attrs = node.attrs;
  const data = createStyleData();
  const styleName: string | null = attrs[STYLENAME];

  if (null === styleName || undefined === styleName || RESERVED_STYLE_NONE === styleName) {
    appendBaseStyle(data.css, attrs.align, attrs.lineSpacing, undefined, undefined);
    applyParagraphSpacingStyle(data.css, attrs, {});
    return data;
  }

  const styleProps = getCustomStyleByName(styleName, source);
  const styles = styleProps?.styles;

  if (styles) {
    appendBaseStyle(
      data.css,
      attrs.align,
      attrs.lineSpacing,
      styles.align,
      styles.lineHeight
    );
    applyTextFormattingStyle(data.css, styles, data);
    applyIndentStyle(attrs, styles, data);
    applyIndentPositionStyle(data.css, styles.indentPosition || '');
    applyParagraphSpacingStyle(data.css, attrs, styles);
    data.hideCapco = styles.hideCapco;
    applyBulletStyleData(data, styles);
    applyNumberingStyleData(data, styles);
  } else if (styleName?.includes(RESERVED_STYLE_NONE_NUMBERING)) {
    appendBaseStyle(data.css, attrs.align, attrs.lineSpacing, undefined, undefined);
    applyParagraphSpacingStyle(data.css, attrs, {});
    data.styleLevel = getReservedStyleLevel(styleName);
  } else {
    appendBaseStyle(data.css, attrs.align, attrs.lineSpacing, undefined, undefined);
    applyParagraphSpacingStyle(data.css, attrs, {});
  }

  applyCounterStyles(data, node);
  return data;
}

/**
 * Whether `name` is controlled by custom-style rendering and therefore safe
 * for a nodeView to remove when recomputing a paragraph DOM.
 */
export function isCustomStyleDOMAttribute(name: string): boolean {
  return (
    name === 'style' ||
    name.startsWith('data-style-') ||
    CUSTOM_STYLE_DOM_ATTRIBUTES.includes(name)
  );
}

export const toCustomStyleDOM = toDOM;
export const getCustomStyleAttrs = getAttrs;
export const getDetailsBullet = getBulletDetails;
