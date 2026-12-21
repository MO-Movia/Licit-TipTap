/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {VignettePlugin} from './VignettePlugin';
import {VignetteMenuPlugin }from './VignetteMenuPlugin';

/**
 * The vignette feature extensions: context-menu override plus the
 * `vignette`/`marginLeft`/`borderColor` schema attributes. Consumers
 * spread this into `LicitProps.plugins` (`...VignettePlugins`) — each
 * entry is a Tiptap `Extension`.
 * @public
 */
export const VignettePlugins =  [
  new VignetteMenuPlugin(),
  new VignettePlugin(),
];
