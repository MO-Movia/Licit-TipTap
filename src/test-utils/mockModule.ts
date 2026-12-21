/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

/**
 * Adapts a `vi.mock`/`vi.doMock` factory result to the module shape the
 * importing code expects:
 *
 * - A factory that returns a function or primitive becomes `{default: m}`,
 *   matching a CJS module consumed through esModuleInterop.
 * - A plain object without `default`/`__esModule` additionally exposes
 *   itself as the default export (matching `module.exports = obj`).
 * - The result is wrapped in a permissive Proxy so named imports the
 *   factory did not provide resolve to `undefined` instead of throwing
 *   Vitest's "No X export is defined on the mock" error.
 *
 * @param factory - the mock factory passed to `vi.mock`/`vi.doMock`
 * @returns the module namespace Vitest should hand to importers
 */
export const mockModule = async (factory: () => unknown): Promise<object> => {
  const m = await factory();
  const o =
    m !== null && typeof m === 'object'
      ? 'default' in m || '__esModule' in m
        ? m
        : Object.assign({}, m, { default: m })
      : { default: m };
  return new Proxy(o, {
    has: () => true,
    get: (t, p) => (t as Record<string | symbol, unknown>)[p],
  });
};

declare global {
  // Registered on globalThis by vitest.setup.ts. `vi.mock` factories run
  // while the test file's imports are still being resolved, so they can
  // only reference globals — an imported binding would still be
  // uninitialized.
  const mockModule: (factory: () => unknown) => Promise<object>;
}
