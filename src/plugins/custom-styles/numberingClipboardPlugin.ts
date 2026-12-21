/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Fragment, Node as PMNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { getCustomStyleByName } from './customStyle';
import type { CustomStyleSource } from './customStyle';
import {
  RESERVED_STYLE_NONE,
  RESERVED_STYLE_NONE_NUMBERING,
} from './customStyleConstants';
import { BULLET_POINTS } from './CustomStyleNodeSpec';

export const NUMBERING_CLIPBOARD_PLUGIN_KEY = new PluginKey(
  'numberingClipboard'
);

const PARAGRAPH = 'paragraph';
const STYLE_FAMILY = 'C';
const LIST_FAMILY = 'L';

/** Numbering metadata for a single paragraph, derived from its styleName. */
type NumberingInfo = {
  family: string;
  level: number;
  prefix: string;
  numberingStyle: string;
  hideNumbering: boolean;
  tot: boolean;
  tof: boolean;
  contNumber: boolean;
  bulletSymbol: string;
  /** Paragraph `reset` attr ("Restart Numbering") — counter-set semantics. */
  reset: boolean;
};

type LabelPattern = 'dot' | 'paren' | 'bracket';

const NUMBERING_STYLE_FORMATS: Record<
  string,
  { counterStyle: string; pattern: LabelPattern }
> = {
  'lower-alpha': { counterStyle: 'lower-alpha', pattern: 'dot' },
  'lower-roman': { counterStyle: 'lower-roman', pattern: 'dot' },
  decimal: { counterStyle: 'decimal', pattern: 'dot' },
  'decimal-period': { counterStyle: 'decimal', pattern: 'dot' },
  'decimal-parenthesis': { counterStyle: 'decimal', pattern: 'paren' },
  'decimal-bracket': { counterStyle: 'decimal', pattern: 'bracket' },
  'upper-alpha-period': { counterStyle: 'upper-alpha', pattern: 'dot' },
  'upper-alpha-parenthesis': { counterStyle: 'upper-alpha', pattern: 'paren' },
  'upper-alpha-bracket': { counterStyle: 'upper-alpha', pattern: 'bracket' },
  'lower-alpha-parenthesis': { counterStyle: 'lower-alpha', pattern: 'paren' },
  'lower-alpha-bracket': { counterStyle: 'lower-alpha', pattern: 'bracket' },
};

function toAlpha(n: number): string {
  let result = '';
  let value = n;
  while (value > 0) {
    value -= 1;
    result = String.fromCharCode(65 + (value % 26)) + result;
    value = Math.floor(value / 26);
  }
  return result || 'A';
}

