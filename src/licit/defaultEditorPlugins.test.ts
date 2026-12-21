/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Editor, Extension, getExtensionField } from '@tiptap/core';
import { StarterKit } from '@tiptap/starter-kit';
import { Schema } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import {
  createLicitDefaultPluginsExtension,
  licitDefaultPlugins,
} from './defaultEditorPlugins';
import ContentPlaceholderPlugin from './plugins/contentPlaceholderPlugin';

import CursorPlaceholderPlugin from './plugins/cursorPlaceholderPlugin';
import EditorPageLayoutPlugin from './plugins/editorPageLayoutPlugin';
import LinkTooltipPlugin from './plugins/linkTooltipPlugin';
import SelectionPlaceholderPlugin from './plugins/selectionPlaceholderPlugin';
import buildInputRules from './buildInputRules';
import { setPluginKey } from '../core';
import TableCellMenuPlugin from './plugins/tableCellMenuPlugin';
import { LandscapePlugin } from './plugins/LandscapePlugin';
import ListPasteNormalizerPlugin from './plugins/listPasteNormalizerPlugin';
import createTableRowResizingPlugin from './plugins/createTableRowResizingPlugin';
import { createPendingTableMarksPlugin } from './extensions/tableEx/tableStyle';
import { NumberingClipboardPlugin } from '../plugins/custom-styles/numberingClipboardPlugin';

// `function` declarations hoist above imports, so this is safe to call
// from `vi.mock` factories. The inner impl is a `function` too — these
// mocks replace classes that the source constructs with `new`, and arrow
// impls are not constructible.
function mockPluginCtor(key: string) {
  return vi.fn(function (this: object) {
    void this;
    return new Plugin({ key: new PluginKey(key) });
  });
}

vi.mock('./plugins/contentPlaceholderPlugin', () =>
  mockModule(() => mockPluginCtor('contentPlaceholder'))
);
vi.mock('./plugins/cursorPlaceholderPlugin', () =>
  mockModule(() => mockPluginCtor('cursorPlaceholder'))
);
vi.mock('./plugins/editorPageLayoutPlugin', () =>
  mockModule(() => mockPluginCtor('editorPageLayout'))
);
vi.mock('./plugins/linkTooltipPlugin', () =>
  mockModule(() => mockPluginCtor('linkTooltip'))
);
vi.mock('./plugins/selectionPlaceholderPlugin', () =>
  mockModule(() => mockPluginCtor('selectionPlaceholder'))
);
vi.mock('./plugins/tableCellMenuPlugin', () =>
  mockModule(() => mockPluginCtor('tableCellMenu'))
);
vi.mock('./plugins/createTableRowResizingPlugin', () =>
  mockModule(async () => {
    const { Plugin, PluginKey } =
      await vi.importActual<typeof import('@tiptap/pm/state')>(
        '@tiptap/pm/state'
      );
    return vi.fn(() => {
      return new Plugin({ key: new PluginKey('tableRowResizing') });
    });
  })
);
vi.mock('./plugins/LandscapePlugin', () =>
  mockModule(() => ({
    LandscapePlugin: mockPluginCtor('landscape'),
  }))
);
vi.mock('./plugins/listPasteNormalizerPlugin', () =>
  mockModule(() => mockPluginCtor('listPasteNormalizer'))
);
vi.mock('./extensions/tableEx/tableStyle', () =>
  mockModule(async () => {
    const { Plugin, PluginKey } =
      await vi.importActual<typeof import('@tiptap/pm/state')>(
        '@tiptap/pm/state'
      );
    return {
      createPendingTableMarksPlugin: vi.fn(() => {
        return new Plugin({ key: new PluginKey('pendingTableMarks') });
      }),
    };
  })
);
vi.mock('../plugins/custom-styles/numberingClipboardPlugin', () =>
  mockModule(() => ({
    NumberingClipboardPlugin: mockPluginCtor('numberingClipboard'),
  }))
);
vi.mock('./buildInputRules', () =>
  mockModule(() =>
    vi.fn(() => {
      return new Plugin({});
    })
  )
);
vi.mock('./createEditorKeyMap', () => mockModule(() => vi.fn(() => ({}))));
vi.mock('../core', () =>
  mockModule(async () => {
    const { PluginKey } =
      await vi.importActual<typeof import('@tiptap/pm/state')>(
        '@tiptap/pm/state'
      );
    return {
      setPluginKey: vi.fn((plugin: Plugin, key: string): Plugin => {
        const keyed = plugin as unknown as {
          spec: Record<string, unknown>;
          key: string;
        };
        keyed.spec.key = new PluginKey(`${key}Plugin`);
        keyed.key = `${key}Plugin`;
        return plugin;
      }),
      UICommand: class UICommand {},
    };
  })
);

