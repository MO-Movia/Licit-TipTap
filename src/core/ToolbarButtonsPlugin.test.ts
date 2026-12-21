/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { describe, expect, it } from 'vitest';
import type { Plugin } from '@tiptap/pm/state';
import { createToolbarButtonsPlugin } from './ToolbarButtonsPlugin';
import type { CommandGroup } from '../licit/ui/editorToolbarConfig';
import type { UICommand } from './UICommand';

describe('createToolbarButtonsPlugin', () => {
  it('returns a PM plugin exposing initButtonCommands', () => {
    const groups: CommandGroup = {
      '[menu_book] Insert Glossary/Acronym': {} as UICommand,
    };
    const plugin = createToolbarButtonsPlugin('testToolbarButtons', () => groups) as
      Plugin & { initButtonCommands: () => CommandGroup };

    expect(plugin.initButtonCommands()).toBe(groups);
  });
});
