/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {createRequire} from 'node:module';
import {defineConfig} from 'tsup';

const require = createRequire(import.meta.url);
const pkg = require('./package.json') as {
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
};

// Entries mirror esbuild.config.cjs entryPoints / the package.json exports
// map ('.', './licit', './core', './commands', './utils', './plugins/*').
// dts stays OFF — declarations are produced by
// `tsc -p tsconfig.prod.json --emitDeclarationOnly` (build:declarations).
export default defineConfig({
  entry: {
    'licit/index': 'src/licit/index.ts',
    'core/index': 'src/core/index.ts',
    'commands/index': 'src/commands/index.ts',
    'utils/index': 'src/utils/index.ts',
    'import/index': 'src/import/index.ts',
    'plugins/block-control/index': 'src/plugins/block-control/index.ts',
    'plugins/capco/index': 'src/plugins/capco/index.ts',
    'plugins/change-case/index': 'src/plugins/change-case/index.ts',
    'plugins/citation/index': 'src/plugins/citation/index.ts',
    'plugins/copy-images/index': 'src/plugins/copy-images/index.ts',
    'plugins/custom-styles/index': 'src/plugins/custom-styles/index.ts',
    'plugins/dev-tools/index': 'src/plugins/dev-tools/index.ts',
    'plugins/floating-menu/index': 'src/plugins/floating-menu/index.ts',
    'plugins/glossary/index': 'src/plugins/glossary/index.ts',
    'plugins/highlight/index': 'src/plugins/highlight/index.ts',
    'plugins/info-icon/index': 'src/plugins/info-icon/index.ts',
    'plugins/multimedia/index': 'src/plugins/multimedia/index.ts',
    'plugins/object-id/index': 'src/plugins/object-id/index.ts',
    'plugins/paste-json/index': 'src/plugins/paste-json/index.ts',
    'plugins/referencing/index': 'src/plugins/referencing/index.ts',
    'plugins/table-mods/index': 'src/plugins/table-mods/index.ts',
    'plugins/vignette/index': 'src/plugins/vignette/index.ts',
  },
  format: ['esm', 'cjs'],
  // tsconfig.tsup.json only overrides `jsx` to `react-jsx` (automatic
  // runtime) to match esbuild.config.cjs; tsconfig.prod.json stays the
  // source of truth for `tsc --emitDeclarationOnly` (build:declarations).
  tsconfig: 'tsconfig.tsup.json',
  dts: false,
  splitting: true,
  sourcemap: true,
  clean: true,
  treeshake: true,
  external: [
    ...Object.keys(pkg.dependencies ?? {}),
    ...Object.keys(pkg.peerDependencies ?? {}),
    'react',
    'react-dom',
    /^@tiptap\//,
    /^prosemirror-/,
    'uuid',
    'nullthrows',
  ],
});