const EXPECTED_PLUGIN_ORDER = [
  'contentPlaceholder$',
  'cursorPlaceholder$',
  'editorPageLayout$',
  'linkTooltip$',
  'selectionPlaceholder$',
  'InputRulesPlugin',
  'EditorKeyMapPlugin',
  'tableCellMenu$',
  'tableRowResizing$',
  'landscape$',
  'listPasteNormalizer$',
  'pendingTableMarks$',
  'numberingClipboard$',
];

function buildPluginsWithSchema(schema: Schema): Plugin[] {
  const extension = createLicitDefaultPluginsExtension();
  const addProseMirrorPlugins = getExtensionField<(this: unknown) => Plugin[]>(
    extension,
    'addProseMirrorPlugins',
    {
      name: extension.name,
      options: extension.options,
      storage: extension.storage,
      editor: { schema } as unknown as Editor,
      type: null,
    }
  );
  return addProseMirrorPlugins();
}

describe('createLicitDefaultPluginsExtension', () => {
  let schema: Schema;

  beforeEach(() => {
    schema = new Schema({
      nodes: {
        doc: {},
        paragraph: {},
        text: {},
      },
      marks: {},
    });
  });

  test('returns an extension named licitDefaultPlugins', () => {
    const extension = createLicitDefaultPluginsExtension();
    expect(extension).toBeInstanceOf(Extension);
    expect(extension.name).toBe('licitDefaultPlugins');
    expect(licitDefaultPlugins.name).toBe('licitDefaultPlugins');
  });

  test('registers the default plugins in the legacy order', () => {
    const plugins = buildPluginsWithSchema(schema);

    expect(plugins).toHaveLength(13);
    expect(
      plugins.map((plugin) => (plugin as unknown as { key: string }).key)
    ).toEqual(EXPECTED_PLUGIN_ORDER);
  });

  test('instantiates each default plugin exactly once', () => {
    buildPluginsWithSchema(schema);

    expect(ContentPlaceholderPlugin).toHaveBeenCalledTimes(1);
    expect(CursorPlaceholderPlugin).toHaveBeenCalledTimes(1);
    expect(EditorPageLayoutPlugin).toHaveBeenCalledTimes(1);
    expect(LinkTooltipPlugin).toHaveBeenCalledTimes(1);
    expect(SelectionPlaceholderPlugin).toHaveBeenCalledTimes(1);
    expect(TableCellMenuPlugin).toHaveBeenCalledTimes(1);
    expect(createTableRowResizingPlugin).toHaveBeenCalledTimes(1);
    expect(LandscapePlugin).toHaveBeenCalledTimes(1);
    expect(ListPasteNormalizerPlugin).toHaveBeenCalledTimes(1);
    expect(createPendingTableMarksPlugin).toHaveBeenCalledTimes(1);
    expect(NumberingClipboardPlugin).toHaveBeenCalledTimes(1);
    expect(buildInputRules).toHaveBeenCalledWith(schema);
    expect(setPluginKey).toHaveBeenCalledWith(expect.any(Plugin), 'InputRules');
    expect(setPluginKey).toHaveBeenCalledWith(
      expect.any(Plugin),
      'EditorKeyMap'
    );
  });

  test('returns an array of Plugin instances', () => {
    const plugins = buildPluginsWithSchema(schema);

    expect(Array.isArray(plugins)).toBe(true);
    plugins.forEach((plugin) => {
      expect(plugin).toBeInstanceOf(Plugin);
    });
  });

  test('builds input rules from the editor schema', () => {
    const editor = new Editor({
      extensions: [StarterKit, createLicitDefaultPluginsExtension()],
    });

    expect(buildInputRules).toHaveBeenCalledWith(editor.schema);
    editor.destroy();
  });
});
