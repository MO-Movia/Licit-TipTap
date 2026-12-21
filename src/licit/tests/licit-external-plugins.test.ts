/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 *
 * @vitest-environment jsdom
 */

import { createLicitEditor } from '../licit';
import type { LicitHandle } from '../licit';
import { Plugin, PluginKey } from '@tiptap/pm/state';

vi.mock('../commands/docLayoutCommand', () =>
  mockModule(() => ({
    __esModule: true,
    default: vi.fn().mockImplementation(function (this: object) {
      Object.assign(this, {
        waitForUserInput: vi.fn().mockResolvedValue({}),
        executeWithUserInput: vi.fn().mockReturnValue(false),
      });
    }),
  }))
);

const mountLicit = (
  plugins: Plugin[]
): {
  handle: LicitHandle;
  container: HTMLDivElement;
  destroy: () => void;
} => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const session = createLicitEditor(container, { plugins });
  return {
    handle: session.handle,
    container,
    destroy: () => {
      session.destroy();
      container.remove();
    },
  };
};

const countKeys = (handle: LicitHandle, keyPrefix: string): number =>
  handle.editor.state.plugins.filter((p) =>
    (p as unknown as { key: string }).key.startsWith(keyPrefix)
  ).length;

// Regression: external `plugins` used to be merged into the cached
// `licitDefaultPlugins` extension *and* re-registered per mount by
// `licitExternalPlugins`, so the very first mount that passed plugins
// crashed EditorState creation with "Adding different instances of a
// keyed plugin". The first render in this file intentionally passes
// keyed plugins so the cached extension is initialized with them.
describe('Licit external plugins', () => {
  it('registers a keyed external plugin exactly once on first mount', () => {
    const plugin = new Plugin({ key: new PluginKey('externalKeyed') });
    const { handle, destroy } = mountLicit([plugin]);

    expect(countKeys(handle, 'externalKeyed')).toBe(1);

    destroy();
  });

  it("does not leak a previous mount's external plugins into a new editor", () => {
    const firstKey = new PluginKey('firstMountPlugin');
    const secondKey = new PluginKey('secondMountPlugin');

    const first = mountLicit([new Plugin({ key: firstKey })]);
    first.destroy();

    const second = mountLicit([new Plugin({ key: secondKey })]);

    expect(countKeys(second.handle, 'firstMountPlugin')).toBe(0);
    expect(countKeys(second.handle, 'secondMountPlugin')).toBe(1);

    second.destroy();
  });
});
