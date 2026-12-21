/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

export * from './CitationPlugin';
export * from './CitationBuilder';
export { CitationMarkSpec, citationMarkOptions } from './CitationMarkSpec';
export type { CitationEntry } from './CitationMarkSpec';
export {
  createCitationNumberingPlugin,
  citationNumberingPluginKey,
} from './CitationNumberingPlugin';
export {
  registerCitation,
  getRegisteredCitation,
  unregisterCitation,
} from './CitationRegistry';
