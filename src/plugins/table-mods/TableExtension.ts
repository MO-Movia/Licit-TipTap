/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {Extension} from '@tiptap/core';
import {Plugin, PluginKey} from '@tiptap/pm/state';
import type {EditorState} from '@tiptap/pm/state';
import {TABLE_CELL} from './Constants';

const VALID_VERTICAL_ALIGNMENTS = new Set(['top', 'middle', 'bottom']);

/**
 * Normalizes a vertical-alignment value to one of
 * `top`/`middle`/`bottom`, falling back to `top`.
 * Mirrors the legacy `TableCellNodeSpec` normalization.
 */
function normalizeVerticalAlignment(value: unknown): string {
  if (typeof value !== 'string') {
    return 'top';
  }
  const normalized = value.trim().toLowerCase();
  if (!normalized || !VALID_VERTICAL_ALIGNMENTS.has(normalized)) {
    return 'top';
  }
  return normalized;
}

/**
 * Tiptap extension for table-cell modifications (`fullSize`, `vAlign`).
 *
 * `new TableExtensionPlugin()` produces a Tiptap `Extension` —
 * consumers pass it through `LicitProps.plugins` unchanged.
 *
 * The `fullSize` and `vAlign` attributes are contributed via
 * `addGlobalAttributes` on `tableCell` with the same names, defaults,
 * parse and render output as the legacy `TableCellNodeSpec` wrapper
 * (`fullSize`/`vAlign`/`valign` DOM attributes plus the
 * `padding:0;margin:0` / `vertical-align` inline styles).
 *
 * @public
 */
export class TableExtensionPlugin extends Extension {
  /**
   * The inner ProseMirror plugin registered by `addProseMirrorPlugins`.
   * Exposed for tests and for call sites that still need the PM-level
   * `props`/`spec` surface.
   */
  readonly pm: Plugin;

  constructor() {
    super({name: 'tableExtension'});
    this.pm = this.createPMPlugin();
    this.config.addProseMirrorPlugins = () => [this.pm];
    this.config.addGlobalAttributes = () => [
      {
        types: [TABLE_CELL],
        attributes: {
          // Legacy table-mods cell attrs: `fullSize` collapses the cell
          // padding/margin when 1; `vAlign` stores the vertical alignment
          // (`valign`/`vAlign` DOM attrs, `vertical-align` style).
          fullSize: {
            default: 0,
            parseHTML: (element: HTMLElement): number => {
              const fullSize = element.getAttribute('fullSize');
              if (!fullSize) {
                return 0;
              }
              const parsed = Number.parseInt(fullSize, 10);
              return Number.isNaN(parsed) ? 0 : parsed;
            },
            renderHTML: (
              attributes: Record<string, unknown>
            ): Record<string, string> => {
              const fullSize = attributes.fullSize;
              const out: Record<string, string> = {
                fullSize:
                  typeof fullSize === 'number' || typeof fullSize === 'string'
                    ? String(fullSize)
                    : '',
              };
              if (attributes.fullSize === 1) {
                out.style = 'padding:0;margin:0;';
              }
              return out;
            },
          },
          vAlign: {
            default: 'top',
            parseHTML: (element: HTMLElement): string =>
              normalizeVerticalAlignment(
                element.getAttribute('vAlign') ??
                  element.getAttribute('valign') ??
                  element.style.verticalAlign
              ),
            renderHTML: (
              attributes: Record<string, unknown>
            ): Record<string, string> => {
              const vAlign = normalizeVerticalAlignment(
                attributes.vAlign ?? attributes.verticalAlign
              );
              return {
                vAlign,
                valign: vAlign,
                style: `vertical-align: ${vAlign};`,
              };
            },
          },
        },
      },
    ];
  }

  /**
   * Legacy accessor — the bound `props` of the inner ProseMirror plugin.
   */
  get props(): Plugin['props'] {
    return this.pm.props;
  }

  /**
   * Legacy accessor — the `spec` of the inner ProseMirror plugin.
   */
  get spec(): Plugin['spec'] {
    return this.pm.spec;
  }

  /**
   * Legacy accessor — resolves this plugin's state from an editor state.
   * @param state - The editor state.
   * @returns The plugin state.
   */
  getState(state: EditorState): unknown {
    return this.pm.getState(state);
  }

  private createPMPlugin(): Plugin {
    return new Plugin({
      key: new PluginKey('TableExtensionPlugin'),
      state: {
        init(_config, _state) {
          // do nothing
        },
        apply(_tr, _set) {
          //do nothing
        },
      },
      props: {
        nodeViews: {},
      },
    });
  }

}
