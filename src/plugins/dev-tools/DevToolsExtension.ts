/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Extension } from '@tiptap/core';
import type { EditorView } from '@tiptap/pm/view';

// prosemirror-dev-tools is an OPTIONAL peer dependency: nothing here is
// imported statically from it, and this module is only reached when a
// consumer registers DevToolsExtension (or calls attachDevTools), so the
// package is entirely excluded from builds that don't use it.

let devTools: Promise<() => void> | null = null;
let applyDevTools: ((view: EditorView) => void) | null = null;

/**
 * Lazily loads `prosemirror-dev-tools` and attaches it to the view. Safe to
 * call repeatedly — the module is loaded once and `applyDevTools` is
 * (re)applied to the given view once loaded.
 */
export function attachDevTools(view: EditorView): void {
  devTools ??= new Promise((resolve, reject) => {
    void (async () => {
      try {
        // Method is exported as both the default and named, Using named
        // for clarity and future proofing.
        const applyPMDevTools = await import('prosemirror-dev-tools');
        applyDevTools = applyPMDevTools?.default ?? null;
        if (applyDevTools) {
          applyDevTools(view);
        }
        resolve(() => {
          // Prosemirror Dev Tools handles as if one only instance is used in
          // a page and hence handling removal here gracefully.
          const place = document.querySelector(
            '.'.concat('__prosemirror-dev-tools__')
          );
          if (place) {
            place.innerHTML = '';
          }
        });
      } catch (_error) {
        console.error('Failed to load prosemirror-dev-tools:', _error);
        reject(_error instanceof Error ? _error : new Error(String(_error)));
      }
    })();
  });

  // Re-apply once loaded (covers views created before the import resolved).
  void devTools.then(() => {
    if (applyDevTools) {
      applyDevTools(view);
    }
  });
}

/**
 * Detaches the dev tools UI, if attached.
 */
export function detachDevTools(): void {
  // [FS] IRAD-1569 2021-09-15
  // Unmount dev tools when component is destroyed,
  // so that toggle effect is not occuring when the document is retrieved each time.
  if (devTools instanceof Promise) {
    // Call the applyDevTools method again to trigger DOM removal
    // prosemirror-dev-tools has outstanding pull-requests that affect
    // dom removal. this may need to be addressed once those have been merged.
    devTools
      .then((removeDevTools) => removeDevTools())
      .catch((error) => {
        console.error('Failed to remove dev tools:', error);
      });
  }
}

/**
 * TipTap extension that attaches prosemirror-dev-tools when the editor is
 * created and detaches it on destroy. Register it in the editor's
 * `extensions` to opt in — the optional `prosemirror-dev-tools` peer dep is
 * only included in the build when this module is imported.
 */
export const DevToolsExtension = Extension.create({
  name: 'devTools',

  onCreate() {
    attachDevTools(this.editor.view);
  },

  onDestroy() {
    detachDevTools();
  },
});
