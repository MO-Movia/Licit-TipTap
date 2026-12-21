/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {PluginKey} from '@tiptap/pm/state';
import type {EditorView} from '@tiptap/pm/view';

export const GLOSSARY_PLUGIN_KEY = new PluginKey('GlossaryPlugin');
export const GLOSSARY = 'glossary';
export const ACRONYM = 'acronym';

export interface GlossaryItem {
  id: string;
  term: string;
  definition: string;
  description?: never; // for safer typing against Acronyms
}

export interface AcronymItem {
  id: string;
  term: string;
  definition: string;
  description: string;
}

export type IndexItem = GlossaryItem | AcronymItem;

export interface GlossaryService {
  openManagementDialog(
    initialSearch: string
  ): Promise<IndexItem | null | undefined>;

  fetchTerm?: (id: string) => Promise<IndexItem | null | undefined>;
}
export type CacheInput = IndexItem[] | Promise<IndexItem[]>;

export interface GlossaryRuntime {
  glossaryService: GlossaryService;
  cache?: CacheInput;
}

export interface GlossaryPluginState {
  runtime?: GlossaryRuntime;
}

export function getGlossaryRuntime(
  view: EditorView
): GlossaryRuntime | undefined {
  return (
    view.state.plugins
      .find((p) => p.spec.key === GLOSSARY_PLUGIN_KEY)
      ?.getState(view.state) as GlossaryPluginState
  )?.runtime;
}
