/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Mark } from '@tiptap/core';
import type { Command } from '@tiptap/core';
import type {
  Mark as PMMark,
  MarkSpec,
  MarkType,
  Node as PMNode,
} from '@tiptap/pm/model';
import type { Transaction } from '@tiptap/pm/state';

/**
 * A member flag of a combined style mark. Each member maps one tri-state attr
 * on the combined mark (`true` = force on, `false` = force off / suppress
 * style-applied formatting, `null`/unset = inherit) to CSS declarations and
 * an element detector used when parsing HTML.
 */
export interface CombinedStyleMember {
  /** Attr/flag key on the combined mark (e.g. `'bold'`). */
  key: string;
  /** Detect whether an HTML element has this style applied. */
  isActive: (el: HTMLElement) => boolean;
  /** CSS declaration emitted when the flag is `true` (e.g. `'font-weight: 700'`). */
  cssOn: string;
  /** CSS declaration emitted when the flag is `false` (e.g. `'font-weight: normal'`). */
  cssOff: string;
}

/** Default member flags for the combined style mark. */
export const COMBINED_STYLE_MEMBERS: CombinedStyleMember[] = [
  {
    key: 'bold',
    isActive: (el) =>
      el.tagName === 'STRONG' ||
      el.tagName === 'B' ||
      el.style.fontWeight === 'bold' ||
      Number(el.style.fontWeight) >= 600,
    cssOn: 'font-weight: 700',
    cssOff: 'font-weight: normal',
  },
  {
    key: 'italic',
    isActive: (el) =>
      el.tagName === 'EM' ||
      el.tagName === 'I' ||
      el.style.fontStyle === 'italic',
    cssOn: 'font-style: italic',
    cssOff: 'font-style: normal',
  },
  {
    key: 'underline',
    isActive: (el) =>
      el.tagName === 'U' || el.style.textDecoration.includes('underline'),
    cssOn: 'text-decoration: underline',
    cssOff: 'text-decoration: none',
  },
  {
    key: 'strike',
    isActive: (el) =>
      el.tagName === 'S' ||
      el.tagName === 'DEL' ||
      el.style.textDecoration.includes('line-through'),
    cssOn: 'text-decoration: line-through',
    cssOff: 'text-decoration: none',
  },
];

/**
 * Derives a {@link CombinedStyleMember} descriptor from a simple ProseMirror
 * {@link MarkSpec}. Works best for marks whose `parseDOM` uses tag/style
 * rules. Complex marks should provide an explicit member instead.
 *
 * @param key - The flag key on the combined mark.
 * @param spec - The source mark spec.
 * @param cssOn - CSS emitted when the flag is on.
 * @param cssOff - CSS emitted when the flag is explicitly off.
 */
