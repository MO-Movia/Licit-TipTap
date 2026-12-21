/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {EditorState, TextSelection, Transaction} from '@tiptap/pm/state';
import {MarkType, Node, Schema} from '@tiptap/pm/model';
import {Transform} from '@tiptap/pm/transform';
import {EditorView} from '@tiptap/pm/view';
import {findNodesWithSameMark} from './findNodesWithSameMark';
import {getCustomStyleByName} from '../plugins/custom-styles/customStyle';
import { UICommand } from '../core';
import {
  combinedStyleFlagForMarkName,
  MARK_COMBINED_STYLE,
} from './MarkNames';
import {
  applyCombinedStyle,
  readCombinedAttrs,
} from '../plugins/combined-style';
import {parentRunInLength, styleHasBoldRunIn} from '../plugins/custom-styles/boldRunIn';

/**
 * Maps a `combinedStyle` flag to the resolved-style property that renders
 * the same decoration on the paragraph element. Mirrors the
 * `data-style-<flag>` attributes consumed by STYLE_NEGATION_RULES in
 * plugins/custom-styles/numberingStyleSheet.ts — `flag:false` only
 * matters where the paragraph's style emits the matching decoration.
 */
const COMBINED_FLAG_TO_STYLE_PROP: Record<string, string> = {
  bold: 'strong',
  italic: 'em',
  underline: 'underline',
  strike: 'strike',
};

export class MarkToggleCommand extends UICommand {
  _markName: string;
  _flag: string | null;
  doUpdate: boolean = false;
  /**
   * When true, toggling applies to the entire contiguous mark run
   * intersecting the selection — the block behavior desirable for
   * citation-style marks. When false (default) only the selected range
   * is affected, so `combinedStyle` flags behave exactly like the
   * individual marks they replace.
   */
  blockToggle: boolean = false;
  constructor(markName: string) {
    super();
    this._markName = markName;
    this._flag = combinedStyleFlagForMarkName(markName);
  }

  private markTypeFor(schema: Schema): MarkType | undefined {
    return this._flag
      ? schema.marks[MARK_COMBINED_STYLE]
      : schema.marks[this._markName];
  }

  isActive = (state: EditorState): boolean => {
    const {schema, doc, selection} = state;
    const {from, to} = selection;
    const markType = this.markTypeFor(schema);
    if (markType && from <= to) {
      return !!findNodesWithSameMark(
        doc,
        from,
        to - 1,
        markType,
        this._flag ?? undefined
      );
    }
    return false;
  };

  waitForUserInput = (
    _state: EditorState,
    _dispatch?: (tr: Transform) => void,
    _view?: EditorView,
    _event?: Event
  ): Promise<undefined> => {
    return Promise.resolve(undefined);
  };

  executeWithUserInput = (
    _state: EditorState,
    _dispatch?: (tr: Transform) => void,
    _view?: EditorView,
    _inputs?: string
  ): boolean => {
    return false;
  };

  cancel(): void {
    return null;
  }

  execute = (
    state: EditorState,
    dispatch?: (tr: Transform) => void,
    _view?: EditorView
  ): boolean => {
    const {schema, selection} = state;
    const markType = this.markTypeFor(schema);

    if (!markType) {
      return false;
    }

    const {from, to} = selection;

    if (to === from + 1) {
      const node = state.doc.nodeAt(from);
      if (node?.isAtom && !node.isText && node.isLeaf) {
      // An atomic node (e.g. Image) is selected.
        return false;
      }
    }

    if (!dispatch) {
      return true;
    }

    // Create a new transaction
    let tr = state.tr;

    if (this._flag) {
      tr = this.executeFlagToggle(state, tr, markType);
    } else if (selection.empty) {
      // For cursor selections (TextSelection with $cursor)
      const marks = state.storedMarks || selection.$from.marks();
      if (markType.isInSet(marks)) {
        tr = tr.removeStoredMark(markType);
      } else {
        tr = tr.addStoredMark(markType.create());
      }
    } else {
      // For range selections
      const range = this.toggleRange(state.doc, from, to, markType);
      const hasMark = state.doc.rangeHasMark(range.from, range.to, markType);

      if (hasMark) {
        tr = tr.removeMark(range.from, range.to, markType);
      } else {
        tr = tr.addMark(range.from, range.to, markType.create());
      }
    }

    dispatch(tr);
    return true;
  };

