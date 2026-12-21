/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Extension, Node } from '@tiptap/core';
import type { Command, RawCommands } from '@tiptap/core';
import type { DOMOutputSpec, Node as PMNode } from '@tiptap/pm/model';

import { EditorState, Plugin, PluginKey } from '@tiptap/pm/state';
import type { Transform } from '@tiptap/pm/transform';
import type { EditorView, NodeViewConstructor } from '@tiptap/pm/view';
import {
  makeKeyMapWithCommon,
  createKeyMapPlugin,
  createToolbarButtonsPlugin,
  UICommand,
} from '../../core';
import { InfoIconNodeSpec } from './infoIconNodeSpec';
import { InfoIconView } from './infoIconView';
import { InfoIconCommand } from './infoIconCommand';

/** Legacy `infoicon` node name. */
export const INFO_ICON = 'infoicon';
/** Plugin key for the info-icon nodeView plugin. */
export const INFO_ICON_PLUGIN_KEY = new PluginKey('InfoIconPlugin');
/** Keyboard binding for adding an info icon (legacy `Mod-Alt-i`). */
export const KEY_INFO_ICON = makeKeyMapWithCommon(
  'infoIcon',
  'Mod-Alt' + '-i'
);
const INFO_ICON_CMD = new InfoIconCommand();

/**
 * Tiptap {@link Node} form of {@link InfoIconNodeSpec}. Preserves the
 * legacy `infoicon` inline node name, attribute names/defaults, and
 * `<infoicon>` parse/serialize behaviour for document compatibility.
 */
export const InfoIconNode = Node.create({
  name: INFO_ICON,
  group: 'inline',
  content: 'text*',
  inline: true,
  selectable: false,
  addAttributes() {
    return {...InfoIconNodeSpec.attrs};
  },
  parseHTML() {
    return [...(InfoIconNodeSpec.parseDOM ?? [])];
  },
  renderHTML({node}: {node: PMNode}): DOMOutputSpec {
    return InfoIconNodeSpec.toDOM?.(node) ?? [INFO_ICON, 0];
  },
});

/**
 * Builds the `Mod-Alt-i` keymap plugins that run
 * {@link InfoIconCommand.execute}.
 */
export function infoIconKeyCommands(): Plugin[] {
  return createKeyMapPlugin(
    {
      [KEY_INFO_ICON.common]: (INFO_ICON_CMD as UICommand).execute,
    },
    'InfoIconKeyMap'
  ) as Plugin[];
}

/**
 * PM-plugin handle produced by {@link createInfoIconPMPlugin}.
 */
export type InfoIconPMPlugin = Plugin;

/**
 * Creates the raw ProseMirror plugin used by {@link InfoIconExtension} —
 * registers the {@link InfoIconView} nodeView.
 */
export function createInfoIconPMPlugin(): InfoIconPMPlugin {
  const nodeViewPlugin = new Plugin({
    key: INFO_ICON_PLUGIN_KEY,
    props: {
      nodeViews: {
        // `InfoIconView.dom` is typed as `globalThis.Node` rather than
        // `HTMLElement`, so the constructor doesn't satisfy
        // `NodeViewConstructor` structurally (runtime shape is correct).
        [INFO_ICON]: bindInfoIconView as unknown as NodeViewConstructor,
      },
    },
  });
  return nodeViewPlugin;
}

/**
 * Tiptap extension for info-icon support (ADR-0001).
 *
 * Replaces the legacy `InfoIconPlugin` PM-plugin class. It contributes:
 *  - the `infoicon` inline node (via {@link InfoIconNode});
 *  - the info-icon nodeView plugin ({@link createInfoIconPMPlugin});
 *  - the `Mod-Alt-i` keymap running {@link InfoIconCommand}.
 */
export const InfoIconExtension = Extension.create({
  name: 'infoIcon',

  addExtensions() {
    return [InfoIconNode];
  },

  addCommands() {
    return {
      /**
       * Runs {@link InfoIconCommand.execute}, which opens the info-icon
       * dialog and inserts the chosen icon.
       */
      addInfoIcon:
        (): Command =>
        ({state, dispatch, view}): boolean => {
          return Boolean(INFO_ICON_CMD.execute(state, dispatch, view));
        },
    } as Partial<RawCommands>;
  },

  addProseMirrorPlugins() {
    return [
      createInfoIconPMPlugin(),
      ...infoIconKeyCommands(),
      createToolbarButtonsPlugin('infoIconToolbarButtons', () => ({
        '[info_outline] Add Info Icon': INFO_ICON_CMD,
      })),
    ];
  },
});

/**
 * Shape of the {@link InfoIconPlugin} export: a callable/constructable
 * factory returning the {@link InfoIconExtension}, plus the legacy
 * `createInfoIcon` static preserved from the PM-plugin class.
 */
export interface InfoIconPluginExport {
  (): Extension;
  new (): Extension;
  /**
   * Runs the shared {@link InfoIconCommand} against the given state —
   * preserves the legacy `InfoIconPlugin.createInfoIcon` static.
   */
  createInfoIcon: (
    state: EditorState,
    dispatch: (tr: Transform) => void,
    view: EditorView
  ) => Transform | boolean;
}

/**
 * Compatibility factory preserving the legacy `new InfoIconPlugin()` call
 * shape. Returns a configured {@link InfoIconExtension}; register the
 * result in the editor's `extensions` array. Also carries the legacy
 * `createInfoIcon` static.
 */
export const InfoIconPlugin: InfoIconPluginExport = Object.assign(
  (): Extension => InfoIconExtension.configure({}),
  {
    createInfoIcon: (
      state: EditorState,
      dispatch: (tr: Transform) => void,
      view: EditorView
    ): Transform | boolean => INFO_ICON_CMD.execute(state, dispatch, view),
  }
  // The function is constructable at runtime (it returns the extension
  // object), but TS does not infer a construct signature for it.
) as unknown as InfoIconPluginExport;

export function bindInfoIconView(
  node: PMNode,
  view: EditorView,
  curPos: boolean | (() => number)
): InfoIconViewExt {
  return new InfoIconViewExt(node, view, curPos);
}

class InfoIconViewExt extends InfoIconView {
  constructor(node: PMNode, view: EditorView, getCurPos) {
    super(node, view, getCurPos);
  }
}
