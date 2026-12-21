/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Plugin, PluginKey } from '@tiptap/pm/state';
import type { Node as PMNode } from '@tiptap/pm/model';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { getCustomStyleByName, isDefaultStyleName } from './customStyle';
import type { CustomStyleSource } from './customStyle';

const SENTENCE_END_CHARS = ['.', '!', '?', '\n'];
const WORD_END_CHAR = ' ';
const RUN_IN_DECORATION_ATTRS = {
  class: 'licit-bold-run-in',
  style: 'font-weight: bold',
};

export const BOLD_RUN_IN_PLUGIN_KEY = new PluginKey('boldRunInDecorations');

/**
 * Length (in characters) of a textblock's bolded run-in prefix under the
 * "bold first word" / "bold first sentence" style flags, matching the legacy
 * licit `addMarksToLine` gating: the run-in requires `boldPartial` (the
 * "Bold the first" checkbox) and `boldSentence` only selects the scope —
 * a sentence runs through the first '.', '!', '?' or line break (inclusive)
 * and a word through the first space (exclusive; the whole text when no
 * space exists). Records carry `boldSentence: true` as the default radio
 * state even when the checkbox is unchecked, so honoring it alone renders
 * run-ins legacy never did.
 *
 * @param text - The textblock's text content.
 * @param boldSentence - Style flag: bold through the first sentence ender.
 * @param boldPartial - Style flag: enables the bold run-in (word when
 *   `boldSentence` is unset).
 * @returns Character length of the run-in prefix, or 0 when disabled/none.
 */
export function boldRunInLength(
  text: string,
  boldSentence?: boolean | null,
  boldPartial?: boolean | null
): number {
  if (!text || !boldPartial) {
    return 0;
  }
  if (boldSentence) {
    const endIndex = Math.min(
      ...SENTENCE_END_CHARS.map((char) => text.indexOf(char)).filter(
        (index) => index !== -1
      )
    );
    return Number.isFinite(endIndex) ? endIndex + 1 : 0;
  }
  const endIndex = text.indexOf(WORD_END_CHAR);
  return endIndex === -1 ? text.length : endIndex;
}

/**
 * Whether `parent`'s resolved custom style bolds a run-in prefix covering
 * `offsetInParent` — used to make mark toggles treat the run-in like a
 * style-applied `strong` (write `bold:false` instead of `bold:true`).
 *
 * @param parent - The containing textblock.
 * @param offsetInParent - Character offset of the position within `parent`'s
 *   inline content, or undefined when not at a text position.
 * @returns True when the position sits inside the style's bold run-in.
 */
/**
 * Character length of `parent`'s style-driven bold run-in, resolved through
 * the same `getCustomStyleByName` path the paragraph renderer uses. The
 * reserved 'None'/'default' names carry boilerplate flags that must not
 * produce a run-in.
 *
 * @param parent - The containing textblock.
 * @returns The run-in length in characters, or 0.
 */
export function parentRunInLength(
  parent: PMNode | null | undefined,
  source?: CustomStyleSource
): number {
  const styleName = parent?.attrs?.styleName;
  if (!styleName || isDefaultStyleName(styleName)) {
    return 0;
  }
  const styles = getCustomStyleByName(styleName, source)?.styles;
  return boldRunInLength(
    parent.textContent,
    styles?.boldSentence,
    styles?.boldPartial
  );
}

export function styleHasBoldRunIn(
  parent: PMNode | null | undefined,
  offsetInParent?: number,
  source?: CustomStyleSource
): boolean {
  if (offsetInParent === undefined) {
    return false;
  }
  return offsetInParent < parentRunInLength(parent, source);
}

/** Mark name carrying per-flag decorations (bold etc.) as boolean attrs. */
const COMBINED_STYLE_MARK = 'combinedStyle';

/**
 * Whether `node` carries a `combinedStyle` mark with `bold` explicitly off —
 * the negation a flag toggle writes inside a style-bolded run-in. Since the
 * run-in span renders its own inline `font-weight: bold`, such ranges must
 * simply not be decorated; decorating inside the mark would re-bold text
 * the user explicitly un-bolded.
 */
function hasBoldOffMark(node: PMNode): boolean {
  return node.marks.some(
    (mark) => mark.type.name === COMBINED_STYLE_MARK && mark.attrs?.bold === false
  );
}

/**
 * Rebuilds the inline decorations for every textblock whose resolved style
 * bolds a run-in prefix. Ranges carrying an explicit `bold: false`
 * combinedStyle mark are excluded so user-level un-bold wins. Positions
 * assume inline content is text only (the legacy mark pass made the same
 * approximation); inline atoms inside the run-in shift the end by their
 * nodeSize.
 */
function buildRunInDecorations(
  doc: PMNode,
  source?: CustomStyleSource
): DecorationSet {
  const decorations: Decoration[] = [];
  doc.nodesBetween(0, doc.nodeSize - 2, (node, pos) => {
    if (!node.isTextblock) {
      return true;
    }
    const len = parentRunInLength(node, source);
    if (len <= 0) {
      return false;
    }
    const runStart = pos + 1;
    const runEnd = Math.min(pos + 1 + len, pos + node.nodeSize - 1);
    const suppressed: [number, number][] = [];
    node.forEach((child, offset) => {
      if (child.isText && hasBoldOffMark(child)) {
        const from = runStart + offset;
        const to = Math.min(from + child.nodeSize, runEnd);
        if (from < to) {
          suppressed.push([from, to]);
        }
      }
    });
    let cursor = runStart;
    for (const [from, to] of suppressed) {
      if (from > cursor) {
        decorations.push(Decoration.inline(cursor, from, RUN_IN_DECORATION_ATTRS));
      }
      cursor = Math.max(cursor, to);
    }
    if (cursor < runEnd) {
      decorations.push(Decoration.inline(cursor, runEnd, RUN_IN_DECORATION_ATTRS));
    }
    return false;
  });
  return DecorationSet.create(doc, decorations);
}

/**
 * ProseMirror plugin rendering "bold first word"/"bold first sentence"
 * style flags as inline decorations rather than marks. The set is rebuilt
 * on every doc change, so typing a sentence-ender immediately re-derives
 * the boundary; explicit marks (e.g. `combinedStyle` `bold:false`) layer on
 * top through normal inline-style nesting, the same override path used by
 * style-bold paragraphs.
 */
export function createBoldRunInPlugin(): Plugin {
  return new Plugin<DecorationSet>({
    key: BOLD_RUN_IN_PLUGIN_KEY,
    state: {
      init: (_config, state) => buildRunInDecorations(state.doc, state),
      apply: (tr, set, prevState, nextState) => {
        const styleStateChanged =
          prevState !== nextState &&
          prevState !== undefined;
        return tr.docChanged || styleStateChanged
          ? buildRunInDecorations(nextState.doc, nextState)
          : set.map(tr.mapping, tr.doc);
      },
    },
    props: {
      decorations(this: Plugin<DecorationSet>, state) {
        return this.getState(state);
      },
    },
  });
}