  /**
   * Whether the resolved custom style on `parent` supplies the decoration
   * this command toggles at `offsetInParent` (e.g. `strong` for the `bold`
   * flag) — the same condition under which the paragraph emits
   * `data-style-<flag>` and STYLE_NEGATION_RULES apply. For `bold`, a
   * `boldSentence`/`boldPartial` run-in counts as style-applied within its
   * computed range so toggles there mirror the style-bold behavior.
   */
  private styleAppliesFlag(
    state: EditorState,
    parent: Node | null | undefined,
    offsetInParent?: number
  ): boolean {
    const prop = this._flag
      ? COMBINED_FLAG_TO_STYLE_PROP[this._flag]
      : undefined;
    if (!prop) {
      return false;
    }
    if (this._flag === 'bold' && styleHasBoldRunIn(parent, offsetInParent, state)) {
      return true;
    }
    const styleName = parent?.attrs?.styleName;
    if (typeof styleName !== 'string' || !styleName) {
      return false;
    }
    return !!getCustomStyleByName(styleName, state)?.styles?.[prop];
  }

  /**
   * Absolute doc position of `parent`'s bold run-in end, or null when the
   * flag isn't `bold` or the parent's style has no run-in. A text node can
   * straddle the boundary — call sites split their patch there so flag-off
   * only lands where the style actually bolds.
   */
  private runInBoundary(
    state: EditorState,
    doc: Node,
    pos: number,
    parent: Node | null | undefined
  ): number | null {
    if (this._flag !== 'bold' || !parent) {
      return null;
    }
    const len = parentRunInLength(parent, state);
    if (len <= 0) {
      return null;
    }
    return doc.resolve(pos).start() + len;
  }

  /**
   * Splits a `[nodeFrom, nodeTo)` patch range at `parent`'s bold run-in
   * boundary when it falls inside the range — each side gets its own flag
   * value instead of bleeding the node's start-side value across the edge.
   */
  private runInSegments(
    state: EditorState,
    doc: Node,
    pos: number,
    parent: Node | null | undefined,
    nodeFrom: number,
    nodeTo: number
  ): [number, number][] {
    const boundary = this.runInBoundary(state, doc, pos, parent);
    if (boundary === null || boundary <= nodeFrom || boundary >= nodeTo) {
      return [[nodeFrom, nodeTo]];
    }
    return [
      [nodeFrom, boundary],
      [boundary, nodeTo],
    ];
  }

  /**
   * Tri-state toggle of a `combinedStyle` flag: if any text node in the
   * range has the flag `true` the flag is turned off; otherwise the flag
   * is set to `true` on every text node.
   *
   * Turning OFF mirrors the legacy separate-marks behavior: the flag is
   * written as `false` (explicit-off — suppresses a style-applied
   * decoration, replacing the legacy `override` mark) ONLY where the
   * containing paragraph's resolved style actually applies that
   * decoration; everywhere else the flag is removed so plain text does
   * not accumulate meaningless `{bold:false}` marks.
   */
  /**
   * The effective toggle range: the selection unless `blockToggle` is set
   * and a contiguous mark run intersects it, in which case the whole run
   * — add/remove-as-block for citation-style marks.
   */
  private toggleRange(
    doc: Node,
    from: number,
    to: number,
    markType: MarkType
  ): {from: number; to: number} {
    if (!this.blockToggle || to <= from) {
      return {from, to};
    }
    const run = findNodesWithSameMark(
      doc,
      from,
      to - 1,
      markType,
      this._flag ?? undefined
    );
    if (!run) {
      return {from, to};
    }
    return {from: run.from.pos, to: run.to.pos + 1};
  }

