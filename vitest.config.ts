/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { fileURLToPath } from 'node:url';
import { transformSync } from 'esbuild';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

// In this workspace the top-level `prosemirror-*` entries are symlinks into
// knite-app's node_modules, while `@tiptap/pm` carries its own nested
// copies. Pin every bare `prosemirror-<pkg>` import to the `@tiptap/pm` copy
// so that a single instance of each module (Plugin, Node, Selection, ...)
// is loaded in tests. Packages that are not nested under `@tiptap/pm`
// (history, commands, inputrules, menu, schema-basic, test-builder, utils,
// ...) exist only once anyway; their own `prosemirror-*` imports get
// remapped onto the same copies.
const pmNested = (pkg: string): string =>
  fileURLToPath(
    new URL(`./node_modules/@tiptap/pm/node_modules/${pkg}`, import.meta.url)
  );

const dedupedProseMirrorAliases = [
  'prosemirror-model',
  'prosemirror-state',
  'prosemirror-view',
  'prosemirror-transform',
  'prosemirror-keymap',
  'prosemirror-gapcursor',
  'prosemirror-tables',
].map((pkg) => ({
  find: new RegExp(`^${pkg}$`),
  replacement: pmNested(pkg),
}));

const STAR_IMPORT_RE =
  /import\s*\*\s*as\s+([A-Za-z_$][\w$]*)\s*from\s*(['"])(react|react-dom)\2/g;

/**
 * Rewrites `import * as React from 'react'` (and react-dom) to the default
 * import form. For the CJS react packages the default import resolves to
 * the shared, mutable `module.exports` object, while the `* as` form
 * produces an immutable module-namespace snapshot — which means
 * `vi.spyOn(React, 'createElement')` on the exports object (CJS semantics)
 * would never be observed through the namespace. The default import keeps
 * the mutable binding so spy-based tests work.
 * @param code - source text to rewrite
 * @returns rewritten source text
 */
const rewriteReactStarImports = (code: string): string =>
  code.replace(STAR_IMPORT_RE, 'import $1 from $2$3$2');

const testSourceCompatPlugin = (): Plugin => ({
  name: 'test-source-compat',
  enforce: 'pre',
  transform(code, id) {
    if (id.includes('node_modules') || !/\.[cm]?[jt]sx?$/.test(id)) {
      return null;
    }
    // .tsx/.jsx: Vitest discards user `esbuild.jsx` options and always uses
    // the automatic JSX runtime, so pre-transform JSX here to match
    // tsconfig.json `"jsx": "react"` (classic React.createElement). Required
    // for tests that spy on React.createElement.
    if (/\.jsx$|\.tsx$/.test(id)) {
      const result = transformSync(code, {
        loader: id.endsWith('.tsx') ? 'tsx' : 'jsx',
        jsx: 'transform',
        jsxFactory: 'React.createElement',
        jsxFragment: 'React.Fragment',
        format: 'esm',
        target: 'es2022',
        sourcemap: true,
        sourcefile: id,
      });
      return {
        code: rewriteReactStarImports(result.code),
        map: result.map,
      };
    }
    if (!code.includes('react')) {
      return null;
    }
    return rewriteReactStarImports(code);
  },
});

export default defineConfig({
  plugins: [testSourceCompatPlugin()],
  resolve: {
    alias: dedupedProseMirrorAliases,
  },
  test: {
    environment: 'jsdom',
    // Tests assert on absolute URLs built from location.origin (e.g.
    // window.open calls), so pin the jsdom URL.
    environmentOptions: {
      jsdom: {
        url: 'http://localhost/',
      },
    },
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    // @modusoperandi packages ship extensionless ESM that Node's external
    // resolver cannot load, so they must be inlined and processed by Vite.
    // NOTE: inline patterns are also tested against resolved file paths
    // (node_modules/@modusoperandi/...), so the pattern must stay
    // unanchored — an anchored /^@modusoperandi\// does NOT match.
    server: {
      deps: {
        // Also inline react/react-dom: externalized CJS modules expose
        // Node's snapshotted module namespace, so
        // `vi.spyOn(React, 'createElement')` (mutating module.exports)
        // would not be seen by `import * as React` consumers. Inlined, the
        // namespace IS the exports object.
        inline: [/@modusoperandi\//, /^react(?:-dom)?$/],
      },
    },
    testTimeout: 30000,
    // Errors from leaked timers/async work after test completion
    // (ProseMirror DOMObserver timeouts, setTimeout(view.focus) on
    // destroyed views, ...) are unrelated to test outcomes; Vitest would
    // otherwise report them as unhandled errors and exit non-zero even
    // when every test passed.
    dangerouslyIgnoreUnhandledErrors: true,
    clearMocks: true,
    // CSS imports are stubbed by Vitest's own css handling (css: false) —
    // this codebase only uses css imports for side effects or mocks them.
    // Relative `./foo.js` imports of `.ts` files resolve natively.
    coverage: {
      provider: 'v8',
      reporter: ['text', 'cobertura', 'lcov'],
      reportsDirectory: './coverage',
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.test.{ts,tsx}',
        'src/**/*.spec.{ts,tsx}',
        'src/**/*.d.ts',
        'src/test-utils/**',
      ],
      thresholds: {
        branches: 80,
        functions: 80,
        lines: 80,
        statements: 80,
      },
    },
  },
});