export function deriveMemberFromSpec(
  key: string,
  spec: MarkSpec,
  cssOn: string,
  cssOff: string
): CombinedStyleMember {
  const tags = new Set<string>();
  const styleProps: string[] = [];
  for (const rule of spec.parseDOM ?? []) {
    const tag = (rule as { tag?: string }).tag;
    if (tag) {
      tags.add(tag.toUpperCase().replace(/\[.*$/, ''));
    }
    const style = (rule as { style?: string }).style;
    if (style) {
      styleProps.push(style);
    }
  }
  return {
    key,
    cssOn,
    cssOff,
    isActive: (el: HTMLElement): boolean => {
      if (tags.has(el.tagName)) {
        return true;
      }
      for (const prop of styleProps) {
        const camel = prop.replace(/-([a-z])/g, (_m, c: string) =>
          c.toUpperCase()
        ) as keyof CSSStyleDeclaration;
        if (el.style[camel as never]) {
          return true;
        }
      }
      return false;
    },
  };
}

/**
 * Tri-state attr shape: `true` force-on, `false` force-off (suppresses
 * style-applied formatting — the replacement for the legacy `override`
 * mark), `null`/absent = inherit from style.
 */
export type CombinedStyleAttrs = Record<string, boolean | null>;

/**
 * Reads the current combined style mark's attributes from a text node,
 * or returns an empty object if the mark is not present.
 */
export function readCombinedAttrs(
  node: PMNode,
  markType: MarkType
): CombinedStyleAttrs {
  const existing = node.marks.find((m: PMMark): boolean => m.type === markType);
  if (!existing) {
    return {};
  }
  const attrs: CombinedStyleAttrs = {};
  for (const [k, v] of Object.entries(existing.attrs)) {
    if (typeof v === 'boolean') {
      attrs[k] = v;
    }
  }
  return attrs;
}

/**
 * Applies the combined style mark to a range, merging attribute changes into
 * any existing combined style mark rather than replacing it. Flags set to
 * `null` are deleted (back to inherit); `false` is retained as an explicit
 * override-off.
 */
export function applyCombinedStyle(
  tr: Transaction,
  from: number,
  to: number,
  markType: MarkType,
  patch: CombinedStyleAttrs
): Transaction {
  tr.doc.nodesBetween(from, to, (node: PMNode, pos: number): boolean => {
    if (!node.isText) {
      return true;
    }
    const current = readCombinedAttrs(node, markType);
    const next = { ...current, ...patch };
    for (const [k, v] of Object.entries(next)) {
      if (v === null) {
        delete next[k];
      }
    }
    // No-op short-circuit: when the patched attrs already equal the
    // existing mark's attrs, emitting removeMark+addMark steps would still
    // mark the transaction docChanged, which re-triggers appendTransaction
    // plugins and can loop forever on deterministic re-styling passes.
    if (combinedAttrsEqual(current, next)) {
      return false;
    }
    // Apply to the intersection of [from,to] with this node — PM splits
    // the text node at the boundaries, so a patch covering only part of
    // a node (e.g. boldPartial's first word) doesn't bleed onto the rest.
    const nodeFrom = Math.max(from, pos);
    const nodeTo = Math.min(to, pos + node.nodeSize);
    tr.removeMark(nodeFrom, nodeTo, markType);
    if (Object.keys(next).length > 0) {
      tr.addMark(nodeFrom, nodeTo, markType.create(next));
    }
    return false;
  });
  return tr;
}

/**
 * Compares two normalized combined-style attr maps ({@link readCombinedAttrs}
 * output / patch output) — both hold only boolean-valued flags.
 */
function combinedAttrsEqual(
  a: CombinedStyleAttrs,
  b: CombinedStyleAttrs
): boolean {
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) {
    return false;
  }
  for (const key of aKeys) {
    if (a[key] !== b[key]) {
      return false;
    }
  }
  return true;
}

/**
 * Builds a ProseMirror {@link MarkSpec} for a combined style mark — this
 * repo registers specs via OrderedMap (`updateEditorMarks`), so this is the
 * spec actually added to the schema. {@link createCombinedStyleMark} wraps
 * this for TipTap-style extension use.
 *
 * Emitted DOM: `<span data-<name> class="licit-<name>"
 * style="..." data-<key>="true|false">`. The per-flag data attrs let the
 * style-negation CSS target individual flags (e.g. "style already bold →
 * don't re-apply" and "explicit-off suppresses style bold").
 */
