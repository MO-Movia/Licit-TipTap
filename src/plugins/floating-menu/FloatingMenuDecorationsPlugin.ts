/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 * @file Dedicated ProseMirror plugin that owns the floating-menu
 * decorations (paragraph "hamburger" widgets and isDeco flag icons).
 * It knows nothing about the menu's items — it only paints widgets.
 */

import { Extension } from '@tiptap/core';
import { Decoration, DecorationSet, EditorView } from '@tiptap/pm/view';
import { Node } from '@tiptap/pm/model';
import { Plugin, PluginKey, EditorState, Transaction } from '@tiptap/pm/state';

export const CM_DECO_PLUGIN_KEY = new PluginKey('floating-menu-decorations');

/**
 * Marks a transaction so {@link FloatingMenuDecorationsPlugin} rebuilds
 * its decoration set even when ProseMirror would otherwise reuse the
 * mapped decorations (e.g. attr-only changes such as `isDeco`).
 */
export function setForceRescanMeta(tr: Transaction): Transaction {
  return typeof tr.setMeta === 'function'
    ? tr.setMeta(CM_DECO_PLUGIN_KEY, { forceRescan: true })
    : tr;
}

interface DecorationState {
  decorations: DecorationSet;
}

/**
 * Builds the widget decorations for every eligible paragraph: a
 * "hamburger" widget (the floating-menu anchor) and, when the paragraph
 * carries `isDeco` flags, the slice/tag/comment gutter icons.
 */
export function getDecorations(doc: Node, state: EditorState): DecorationSet {
  const decorations: Decoration[] = [];

  doc?.descendants(
    (node: Node, pos: number, parent: Node | null) => {
      if (node.type.name !== 'paragraph') return;
      if (!isFloatingMenuParagraphParent(parent)) return;
      const wrapper = document.createElement('span');
      wrapper.className = 'pm-hamburger-wrapper';
      wrapper.contentEditable = 'false';
      wrapper.style.userSelect = 'none';

      const hamburger = document.createElement('span');
      hamburger.className = 'float-icon fa fa-bars';
      hamburger.style.fontFamily = 'FontAwesome'; // for fa compatibility
      hamburger.dataset.pos = String(pos);

      wrapper.appendChild(hamburger);

      decorations.push(
        Decoration.widget(pos + 1, wrapper, {
          side: 1,
          key: `floating-menu-${node.attrs?.objectId ?? pos}`,
          ignoreSelection: true,
        })
      );
      const decoFlags = node.attrs?.isDeco;
      if (!decoFlags) return;
      if (decoFlags.isSlice || decoFlags.isTag || decoFlags.isComment) {
        // --- Container for gutter marks ---
        const container = document.createElement('span');
        container.style.position = 'absolute';
        container.style.left = '27px';
        container.style.display = 'inline-flex';
        container.style.gap = '6px';
        container.style.alignItems = 'center';
        container.contentEditable = 'false';
        container.style.userSelect = 'none';

        // --- Slice ---
        if (decoFlags.isSlice) {
          const SliceMark = document.createElement('span');
          SliceMark.id = `slicemark-${crypto.randomUUID()}`;
          SliceMark.style.fontFamily = 'FontAwesome';
          SliceMark.innerHTML = '&#xf097';
          SliceMark.onclick = () => { };
          container.appendChild(SliceMark);
        }

        // --- Tag ---
        if (decoFlags.isTag) {
          const TagMark = document.createElement('span');
          TagMark.style.fontFamily = 'FontAwesome';
          TagMark.innerHTML = '&#xf02b;';
          TagMark.onclick = () => { };
          container.appendChild(TagMark);
        }

        // --- Comment ---
        if (decoFlags.isComment) {
          const CommentMark = document.createElement('span');
          CommentMark.style.fontFamily = 'FontAwesome';
          CommentMark.innerHTML = '&#xf075;';
          CommentMark.onclick = () => { };
          container.appendChild(CommentMark);
        }

        decorations.push(
          Decoration.widget(pos + 1, container, {
            side: -1,
            key: `floating-menu-flags-${node.attrs?.objectId ?? pos}-${JSON.stringify(decoFlags)}`,
            ignoreSelection: true,
          })
        );
      }
    });
  return DecorationSet.create(state.doc, decorations);
}

function isFloatingMenuParagraphParent(parent: Node | null): boolean {
  const parentName = parent?.type?.name;
  return parentName === 'doc' || parentName === 'landscape_section';
}

function shouldRescanDecorations(tr: Transaction): boolean {
  if (tr.getMeta(CM_DECO_PLUGIN_KEY)?.forceRescan) {
    return true;
  }

  return tr.steps.some((step) => {
    const stepJSON = step.toJSON();
    if (stepJSON.stepType === 'replace') {
      return true;
    }
    if (stepJSON.stepType === 'replaceAround') {
      return !isMarkupOnlyReplaceAroundStep(stepJSON);
    }
    return false;
  });
}

function isMarkupOnlyReplaceAroundStep(stepJSON): boolean {
  return (
    stepJSON.from + 1 === stepJSON.gapFrom &&
    stepJSON.to - 1 === stepJSON.gapTo &&
    stepJSON.insert === 1 &&
    stepJSON.structure === true
  );
}

/** Options accepted by {@link FloatingMenuDecorationsPlugin}. */
export interface FloatingMenuDecorationsOptions {
  /**
   * Invoked once when the editor view is created. Hosts use this hook
   * to load data that the decorations reflect (e.g. slice attributes);
   * the plugin itself owns no such knowledge.
   */
  onViewInit?: (view: EditorView) => void;
}

/**
 * ProseMirror plugin that owns the floating-menu DecorationSet. Kept
 * deliberately separate from {@link FloatingMenuPlugin} so the menu can
 * stay a generic presenter while this plugin paints widgets.
 */
export class FloatingMenuDecorationsPlugin extends Plugin {
  constructor(options: FloatingMenuDecorationsOptions = {}) {
    super({
      key: CM_DECO_PLUGIN_KEY,
      state: {
        init(_config, state): DecorationState {
          return {
            decorations: getDecorations(state.doc, state),
          };
        },
        apply(tr, prev: DecorationState, _oldState, newState): DecorationState {
          let decos = prev.decorations;

          if (!tr.docChanged) {
            return { decorations: decos ? DecorationSet.prototype.map.call(decos, tr.mapping, tr.doc) : decos };
          }

          decos = DecorationSet.prototype.map.call(decos, tr.mapping, tr.doc);

          const requiresRescan = shouldRescanDecorations(tr);

          if (requiresRescan) {
            decos = getDecorations(tr.doc, newState);
          }

          return { decorations: decos };
        },
      },
      props: {
        decorations(state) {
          const pluginState = (this as FloatingMenuDecorationsPlugin).getState(state) as
            | DecorationState
            | undefined;
          return pluginState?.decorations;
        },
      },
      view: (view) => {
        options.onViewInit?.(view);
        return {};
      },
    });
  }
}

/**
 * Tiptap extension wrapping {@link FloatingMenuDecorationsPlugin} so the
 * decorations can be registered independently of the menu.
 */
export const FloatingMenuDecorationsExtension =
  Extension.create<FloatingMenuDecorationsOptions>({
    name: 'floatingMenuDecorations',

    addOptions() {
      return {
        onViewInit: undefined,
      };
    },

    addProseMirrorPlugins() {
      return [new FloatingMenuDecorationsPlugin(this.options)];
    },
  });
