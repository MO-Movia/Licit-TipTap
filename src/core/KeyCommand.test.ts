/**
 * @license MIT
 * @copyright Copyright 2025 Modus Operandi Inc. All Rights Reserved.
 */

import { Plugin, PluginKey } from '@tiptap/pm/state';
import { keymap } from '@tiptap/pm/keymap';
import {
  makeKeyMap,
  makeKeyMapWithCommon,
  setPluginKey,
  createKeyMapPlugin,
} from './KeyCommand';

vi.mock('@tiptap/pm/keymap', () =>
  mockModule(() => ({
    keymap: vi.fn((map) => ({ spec: { map }, keymapCreated: true })),
  }))
);

describe('keymap-utils', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('makeKeyMap', () => {
    it('should return an object with description, windows, mac, and common', () => {
      const result = makeKeyMap('Bold', 'Ctrl-B', 'Cmd-B', 'Mod-B');
      expect(result).toEqual({
        description: 'Bold',
        windows: 'Ctrl-B',
        mac: 'Cmd-B',
        common: 'Mod-B',
      });
    });

    it('should allow common to be undefined', () => {
      const result = makeKeyMap('Italic', 'Ctrl-I', 'Cmd-I');
      expect(result).toEqual({
        description: 'Italic',
        windows: 'Ctrl-I',
        mac: 'Cmd-I',
        common: undefined,
      });
    });
  });

  describe('makeKeyMapWithCommon', () => {
    it('should replace Mod with Ctrl on Windows and Cmd on Mac', () => {
      const result = makeKeyMapWithCommon('Save', 'Mod-S');
      expect(result).toEqual({
        description: 'Save',
        windows: 'Ctrl-S',
        mac: 'Cmd-S',
        common: 'Mod-S',
      });
    });

    it('should handle lowercase "mod"', () => {
      const result = makeKeyMapWithCommon('Undo', 'mod-Z');
      expect(result).toEqual({
        description: 'Undo',
        windows: 'Ctrl-Z',
        mac: 'Cmd-Z',
        common: 'mod-Z',
      });
    });
  });

  describe('setPluginKey', () => {
    it('should set PluginKey on plugin.spec and return the plugin', () => {
      const plugin = { spec: {} } as Plugin;
      const result = setPluginKey(plugin, 'testKey');

      expect(result).toBe(plugin);
      expect(plugin.spec.key).toBeInstanceOf(PluginKey);
    });

    it('should return plugin unchanged if spec is missing', () => {
      const plugin = {} as Plugin;
      const result = setPluginKey(plugin, 'noSpec');
      expect(result).toBe(plugin);
      const pluginWithoutSpec = plugin as Plugin & { spec?: unknown };
      expect(pluginWithoutSpec.spec).toBeUndefined();
    });
  });

  describe('createKeyMapPlugin', () => {
    it('should create keymap plugin and set PluginKey', () => {
      const fakeMap = { 'Mod-b': vi.fn() };
      const result = createKeyMapPlugin(fakeMap, 'bold');

      // ensure keymap() was called
      expect(keymap).toHaveBeenCalledWith(fakeMap);

      // ensure returned plugin has key set
      expect(result).toHaveLength(1);
      expect(result[0]).toHaveProperty('spec.key');
    });
  });

  describe('createKeyMapPlugin — array branch', () => {
    it('should create plugins when pluginKeyMap is an array', () => {
      const fakeArray = [
        { map: { 'Mod-b': vi.fn() }, name: 'bold' },
        { map: { 'Mod-i': vi.fn() }, name: 'italic' },
      ];

      const result = createKeyMapPlugin(fakeArray, '');

      expect(keymap).toHaveBeenCalledTimes(2);
      expect(result).toHaveLength(2);
    });
  });
  it('should use the default plugin name when none is provided', () => {
    const fakeMap = { 'Mod-u': vi.fn() };
    const result = createKeyMapPlugin(fakeMap);

    const pluginWithSpec = result[0] as Plugin & {
      spec: { key?: PluginKey };
      key?: string;
    };

    expect(pluginWithSpec.key).toBe('UnnamedKeyMapPlugin');
    expect(pluginWithSpec.spec.key).toBeInstanceOf(PluginKey);
  });
});
