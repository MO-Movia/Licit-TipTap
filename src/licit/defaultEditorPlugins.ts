/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Extension } from '@tiptap/core';
import type { Schema } from '@tiptap/pm/model';
import type { Plugin } from '@tiptap/pm/state';
import { keymap } from '@tiptap/pm/keymap';
import ContentPlaceholderPlugin from './plugins/contentPlaceholderPlugin';
import CursorPlaceholderPlugin from './plugins/cursorPlaceholderPlugin';
import EditorPageLayoutPlugin from './plugins/editorPageLayoutPlugin';
import LinkTooltipPlugin from './plugins/linkTooltipPlugin';
import SelectionPlaceholderPlugin from './plugins/selectionPlaceholderPlugin';
import buildInputRules from './buildInputRules';
import { setPluginKey } from '../core';
import TableCellMenuPlugin from './plugins/tableCellMenuPlugin';
import createEditorKeyMap from './createEditorKeyMap';
import { LandscapePlugin } from './plugins/LandscapePlugin';
import ListPasteNormalizerPlugin from './plugins/listPasteNormalizerPlugin';
import createTableRowResizingPlugin from './plugins/createTableRowResizingPlugin';
import { createPendingTableMarksPlugin } from './extensions/tableEx/tableStyle';
import { NumberingClipboardPlugin } from '../plugins/custom-styles/numberingClipboardPlugin';

/**
 * Builds the ordered list of default LICIT ProseMirror plugins.
 *
 * The order matches the legacy `DefaultEditorPlugins` class exactly —
 * ProseMirror runs plugins in array order, so do not reorder.
 *
 * @param schema - The editor schema, used by `buildInputRules` to look up
 *   node types (e.g. `ordered_list`).
 * @returns The default plugin list.
 */
function buildDefaultPluginList(schema: Schema): Plugin[] {
  return [
    new ContentPlaceholderPlugin(),
    new CursorPlaceholderPlugin(),
    new EditorPageLayoutPlugin(),
    new LinkTooltipPlugin(),
    new SelectionPlaceholderPlugin(),
    setPluginKey(buildInputRules(schema), 'InputRules'),
    setPluginKey(keymap(createEditorKeyMap()), 'EditorKeyMap'),
    new TableCellMenuPlugin(),
    createTableRowResizingPlugin(),
    new LandscapePlugin(),
    new ListPasteNormalizerPlugin(),
    createPendingTableMarksPlugin(),
    new NumberingClipboardPlugin(),
  ];
}

/**
 * Creates the Tiptap extension that registers LICIT's default ProseMirror
 * plugins. The schema is read lazily from `this.editor.schema` inside
 * `addProseMirrorPlugins`, which runs after the effective schema (including
 * licit node/mark spec mutations) has been resolved — so no pre-mutated
 * schema needs to be threaded in.
 *
 * @returns A Tiptap extension named `licitDefaultPlugins`.
 */
export function createLicitDefaultPluginsExtension(): Extension {
  return Extension.create({
    name: 'licitDefaultPlugins',

    addProseMirrorPlugins(): Plugin[] {
      return buildDefaultPluginList(this.editor.schema);
    },
  });
}

/**
 * Shared instance of the default-plugins extension. Safe to reuse across
 * editor mounts — `addProseMirrorPlugins` builds fresh PM plugin instances
 * for each editor.
 */
export const licitDefaultPlugins: Extension =
  createLicitDefaultPluginsExtension();
