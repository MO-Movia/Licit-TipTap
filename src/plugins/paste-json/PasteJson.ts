/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {Extension} from '@tiptap/core';
import type {Command, RawCommands} from '@tiptap/core';
import {Fragment, Schema, Slice} from '@tiptap/pm/model';
import {
  EditorState,
  Plugin,
  PluginKey,
  TextSelection,
  Transaction,
} from '@tiptap/pm/state';
import {EditorView} from '@tiptap/pm/view';
import {canNodeTypeReplaceBlockAt} from '../../utils/utils/canNodeTypeReplaceBlock';

/**
 * Plugin key for the paste-json ProseMirror plugin.
 * @public
 */
export const PASTE_JSON_PLUGIN_KEY = new PluginKey('pasteJSON');

/**
 * Tiptap extension for pasting ProseMirror JSON content.
 *
 * Intercepts paste operations to detect JSON content on the clipboard. If
 * the clipboard text is valid ProseMirror JSON, it creates a `Slice` and
 * replaces the pasted content with it. Falls back to plain text when the
 * JSON cannot be parsed.
 *
 * This is the Tiptap-native form of the legacy `PasteJSONPlugin`.
 * `new PasteJSONPlugin()` now produces an
 * `Extension` — consumers pass it through `LicitProps.plugins` unchanged.
 *
 * @public
 */
export class PasteJSONPlugin extends Extension {
  /**
   * The inner ProseMirror plugin registered by `addProseMirrorPlugins`.
   * Exposed for tests and for call sites that still need the PM-level
   * `props`/`spec` surface.
   */
  readonly pm: Plugin;

  /** The editor schema captured by `appendTransaction`, used for JSON parsing. */
  schema!: Schema;

  /** Pending slice produced by `transformPastedText`, consumed by `transformPasted`. */
  slice?: Slice;

  constructor() {
    super({name: 'pasteJSON'});
    this.pm = this.createPMPlugin();
    this.config.addProseMirrorPlugins = () => [this.pm];
    this.config.addCommands = () =>
      ({
        /**
         * Inserts a ProseMirror JSON node at the current selection and
         * appends an empty paragraph after it (legacy `insert` behavior).
         */
        insertJson:
          (json: Record<string, unknown>): Command =>
          ({editor}): boolean => {
            this.insert(json, editor.view);
            return true;
          },
      }) as Partial<RawCommands>;
  }

  /**
   * Legacy accessor — the bound `props` of the inner ProseMirror plugin
   * (what `PasteJSONPlugin.props` exposed when it was a `Plugin` subclass).
   */
  get props(): Plugin['props'] {
    return this.pm.props;
  }

  /**
   * Legacy accessor — the `spec` of the inner ProseMirror plugin
   * (what `PasteJSONPlugin.spec` exposed when it was a `Plugin` subclass).
   */
  get spec(): Plugin['spec'] {
    return this.pm.spec;
  }

  /**
   * Legacy accessor — resolves this plugin's state from an editor state
   * (what `PasteJSONPlugin.getState` exposed when it was a `Plugin` subclass).
   * @param state - The editor state.
   * @returns The plugin state.
   */
  getState(state: EditorState): unknown {
    return this.pm.getState(state);
  }

  /**
   * Builds the ProseMirror plugin that implements the paste-json behavior.
   * The spec is identical to the legacy `PasteJSONPlugin` constructor.
   */
  private createPMPlugin(): Plugin {
    return new Plugin({
      key: PASTE_JSON_PLUGIN_KEY,
      props: {
        transformPastedText: (text: string): string => {
          try {
            const json = JSON.parse(text);

            if (json) {
              this.slice = this.getSlice(json);
            }
          } catch {
            /* ignore */
          }
          return text;
        },
        transformPasted: (slice: Slice) => {
          const lastSlice = this.slice;
          if (0 < slice.content.childCount && lastSlice) {
            slice = lastSlice;
          }
          // reset
          this.slice = undefined;
          return slice;
        },
      },
      appendTransaction: (
        _transactions: readonly Transaction[],
        _oldState: EditorState,
        newState: EditorState
      ) => {
        this.schema = newState.schema;
        return undefined;
      },
    });
  }

  getSlice(json: {[key: string]: unknown}): Slice {
    return new Slice(Fragment.from(this.schema.nodeFromJSON(json)), 0, 0);
  }


  insert(json: {[key: string]: unknown}, view: EditorView): void {
    const {from} = view.state.selection;
    const jsonEx = {...json};
    if ('fragment' === json.type) {
      jsonEx.type = 'reference';
    }
    const jsonNode = this.schema.nodeFromJSON(jsonEx);
    // The node may be a block the block containing the selection's parent
    // cannot hold (e.g. inside enhanced_table_figure_notes); inserting it
    // would let replacement fitting move it outside that boundary and
    // split the surrounding structure.
    if (!canNodeTypeReplaceBlockAt(view.state.doc, from, jsonNode.type)) {
      return;
    }
    let tr = view.state.tr.insert(from, jsonNode);
    const selection = TextSelection.create(tr.doc, from + 5, from + 5);

    tr = tr.setSelection(selection);
    tr = this.insertParagraph(view.state, tr);
    view.dispatch(tr.scrollIntoView());
  }

  // Add empty line after reference
  // To make easier to enter a line after reference
  insertParagraph(state: EditorState, tr: Transaction) {
    const paragraph = state.schema.nodes['paragraph'];
    const textNode = state.schema.text(' ');
    const {from, to} = tr.selection;
    if (from !== to) {
      return tr;
    }
    const paragraphNode = paragraph.create({}, textNode);
    tr = tr.insert(
      from + tr.selection.$head.node(1).nodeSize - 4,
      Fragment.from(paragraphNode)
    );
    return tr;
  }
}
