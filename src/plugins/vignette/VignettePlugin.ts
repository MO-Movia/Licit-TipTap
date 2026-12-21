/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {Extension} from '@tiptap/core';
import {Plugin, PluginKey} from '@tiptap/pm/state';
import type {EditorState} from '@tiptap/pm/state';
import {DEF_BORDER_COLOR, DEF_BORDER_RADIUS, TABLE, TABLE_CELL, VIGNETTE} from './Constants';
import {createToolbarButtonsPlugin} from '../../core';
import {VignetteCommand} from './VignetteCommand';

/**
 * Extracts the `rgb(...)` color from a `box-shadow` declaration inside an
 * inline style string, mirroring the legacy `VignetteTableCellNodeSpec`
 * parse behavior.
 */
function extractBorderColorFromStyle(element: HTMLElement): string | null {
  const inlineStyle = element.getAttribute('style') || '';
  const key = 'box-shadow:';
  const start = inlineStyle.indexOf(key);
  if (start === -1) {
    return null;
  }
  const from = start + key.length;
  const end = inlineStyle.indexOf(';', from);
  const boxShadow =
    end >= 0
      ? inlineStyle.substring(from, end).trim()
      : inlineStyle.substring(from).trim();
  const rgbStart = boxShadow.indexOf('rgb');
  if (rgbStart < 0) {
    return null;
  }
  const rgbEnd = boxShadow.indexOf(')', rgbStart) + 1;
  return boxShadow.substring(rgbStart, rgbEnd);
}

/**
 * Tiptap extension for vignette tables.
 *
 * A vignette is a borderless table whose cells render a rounded
 * `box-shadow` outline instead of real borders. Contributes the `vignette`
 * / `marginLeft` table attributes and the `vignette` / `borderColor` cell
 * attributes via `addGlobalAttributes`, with the same names, defaults and
 * serialization as the legacy `VignetteTableNodeSpec` /
 * `VignetteTableCellNodeSpec` wrappers.
 *
 * `new VignettePlugin()` produces a Tiptap `Extension` — consumers pass
 * it through `LicitProps.plugins` unchanged.
 *
 * @public
 */
export class VignettePlugin extends Extension {
  /**
   * The inner ProseMirror plugin registered by `addProseMirrorPlugins`.
   * Exposed for tests and for call sites that still need the PM-level
   * `props`/`spec` surface.
   */
  readonly pm: Plugin;

  constructor() {
    super({name: 'vignette'});
    this.pm = this.createPMPlugin();
    this.config.addProseMirrorPlugins = () => [
      this.pm,
      createToolbarButtonsPlugin('vignetteToolbarButtons', () => ({
        '[vignette] Insert Vignette': new VignetteCommand(),
      })),
    ];
    this.config.addGlobalAttributes = () => [
      {
        // Mirrors VignetteTableNodeSpec: `vignette` flag + `marginLeft`
        // (px) on the table, serialized as the `vignette` DOM attribute
        // and a `border: none` / `margin-left` inline style.
        types: [TABLE],
        attributes: {
          vignette: {
            default: false,
            parseHTML: (element: HTMLElement): boolean =>
              element.getAttribute(VIGNETTE) === 'true',
            renderHTML: (
              attributes: Record<string, unknown>
            ): Record<string, string> => {
              const out: Record<string, string> = {
                [VIGNETTE]: String(Boolean(attributes.vignette)),
              };
              if (attributes.vignette) {
                out.style = 'border: none ';
              }
              return out;
            },
          },
          marginLeft: {
            default: null,
            parseHTML: (element: HTMLElement): number | null => {
              const {marginLeft} = element.style;
              const marginAmount = Number.parseFloat(marginLeft);
              if (
                marginLeft &&
                !Number.isNaN(marginAmount) &&
                marginLeft.includes('px')
              ) {
                return marginAmount;
              }
              return null;
            },
            renderHTML: (
              attributes: Record<string, unknown>
            ): Record<string, string> =>
              typeof attributes.marginLeft === 'string'
                ? {style: `margin-left: ${attributes.marginLeft}px`}
                : {},
          },
        },
      },
      {
        // Mirrors VignetteTableCellNodeSpec: `vignette` flag on cells,
        // rendered as the `vignette` DOM attribute plus the
        // border-radius/box-shadow outline in `borderColor`.
        types: [TABLE_CELL],
        attributes: {
          vignette: {
            default: false,
            parseHTML: (element: HTMLElement): boolean =>
              element.getAttribute(VIGNETTE) === 'true',
            renderHTML: (
              attributes: Record<string, unknown>
            ): Record<string, string> => {
              const out: Record<string, string> = {
                [VIGNETTE]: String(Boolean(attributes.vignette)),
              };
              if (attributes.vignette) {
                const borderColor =
                  typeof attributes.borderColor === 'string' &&
                  attributes.borderColor
                    ? attributes.borderColor
                    : DEF_BORDER_COLOR;
                out.style = `border-radius: ${DEF_BORDER_RADIUS}; border:none!important; box-shadow: inset 0 0 0 1px ${borderColor};`;
              }
              return out;
            },
          },
          borderColor: {
            default: null,
            parseHTML: (element: HTMLElement): string | null =>
              element.style.borderColor ||
              extractBorderColorFromStyle(element),
            renderHTML: (
              attributes: Record<string, unknown>
            ): Record<string, string> =>
   
              attributes.borderColor
                ? {style: `border-color: ${typeof attributes.borderColor === 'string' ? attributes.borderColor : ''};`}
                : {},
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
      key: new PluginKey('VignettePlugin'),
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