  private executeFlagToggle(
    state: EditorState,
    tr: Transaction,
    markType: MarkType
  ): Transaction {
    const flag = this._flag;
    const {selection} = state;
    const {from, to} = this.toggleRange(
      state.doc,
      selection.from,
      selection.to,
      markType
    );

    if (selection.empty) {
      const marks = state.storedMarks || selection.$from.marks();
      const existing = markType.isInSet(marks);
      const nextAttrs = this.storedFlagToggleAttrs(
        state,
        existing?.attrs
      );
      if (!Object.values(nextAttrs).some((v) => typeof v === 'boolean')) {
        // No flags left — drop the stored mark entirely.
        return tr.removeStoredMark(markType);
      }
      return tr.addStoredMark(markType.create(nextAttrs));
    }

    let anyOn = false;
    state.doc.nodesBetween(from, to, (node) => {
      if (anyOn) {
        return false;
      }
      if (
        node.isText &&
        readCombinedAttrs(node, markType)[flag] === true
      ) {
        anyOn = true;
        return false;
      }
      return true;
    });

    if (!anyOn) {
      // No explicit flag in the range — toggle ON for plain text, but
      // write explicit-off where the paragraph's resolved style already
      // supplies the decoration (the legacy un-bold path).
      state.doc.nodesBetween(
        from,
        to,
        (node: Node, pos: number, parent: Node | null) => {
          if (!node.isText) {
            return true;
          }
          const nodeFrom = Math.max(from, pos);
          const nodeTo = Math.min(to, pos + node.nodeSize);
          if (nodeTo <= nodeFrom) {
            return false;
          }
          const current = readCombinedAttrs(node, markType);
          const contentStart = state.doc.resolve(pos).start();
          for (const [segFrom, segTo] of this.runInSegments(
            state,
            state.doc,
            pos,
            parent,
            nodeFrom,
            nodeTo
          )) {
            // An explicit-off flag re-toggles to explicit-on; otherwise
            // write off where the style supplies the decoration, on elsewhere.
            const desired =
              current[flag] === false
                ? true
                : !this.styleAppliesFlag(state, parent, segFrom - contentStart);
            tr = applyCombinedStyle(tr, segFrom, segTo, markType, {
              [flag]: desired,
            });
          }
          return false;
        }
      );
      return tr;
    }
    return this.applyFlagOff(state, tr, from, to, markType);
  }

  /**
   * Computes the next storedMark attrs for a cursor toggle. Turning ON
   * sets `flag:true`; turning OFF writes `flag:false` when the paragraph
   * at the cursor applies the decoration via its resolved style, and
   * removes the flag (back to inherit) otherwise.
   */
  private storedFlagToggleAttrs(
    state: EditorState,
    existingAttrs: Record<string, unknown> | undefined
  ): Record<string, unknown> {
    const flag = this._flag;
    const next: Record<string, unknown> = {...(existingAttrs ?? {})};
    if (next[flag] === true) {
      const $from = state.selection.$from;
      if (this.styleAppliesFlag(state, $from.parent, $from.parentOffset)) {
        next[flag] = false;
      } else {
        delete next[flag];
      }
    } else {
      next[flag] = true;
    }
    for (const key of Object.keys(next)) {
      if (next[key] === null || next[key] === undefined) {
        delete next[key];
      }
    }
    return next;
  }

  /**
   * Turn a flag OFF over a range with per-paragraph awareness: text nodes
   * inside a paragraph whose resolved style applies the decoration get
   * `flag:false`; all other text nodes get the flag cleared (`null`,
   * which removes the mark entirely when it has no remaining flags).
   */
  private applyFlagOff(
    state: EditorState,
    tr: Transaction,
    from: number,
    to: number,
    markType: MarkType
  ): Transaction {
    const flag = this._flag;
    // Iterate the unchanged doc (mark-only edits keep positions stable)
    // and patch each text node in the transaction individually.
    state.doc.nodesBetween(from, to, (node: Node, pos: number, parent: Node) => {
      if (!node.isText) {
        return true;
      }
      const current = readCombinedAttrs(node, markType);
      // Clamp to the selection — patching the whole text node would bleed
      // the flag-off onto unselected parts of the node.
      const nodeFrom = Math.max(from, pos);
      const nodeTo = Math.min(to, pos + node.nodeSize);
      if (nodeTo <= nodeFrom) {
        return false;
      }
      const contentStart = state.doc.resolve(pos).start();
      for (const [segFrom, segTo] of this.runInSegments(
        state,
        state.doc,
        pos,
        parent,
        nodeFrom,
        nodeTo
      )) {
        const desired: boolean | null = this.styleAppliesFlag(
          state,
          parent,
          segFrom - contentStart
        )
          ? false
          : null;
        if ((current[flag] ?? null) === desired) {
          continue;
        }
        tr = applyCombinedStyle(tr, segFrom, segTo, markType, {
          [flag]: desired,
        });
      }
      return false;
    });
    return tr;
  }

  // [FS] IRAD-1087 2020-09-30
  // Method to execute strike, em, strong, underline,superscrpt for custom styling implementation.
  executeCustom = (
    state: EditorState,
    tr: Transform,
    posfrom: number,
    posto: number
  ): Transform => {
    const {schema} = state;
    const markType = this.markTypeFor(schema);
    if (!markType) {
      return false as unknown as Transform;
    }

    if (tr && posto === posfrom + 1) {
      const node = tr.doc.nodeAt(posfrom);
      if (node?.isAtom && !node.isText && node.isLeaf) {
        // An atomic node (e.g. Image) is selected.
        return false as unknown as Transform;
      }
    }

    const attrs = this._flag ? {[this._flag]: true} : null;
    return toggleCustomStyle(
      markType,
      attrs,
      state,
      tr,
      posfrom,
      posto,
      this._flag ?? undefined
    );
  };