function toRoman(n: number): string {
  const table: Array<[number, string]> = [
    [1000, 'M'],
    [900, 'CM'],
    [500, 'D'],
    [400, 'CD'],
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let result = '';
  let value = n;
  for (const [num, sym] of table) {
    while (value >= num) {
      result += sym;
      value -= num;
    }
  }
  return result || 'I';
}

function formatCounter(n: number, counterStyle: string): string {
  switch (counterStyle) {
    case 'lower-alpha':
      return toAlpha(n).toLowerCase();
    case 'upper-alpha':
      return toAlpha(n);
    case 'lower-roman':
      return toRoman(n).toLowerCase();
    default:
      return String(n);
  }
}

function getReservedStyleLevel(styleName: string): number {
  const indices = styleName.split(RESERVED_STYLE_NONE_NUMBERING);
  if (indices?.length === 2) {
    const level = Number.parseInt(indices[1], 10);
    return Number.isNaN(level) ? 0 : level;
  }
  return 0;
}

/**
 * Resolve a paragraph's numbering metadata from its `styleName`, mirroring
 * the DOM emission rules in CustomStyleNodeSpec (family + level + flags).
 */
/** The paragraph `reset` attr is stored boolean `true` or string `'true'`. */
function hasResetAttr(node: PMNode): boolean {
  return node.attrs?.reset === true || node.attrs?.reset === 'true';
}

export function getParagraphNumberingInfo(
  node: PMNode,
  source?: CustomStyleSource
): NumberingInfo | null {
  if (node.type.name !== PARAGRAPH) {
    return null;
  }

  const styleName: string | null | undefined = node.attrs?.styleName;
  if (!styleName || RESERVED_STYLE_NONE === styleName) {
    return null;
  }

  const style = getCustomStyleByName(styleName, source);
  const styles = style?.styles;
  if (!styles) {
    if (styleName.includes(RESERVED_STYLE_NONE_NUMBERING)) {
      const level = getReservedStyleLevel(styleName);
      return level > 0
        ? {
            family: STYLE_FAMILY,
            level,
            prefix: '',
            numberingStyle: '',
            hideNumbering: false,
            tot: false,
            tof: false,
            contNumber: false,
            bulletSymbol: '',
            reset: hasResetAttr(node),
          }
        : null;
    }
    return null;
  }

  if (styles.hasBullet) {
    const bullet = BULLET_POINTS.find((b) => b.key === styles.bulletLevel);
    return {
      family: STYLE_FAMILY,
      level: 0,
      prefix: '',
      numberingStyle: '',
      hideNumbering: false,
      tot: false,
      tof: false,
      contNumber: false,
      bulletSymbol: bullet?.symbol ?? '● ',
      reset: hasResetAttr(node),
    };
  }

  if ((!styles.hasNumbering && !styles.isList) || !styles.styleLevel) {
    return null;
  }

  const isList = !!styles.isList;
  const indent = node.attrs?.indent;
  const level = isList
    ? indent === null || indent === undefined
      ? styles.styleLevel
      : Number(indent) + 1
    : styles.styleLevel;

  return {
    family: isList ? LIST_FAMILY : STYLE_FAMILY,
    level,
    prefix: styles.prefixValue ?? '',
    numberingStyle: styles.numberingStyle ?? '',
    hideNumbering: !!styles.hideNumbering,
    tot: !!styles.tot,
    tof: !!styles.tof,
    contNumber: !!styles.contNumber,
    bulletSymbol: '',
    reset: hasResetAttr(node),
  };
}

/**
 * Tracks the CSS-counter state while walking numbered paragraphs. Mirrors
 * the inline `counter-increment`/`counter-reset` semantics: each level-N
 * paragraph increments `<fam><N>` and resets all deeper counters of the
 * same family (skipped levels therefore display as 0). Level-1 paragraphs
 * also reset the standalone `F1`/`D1` counters.
 */
export class NumberingCounterState {
  private counters: Record<string, number[]> = { C: [], L: [] };
  private figure = 0;
  private table = 0;

  /**
   * Advance the counters for `info` and return the composed label (without
   * prefix), or `null` when the paragraph shows no visible label.
   */
  advance(info: NumberingInfo): string | null {
    if (info.bulletSymbol) {
      return info.bulletSymbol;
    }

    if (info.tof || info.tot) {
      if (info.contNumber) {
        // Continued numbering: no increment, label still composed.
        const current = info.tof ? this.figure : this.table;
        const base = this.counters[STYLE_FAMILY][0] ?? 0;
        return info.hideNumbering ? null : `${base}.${current}`;
      }
      const standalone = info.tof ? ++this.figure : ++this.table;
      const base = this.counters[STYLE_FAMILY][0] ?? 0;
      return info.hideNumbering ? null : `${base}.${standalone}`;
    }

    const arr = this.counters[info.family];
    // Reset all counters deeper than this level (preserves the
    // skipped-level → 0 rendering of the CSS counter scheme).
    while (arr.length > info.level) {
      arr.pop();
    }
    while (arr.length < info.level) {
      arr.push(0);
    }
    if (info.reset) {
      // `reset='true'` mirrors the stylesheet's `counter-set` rules:
      // every level up to and including this one restarts at 1 (deeper
      // levels were just truncated back to zero above).
      for (let i = 0; i < info.level; i++) {
        arr[i] = 1;
      }
    } else {
      arr[info.level - 1] += 1;
    }

    if (info.level === 1) {
      this.figure = 0;
      this.table = 0;
    }

    if (info.hideNumbering) {
      return null;
    }

    const { counterStyle, pattern } =
      NUMBERING_STYLE_FORMATS[info.numberingStyle] ?? {
        counterStyle: 'decimal',
        pattern: 'dot',
      };
    const parts = arr
      .slice(0, info.level)
      .map((n) => formatCounter(n, counterStyle));
    switch (pattern) {
      case 'paren':
        return parts.join(').') + ')';
      case 'bracket':
        return `(${parts.join(').(')})`;
      default:
        return parts.join('.') + (info.level === 1 ? '.' : '');
    }
  }
}

function serializeFragment(
  content: Fragment,
  counters: NumberingCounterState,
  lines: string[],
  source?: CustomStyleSource
): void {
  content.forEach((node) => {
    if (node.type.name === PARAGRAPH) {
      const info = getParagraphNumberingInfo(node, source);
      let text = node.textContent;
      if (info) {
        const label = counters.advance(info);
        if (label !== null) {
          const prefix = info.prefix ?? '';
          text = `${prefix}${label}\t${text}`;
        }
      }
      lines.push(text);
      return;
    }
    if (node.isLeaf) {
      lines.push(node.text ?? '');
      return;
    }
    serializeFragment(node.content, counters, lines, source);
  });
}

/**
 * Seed the counter state by replaying every numbered paragraph that ends
 * strictly before `pos` — the labels inside the copied slice continue the
 * numbering sequence at the cut point, matching on-screen numbering.
 */
function seedCountersToPosition(
  doc: PMNode,
  pos: number,
  counters: NumberingCounterState,
  source?: CustomStyleSource
): void {
  doc.nodesBetween(0, pos, (node, nodePos) => {
    if (nodePos + node.nodeSize > pos) {
      // Node straddles the boundary — stop descending but do not count it.
      return nodePos + 1 < pos;
    }
    if (node.type.name === PARAGRAPH) {
      const info = getParagraphNumberingInfo(node, source);
      if (info) {
        counters.advance(info);
      }
    }
    return true;
  });
}

/**
 * Plugin that prefixes numbered paragraphs with their composed numbering
 * label (followed by a tab) when text is copied out of the editor, so the
 * numbering survives a plain-text paste. `text/html` clipboard payloads
 * keep the standard DOM serializer (labels come from the runtime CSS
 * counters there).
 */
export class NumberingClipboardPlugin extends Plugin {
  constructor() {
    super({
      key: NUMBERING_CLIPBOARD_PLUGIN_KEY,
      props: {
        clipboardTextSerializer(slice, view): string {
          const counters = new NumberingCounterState();
          const { doc, selection } = view.state;
          seedCountersToPosition(doc, selection.from, counters, view.state);
          const lines: string[] = [];
          serializeFragment(slice.content, counters, lines, view.state);
          return lines.join('\n');
        },
      },
    });
  }
}

export default NumberingClipboardPlugin;
