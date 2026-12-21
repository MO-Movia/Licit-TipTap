/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Plugin, PluginKey } from '@tiptap/pm/state';
import type { CommandGroup } from '../licit/ui/editorToolbarConfig';

/**
 * Builds a lightweight ProseMirror plugin carrying a feature's
 * toolbar-button contribution, mirroring the legacy `initButtonCommands()`
 * contract: the toolbar scans `state.plugins` for instances exposing this
 * method and appends the returned groups after `COMMAND_GROUPS`.
 *
 * Extension-based features register one inside `addProseMirrorPlugins()` —
 * plugin classes can implement `initButtonCommands()` directly instead.
 * A factory (not a subclass) so module evaluation never touches `Plugin`
 * eagerly: partial `@tiptap/pm/state` mocks in unit tests would otherwise
 * break `extends Plugin`.
 */
export function createToolbarButtonsPlugin(
  key: string,
  buttonGroups: () => CommandGroup
): Plugin {
  const plugin = new Plugin({ key: new PluginKey(key) }) as Plugin & {
    initButtonCommands: () => CommandGroup;
  };
  plugin.initButtonCommands = buttonGroups;
  return plugin;
}
