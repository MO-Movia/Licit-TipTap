/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Extension, Node } from '@tiptap/core';
import type { Command, RawCommands } from '@tiptap/core';
import type { DOMOutputSpec, Node as PMNode } from '@tiptap/pm/model';

import { Plugin } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import {
  makeKeyMapWithCommon,
  createKeyMapPlugin,
  createToolbarButtonsPlugin,
} from '../../core';
import { GlossaryNodeSpec } from './glossaryNodeSpec';
import { GlossaryView, updateCache } from './glossaryView';
import type { GlossaryPluginState, GlossaryRuntime } from './types';
import { GLOSSARY_PLUGIN_KEY, GLOSSARY } from './types';
import { GlossaryCommand } from './glossaryCommand';

/**
 * Keyboard binding for inserting a glossary/acronym node (legacy
 * `Mod-Alt-g`).
 */
export const KEY_GLOSSARY = makeKeyMapWithCommon(
  GLOSSARY,
  'Mod-Alt' + '-g'
) as {common: string};

/** Options accepted by {@link GlossaryPlugin} / {@link GlossaryExtension}. */
export interface GlossaryExtensionOptions {
  /** Host-provided glossary service + optional term cache. */
  runtime?: GlossaryRuntime;
}

/**
 * Tiptap {@link Node} form of {@link GlossaryNodeSpec}. Preserves the
 * legacy `glossary` inline node name, attribute names/defaults, and
 * `<glossary>` parse/serialize behaviour for document compatibility.
 */
export const GlossaryNode = Node.create({
  name: GLOSSARY,
  group: 'inline',
  content: 'text*',
  inline: true,
  atom: true,
  isolating: true,
  selectable: true,
  addAttributes() {
    return {...GlossaryNodeSpec.attrs};
  },
  parseHTML() {
    return [...(GlossaryNodeSpec.parseDOM ?? [])];
  },
  renderHTML({node}: {node: PMNode}): DOMOutputSpec {
    return GlossaryNodeSpec.toDOM?.(node) ?? [GLOSSARY, 0];
  },
});

function bindGlossaryView(node: PMNode, view: EditorView): GlossaryView {
  return new GlossaryView(node, view);
}

/**
 * Builds the `Mod-Alt-g` keymap plugins that open the glossary management
 * dialog.
 */
export function glossaryKeyCommands(runtime?: GlossaryRuntime): Plugin[] {
  return createKeyMapPlugin(
    {
      [KEY_GLOSSARY.common]: new GlossaryCommand(runtime).waitForUserInput,
    },
    'GlossaryKeyMap'
  ) as Plugin[];
}

/**
 * PM-plugin handle produced by {@link createGlossaryPMPlugin}.
 */
export type GlossaryPMPlugin = Plugin<GlossaryPluginState>;

/**
 * Creates the raw ProseMirror plugin used by {@link GlossaryExtension} —
 * a state plugin keyed by {@link GLOSSARY_PLUGIN_KEY} that carries the
 * {@link GlossaryRuntime} (read by {@link getGlossaryRuntime} /
 * {@link GlossaryView}) and registers the glossary nodeView.
 */
export function createGlossaryPMPlugin(
  runtime?: GlossaryRuntime
): GlossaryPMPlugin {
  updateCache(runtime?.cache);
  const runtimePlugin = new Plugin<GlossaryPluginState>({
    key: GLOSSARY_PLUGIN_KEY,
    props: {
      nodeViews: {
        [GLOSSARY]: bindGlossaryView,
      },
    },
    state: {
      init(_config, _state) {
        return {runtime};
      },
      apply(_tr, prev, _oldState, _newState) {
        return prev;
      },
    },
  });
  return runtimePlugin;
}

/**
 * Tiptap extension for glossary/acronym support (ADR-0001).
 *
 * Replaces the legacy `GlossaryPlugin` PM-plugin class. It contributes:
 *  - the `glossary` inline node (via {@link GlossaryNode});
 *  - the runtime-carrying PM plugin ({@link createGlossaryPMPlugin});
 *  - the `Mod-Alt-g` keymap that opens the management dialog.
 */
export const GlossaryExtension = Extension.create<GlossaryExtensionOptions>({
  // Distinct from the `glossary` node name — a shared name would trip
  // tiptap's duplicate-extension-name warning.
  name: 'glossaryExtension',

  addOptions() {
    return {
      runtime: undefined,
    };
  },

  addExtensions() {
    return [GlossaryNode];
  },

  addCommands() {
    const runtime = this.options.runtime;
    return {
      /**
       * Opens the glossary/acronym management dialog
       * ({@link GlossaryCommand.waitForUserInput}).
       */
      openGlossaryDialog:
        (): Command =>
        ({state, dispatch, view}): boolean => {
          void new GlossaryCommand(runtime).waitForUserInput(
            state,
            dispatch,
            view
          );
          return true;
        },
    } as Partial<RawCommands>;
  },

  addProseMirrorPlugins() {
    const runtime = this.options.runtime;
    return [
      createGlossaryPMPlugin(runtime),
      ...glossaryKeyCommands(runtime),
      createToolbarButtonsPlugin('glossaryToolbarButtons', () => ({
        '[menu_book] Insert Glossary/Acronym': new GlossaryCommand(runtime),
      })),
    ];
  },
});

/**
 * Compatibility factory preserving the legacy `new GlossaryPlugin(runtime)`
 * call shape. Returns a configured {@link GlossaryExtension}; register the
 * result in the editor's `extensions` array.
 */
export function GlossaryPlugin(runtime?: GlossaryRuntime): Extension {
  return GlossaryExtension.configure({runtime});
}
