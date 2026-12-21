const esbuild = require('esbuild');
const fs = require('node:fs');

// Entry points that match the package.json exports
const entryPoints = [
  'src/licit/index.ts',
  'src/core/index.ts',
  'src/commands/index.ts',
  'src/utils/index.ts',
  'src/import/index.ts',
  'src/plugins/block-control/index.ts',
  'src/plugins/capco/index.ts',
  'src/plugins/change-case/index.ts',
  'src/plugins/citation/index.ts',
  'src/plugins/copy-images/index.ts',
  'src/plugins/custom-styles/index.ts',
  'src/plugins/dev-tools/index.ts',
  'src/plugins/floating-menu/index.ts',
  'src/plugins/glossary/index.ts',
  'src/plugins/highlight/index.ts',
  'src/plugins/info-icon/index.ts',
  'src/plugins/multimedia/index.ts',
  'src/plugins/object-id/index.ts',
  'src/plugins/paste-json/index.ts',
  'src/plugins/referencing/index.ts',
  'src/plugins/table-mods/index.ts',
  'src/plugins/vignette/index.ts',
];

const external = [
  // Peer
  '@tiptap/*',
  'orderedmap',
  'prosemirror-*',
  // non-peer
  'axios',
  'browserkeymap',
  'fast-xml-parser',
  'jszip',
  'classnames',
  'color',
  'font-awesome',
  'moment',
  'nullthrows',
  'resize-observer-polyfill',
  'smooth-scroll-into-view-if-needed',
  'tippy.js',
  'url',
  'uuid',
];

// Build function
async function build() {
  try {
    // Clean dist directory
    if (fs.existsSync('dist')) {
      fs.rmSync('dist', { recursive: true, force: true });
    }
    fs.mkdirSync('dist', { recursive: true });

    await esbuild.build({
      entryPoints,
      external,
      tsconfig: 'tsconfig.prod.json',
      outdir: 'dist',
      bundle: true,
      // Shared modules must resolve to a single instance across entry
      // points — without splitting each entry bundles its own copy, and
      // module-level singletons like PluginKeys diverge (e.g.
      // RUNTIME_PLUGIN_KEY.getState reads a different state field than
      // the one the runtime plugin registered under).
      splitting: true,
      sourcemap: 'linked',
      platform: 'neutral',
      target: 'es2022',
      format: 'esm',
      logLevel: 'info',
    });

    console.log('✓ Build completed successfully');
  } catch (error) {
    console.error('✗ Build failed:', error);
    process.exit(1);
  }
}

build();