  executeCustomStyleForTable = (
    state: EditorState,
    tr: Transform,
    from: number,
    to: number
  ): Transform => {
    const {schema} = state;
    const markType = this.markTypeFor(schema);
    if (!markType) {
      return false as unknown as Transform;
    }

    if (tr && to === from + 1) {
      const node = tr.doc.nodeAt(from);
      if (node?.isAtom && !node.isText && node.isLeaf) {
        // An atomic node (e.g. Image) is selected.
        return false as unknown as Transform;
      }
    }

    const attrs = this._flag ? {[this._flag]: true} : null;
    return toggleCustomStyle(
      markType,
      attrs,
      state,
      tr,
      from,
      to,
      this._flag ?? undefined
    );
  };

  renderLabel() {
    return null;
  }
}

// [FS] IRAD-1042 2020-09-30
// Fix: overrided the toggleMarks for custom style implementation
// Return Transform object
//
// `flag` (optional): when the mark being applied is the `combinedStyle`
// mark, `flag` names the tri-state flag being applied. Text nodes whose
// flag is already `false` (explicit-off — the replacement for the legacy
// `override` mark) are left untouched.
export function toggleCustomStyle(
  markType: MarkType,
  attrs: Record<string, unknown> | null,
  state: EditorState,
  tr: Transform,
  posfrom: number,
  posto: number,
  flag?: string
): Transform {
  const ref = state.selection as TextSelection & {
    $cursor?: EditorState['selection']['$from'] | null;
  };
  const empty = ref.empty;
  const $cursor = ref.$cursor;
  const ranges = ref.ranges;
  if ((empty && !$cursor) || !markApplies(state.doc, ranges, markType)) {
    return tr;
  }
  let txn = tr as unknown as Transaction;
  if ($cursor?.parentOffset === 0 && posfrom === posto) {
    if (flag) {
      const existing = markType.isInSet(state.storedMarks || $cursor.marks());
      txn = state.tr.addStoredMark(
        markType.create({
          ...(existing?.attrs ?? {}),
          [flag]: true,
        })
      );
    } else if (markType.isInSet(state.storedMarks || $cursor.marks())) {
      txn = state.tr.removeStoredMark(markType);
    } else {
      txn = state.tr.addStoredMark(markType.create(attrs));
    }
  } else if (flag) {
    // combinedStyle flag apply: merge flag=true into each text node's
    // existing combinedStyle attrs, skipping nodes with flag===false.
    txn.doc.nodesBetween(posfrom, posto, (node, pos) => {
      if (!node.isText) {
        return true;
      }
      const current = readCombinedAttrs(node, markType);
      if (current[flag] === false) {
        // explicit-off: do not re-apply style formatting.
        return false;
      }
      if (current[flag] !== true) {
        txn = txn.removeMark(pos, pos + node.nodeSize, markType);
        txn = txn.addMark(
          pos,
          pos + node.nodeSize,
          markType.create({...current, [flag]: true})
        );
      }
      return false;
    });
  } else {
    // [FS] IRAD-1043 2020-10-27
    // No need to remove the applied custom style, if user select the same style multiple times.
    let from = posfrom;
    let to = 0;
    txn.doc.nodesBetween(posfrom, posto, (node, pos) => {
      from = pos;
      to = from + node.nodeSize;
      if (node && node.isText) {
        txn = txn.addMark(from, to, markType.create(attrs));
      }
      from = to;
    });
  }
  return txn;
}

//overrided method from prosemirror Transform
function markApplies(
  doc: EditorState['doc'],
  ranges: EditorState['selection']['ranges'],
  type: MarkType
): boolean {
  let returned = false;
  const loop = function (i) {
    const ref = ranges[i];
    const $from = ref.$from;
    const $to = ref.$to;
    let can = $from.depth === 0 ? doc.type.allowsMarkType(type) : false;
    let bOk = false;

    doc.nodesBetween($from.pos, $to.pos, (node) => {
      if (can) {
        return false;
      }
      can = node.inlineContent && node.type.allowsMarkType(type);
      return true;
    });
    if (can) {
      bOk = true;
    }
    return bOk;
  };

  for (let i = 0; i < ranges.length; i++) {
    returned = loop(i);
    if (returned) {
      return returned;
    }
  }
  return returned;
}