export function createCombinedStyleSpec(
  name: string,
  members: CombinedStyleMember[] = COMBINED_STYLE_MEMBERS
): MarkSpec {
  const attrs: Record<string, { default: null }> = {};
  for (const m of members) {
    // Tri-state: true / false / null(unset). null = inherit from style.
    attrs[m.key] = { default: null };
  }

  return {
    attrs,
    excludes: '',
    inclusive: true,
    parseDOM: [
      {
        tag: `span[data-${name}]`,
        getAttrs: (dom: HTMLElement) => {
          const out: Record<string, boolean | null> = {};
          for (const m of members) {
            const v = dom.getAttribute(`data-${m.key}`);
            if (v === 'true') {
              out[m.key] = true;
            } else if (v === 'false') {
              out[m.key] = false;
            }
          }
          return Object.keys(out).length > 0 ? out : null;
        },
      },
      // Fold simple semantic/style elements into the combined mark on parse.
      {
        tag: 'strong, b, em, i, u, s, del, span[style]',
        getAttrs: (dom: HTMLElement) => {
          const out: Record<string, boolean> = {};
          for (const m of members) {
            if (m.isActive(dom)) {
              out[m.key] = true;
            }
          }
          return Object.keys(out).length > 0 ? out : null;
        },
      },
    ],
    toDOM(mark: PMMark) {
      const parts: string[] = [];
      const dataAttrs: Record<string, string> = {
        [`data-${name}`]: '',
        class: `licit-${name}`,
      };
      const textDecorations: string[] = [];
      let suppressTextDecoration = false;
      for (const m of members) {
        const v = mark.attrs[m.key];
        const isTextDecoration = m.key === 'underline' || m.key === 'strike';
        if (v === true) {
          if (isTextDecoration) {
            textDecorations.push(m.key === 'underline' ? 'underline' : 'line-through');
          } else {
            parts.push(m.cssOn);
          }
          dataAttrs[`data-${m.key}`] = 'true';
        } else if (v === false) {
          if (isTextDecoration) {
            suppressTextDecoration = true;
          } else {
            parts.push(m.cssOff);
          }
          dataAttrs[`data-${m.key}`] = 'false';
        }
      }
      if (textDecorations.length > 0) {
        parts.push(`text-decoration: ${[...new Set(textDecorations)].join(' ')}`);
      } else if (suppressTextDecoration) {
        parts.push('text-decoration: none');
      }
      if (parts.length > 0) {
        dataAttrs.style = parts.join('; ');
      }
      return ['span', dataAttrs, 0];
    },
  };
}

/**
 * Creates a TipTap `Mark` extension for the combined style mark (for
 * extension-based registration or reuse in TipTap-first consumers). The
 * schema-registered spec in this repo comes from
 * {@link createCombinedStyleSpec}.
 *
 * Commands generated: `toggleCombined<Key>` per member (tri-state toggle —
 * toggles between on/off relative to current effective state is the caller's
 * concern; this command flips the flag between `true` and `false` when
 * unset, or clears to `null` when already `true`), plus `toggleCombinedStyle`
 * which sets all flags on.
 */
export function createCombinedStyleMark(
  name: string,
  members: CombinedStyleMember[] = COMBINED_STYLE_MEMBERS
): ReturnType<typeof Mark.create> {
  const spec = createCombinedStyleSpec(name, members);

  return Mark.create({
    name,

    excludes: spec.excludes,
    inclusive: spec.inclusive,

    addAttributes() {
      return spec.attrs;
    },

    parseHTML() {
      return spec.parseDOM;
    },

    renderHTML({ mark }: { mark: PMMark }) {
      return spec.toDOM(mark, true) as [string, Record<string, string>, number];
    },

    addCommands() {
      const toggle =
        (flagKey: string) =>
        (): Command =>
        ({ state, tr, dispatch }): boolean => {
          const markType = state.schema.marks[name];
          if (!markType) {
            return false;
          }
          const { from, to, empty } = state.selection;
          if (empty) {
            return false;
          }
          // Current state: flag on if any text node has it true.
          let anyOn = false;
          state.doc.nodesBetween(from, to, (node: PMNode): boolean => {
            if (node.isText && readCombinedAttrs(node, markType)[flagKey] === true) {
              anyOn = true;
              return false;
            }
            return true;
          });
          if (dispatch) {
            // Tri-state toggle: on → off(explicit); off/unset → on.
            applyCombinedStyle(tr, from, to, markType, {
              [flagKey]: !anyOn,
            });
            dispatch(tr);
          }
          return true;
        };

      const commands: Record<string, () => Command> = {};
      for (const m of members) {
        const capitalized = m.key.charAt(0).toUpperCase() + m.key.slice(1);
        commands[`toggleCombined${capitalized}`] = toggle(m.key);
      }
      return commands;
    },
  });
}

/** The default combined style mark instance (bold/italic/underline/strike). */
export const CombinedStyleMark = createCombinedStyleMark('combinedStyle');
