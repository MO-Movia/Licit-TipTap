/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { EditorState, Plugin, PluginKey } from '@tiptap/pm/state';
import type { Transaction } from '@tiptap/pm/state';
import { Decoration, DecorationSet, EditorView } from '@tiptap/pm/view';
import type { Mark as PMMark, Node as PMNode } from '@tiptap/pm/model';
import { getUiHost } from '../../licit/uiHost';
import type { UiHandle } from '../../licit/uiHost';
import {
  findMergeableMarks,
  getOverlappingMarkPluginKey,
  removeMergeableMarkEntry,
  updateMergeableMarkEntry,
} from '../overlapping-marks';
import { CitationRuntime } from './CitationRuntime';
import { defaultCitationText } from './CitationBuilder';
import {
  getRegisteredCitation,
  registerCitation,
  unregisterCitation,
} from './CitationRegistry';
import type { CitationEntry } from './CitationMarkSpec';
import {
  CITATION_HOVER_META_KEY,
  CITATION_MARK,
  CITATION_NUMBER_CLASS,
  CITATION_NUMBERS_CLASS,
  CITATION_TOOLTIP_CLASS,
  CITATION_TOOLTIP_CONTENT_CLASS,
  CapcoService,
  Marking,
} from './Constants';
import type { Citation, CitableMaterial, citationBuilder } from './Types';

/** Options accepted by {@link createCitationNumberingPlugin}. */
export interface CitationNumberingPluginOptions {
  /** Builds the tooltip/footer text from a citation object. */
  citationBuilder?: citationBuilder;
  /** Optional CAPCO service used by the edit dialog. */
  capcoService?: CapcoService<Marking>;
  /** Optional list of citable materials exposed to the edit dialog. */
  citableMaterial?: CitableMaterial[];
}

/** State held by the citation numbering plugin. */
export interface CitationNumberingPluginState {
  /** Widget decorations rendering the trailing `[n]` per cited textblock. */
  decorations: DecorationSet;
  /** entry id -> sequential citation number (first occurrence order). */
  numbering: Map<string, number>;
  /**
   * entry id -> the mark's {@link CitationEntry}, indexed on every
   * docChanged rebuild so hover/click lookups don't rescan the document.
   */
  entries: Map<string, CitationEntry>;
}

export const citationNumberingPluginKey =
  new PluginKey<CitationNumberingPluginState>('CitationNumberingPlugin');

/**
 * Collects the unique citation entries found inside a textblock, in
 * document order (first occurrence of each entry id wins).
 */
export function collectCitationEntries(textblock: PMNode): CitationEntry[] {
  const seen = new Set<string>();
  const entries: CitationEntry[] = [];
  textblock.descendants((child: PMNode): boolean => {
    if (!child.isText) {
      return true;
    }
    const mark = child.marks.find(
      (m: PMMark): boolean => m.type.name === CITATION_MARK
    );
    if (mark) {
      const markEntries = (mark.attrs.entries as CitationEntry[]) ?? [];
      for (const entry of markEntries) {
        if (!seen.has(entry.id)) {
          seen.add(entry.id);
          entries.push(entry);
        }
      }
    }
    return false;
  });
  return entries;
}

/**
 * Collects the unique citation entry ids found inside a textblock, in
 * document order.
 */
export function collectCitationEntryIds(textblock: PMNode): string[] {
  return collectCitationEntries(textblock).map((entry) => entry.id);
}

/**
 * Builds the widget DOM that renders citation numbers (`[1][2]…`) at the
 * end of a textblock. Each number carries `data-entry-id` so hover/click can
 * be resolved back to a citation entry.
 */
export function buildCitationNumbersWidget(
  entryIds: string[],
  numbering: Map<string, number>
): HTMLElement {
  const wrapper = document.createElement('span');
  wrapper.className = CITATION_NUMBERS_CLASS;
  wrapper.setAttribute('contenteditable', 'false');
  for (const id of entryIds) {
    const num = document.createElement('span');
    num.className = CITATION_NUMBER_CLASS;
    num.setAttribute('data-entry-id', id);
    num.textContent = `[${numbering.get(id) ?? ''}]`;
    wrapper.appendChild(num);
  }
  return wrapper;
}

/**
 * Walks the document and produces:
 *  - `numbering`: sequential citation number per entry id, assigned by the
 *    first occurrence of each entry in document order (matches the legacy
 *    `citationnote` numbering semantics).
 *  - `decorations`: one `Decoration.widget` at the end of every textblock that
 *    contains citation entries, rendering that paragraph's numbers.
 */
export function buildCitationNumberDecorations(
  doc: PMNode
): CitationNumberingPluginState {
  const numbering = new Map<string, number>();
  const entries = new Map<string, CitationEntry>();
  const decos: Decoration[] = [];

  doc.descendants((node: PMNode, pos: number): boolean => {
    if (!node.isTextblock) {
      return true;
    }
    const textblockEntries = collectCitationEntries(node);
    if (textblockEntries.length === 0) {
      return false;
    }
    const entryIds = textblockEntries.map((entry) => entry.id);
    for (const entry of textblockEntries) {
      if (!entries.has(entry.id)) {
        entries.set(entry.id, entry);
      }
      if (!numbering.has(entry.id)) {
        numbering.set(entry.id, numbering.size + 1);
      }
    }
    // End of the textblock's content (just before the closing tag).
    const widgetPos = pos + node.nodeSize - 1;
    decos.push(
      Decoration.widget(widgetPos, buildCitationNumbersWidget(entryIds, numbering), {
        side: 1,
        key: `citation-numbers-${entryIds.join('-')}-${numbering.get(entryIds[0])}`,
      })
    );
    return false;
  });

  return {
    decorations:
      decos.length > 0
        ? DecorationSet.create(doc, decos)
        : DecorationSet.empty,
    numbering,
    entries,
  };
}

/** Returns every marked text-node range carrying the given entry id. */
export function getCitationEntryRanges(
  doc: PMNode,
  entryId: string
): { from: number; to: number }[] {
  return findMergeableMarks<CitationEntry>(doc, CITATION_MARK)
    .filter((m) => m.entries.some((e) => e.id === entryId))
    .map((m) => ({ from: m.from, to: m.to }));
}

/**
 * Creates the citation numbering + interaction plugin.
 *
 * Responsibilities:
 *  - renders the `[n]` widget at the end of each textblock containing
 *    `citation` mark entries (rebuilt on every document change);
 *  - per-entry hover: forwards `data-entry-id` hovers to the overlapping-mark
 *    plugin via the `citationHover` transaction meta and shows the citation
 *    text tooltip;
 *  - click on a number opens {@link CitationSubMenu} (open link / edit /
 *    remove), where remove deletes the entry from every marked text node.
 */
export function createCitationNumberingPlugin(
  options?: CitationNumberingPluginOptions
): Plugin<CitationNumberingPluginState> {
  const builder = options?.citationBuilder ?? defaultCitationText;
  const runtime = new CitationRuntime();

  let tooltip: HTMLElement | null = null;
  let subMenu: UiHandle | null = null;

  const hideTooltip = (): void => {
    tooltip?.remove();
    tooltip = null;
  };

  const closeSubMenu = (): void => {
    subMenu?.close();
    subMenu = null;
  };

  const entryIdFromEvent = (event: Event): string | null => {
    const target = event.target as Element | null;
    const holder = target?.closest?.('[data-entry-id]');
    return holder?.getAttribute('data-entry-id') ?? null;
  };

  /**
   * Looks up an entry by id through the plugin state's `entries` index,
   * which is rebuilt only on docChanged — hover/click handlers hit this
   * per DOM event, so scanning the doc with findMergeableMarks every time
   * was O(doc) per mouse move. Falls back to a doc scan when the plugin
   * state is unavailable (e.g. plugin not registered).
   */
  const findEntry = (
    view: EditorView,
    entryId: string
  ): CitationEntry | undefined => {
    const indexed = citationNumberingPluginKey
      .getState(view.state)
      ?.entries.get(entryId);
    if (indexed) {
      return indexed;
    }
    for (const m of findMergeableMarks<CitationEntry>(
      view.state.doc,
      CITATION_MARK
    )) {
      const found = m.entries.find((e) => e.id === entryId);
      if (found) {
        return found;
      }
    }
    return undefined;
  };

  /**
   * Resolves the full {@link Citation} for an entry: session registry first,
   * then an async provider fetch by `referenceId` (the result is registered
   * so subsequent lookups are synchronous).
   */
  const resolveCitation = (
    entry: CitationEntry,
    onFetched?: (citation: Citation) => void
  ): Citation | undefined => {
    const cached = getRegisteredCitation(entry.id);
    if (cached) {
      return cached;
    }
    if (
      entry.referenceId &&
      typeof runtime.fetchCitationsByRefId === 'function'
    ) {
      Promise.resolve(runtime.fetchCitationsByRefId(entry.referenceId))
        .then((citation) => {
          if (citation) {
            registerCitation(entry.id, citation);
            onFetched?.(citation);
          }
        })
        .catch(() => undefined);
    }
    return undefined;
  };

  const showTooltip = (target: Element, entry: CitationEntry): void => {
    hideTooltip();
    const el = document.createElement('div');
    el.className = CITATION_TOOLTIP_CLASS;
    const content = document.createElement('div');
    content.className = `ProseMirror ${CITATION_TOOLTIP_CONTENT_CLASS}`;
    const citation = resolveCitation(entry, (fetched) => {
      content.textContent = builder(fetched);
    });
    content.textContent = citation
      ? builder(citation)
      : (entry.referenceId ?? '');
    el.appendChild(content);

    const rect = target.getBoundingClientRect();
    el.style.position = 'fixed';
    el.style.left = `${Math.max(0, rect.left)}px`;
    el.style.top = `${rect.bottom + 4}px`;
    el.style.zIndex = '9999';
    document.body.appendChild(el);
    tooltip = el;
  };

  const updateEntryReferenceId = (
    view: EditorView,
    entryId: string,
    referenceId: string
  ): void => {
    const markType = view.state.schema.marks[CITATION_MARK];
    if (!markType) {
      return;
    }
    let { tr } = view.state;
    for (const { from, to } of getCitationEntryRanges(
      view.state.doc,
      entryId
    )) {
      tr = updateMergeableMarkEntry<CitationEntry>(
        tr,
        from,
        to,
        markType,
        entryId,
        {
          referenceId,
        }
      );
    }
    view.dispatch(tr);
  };

  const removeEntry = (view: EditorView, entryId: string): void => {
    const markType = view.state.schema.marks[CITATION_MARK];
    if (!markType) {
      return;
    }
    let { tr } = view.state;
    for (const { from, to } of getCitationEntryRanges(
      view.state.doc,
      entryId
    )) {
      tr = removeMergeableMarkEntry(tr, from, to, markType, entryId);
    }
    unregisterCitation(entryId);
    view.dispatch(tr);
  };

  const openEditDialog = (view: EditorView, entry: CitationEntry): void => {
    closeSubMenu();
    const citation = resolveCitation(entry);
    const ui = getUiHost(view.state);
    if (!ui?.promptCitation) {
      return;
    }
    void ui
      .promptCitation({
        mode: 'modify',
        editorView: view,
        referenceId: citation?.referenceId ?? entry.referenceId ?? '',
        citation,
        buildSourceText: builder,
        citableMaterial: options?.citableMaterial,
        capcoService: options?.capcoService,
      })
      .then((val) => {
        if (undefined === val) {
          return;
        }
        const result = val as Citation;
        registerCitation(entry.id, result);
        if (result.referenceId && result.referenceId !== entry.referenceId) {
          updateEntryReferenceId(view, entry.id, result.referenceId);
        }
        if (typeof runtime.saveCitation === 'function') {
          Promise.resolve(runtime.saveCitation(result)).catch(console.error);
        }
      });
  };

  const openSubMenu = (
    view: EditorView,
    anchor: Element,
    entry: CitationEntry
  ): void => {
    closeSubMenu();
    const citation = resolveCitation(entry);
    const ui = getUiHost(view.state);
    subMenu =
      ui?.openCitationSubMenu?.({
        anchor: anchor instanceof HTMLElement ? anchor : null,
        href: citation?.hyperLink ?? '',
        editable: view.editable,
        onEdit: () => openEditDialog(view, entry),
        onRemove: () => {
          closeSubMenu();
          removeEntry(view, entry.id);
        },
        onCancel: () => {
          closeSubMenu();
          view?.focus();
        },
        onMouseOut: () => undefined,
      }) ?? null;
  };

  const setHover = (view: EditorView, entryId: string | null): void => {
    const pluginKey = getOverlappingMarkPluginKey(CITATION_MARK);
    if ((pluginKey.getState(view.state)?.hoveredEntryId ?? null) === entryId) {
      return;
    }
    const tr: Transaction = view.state.tr.setMeta(
      CITATION_HOVER_META_KEY,
      entryId
    );
    view.dispatch(tr);
  };

  return new Plugin<CitationNumberingPluginState>({
    key: citationNumberingPluginKey,
    state: {
      init(_config, state): CitationNumberingPluginState {
        return buildCitationNumberDecorations(state.doc);
      },
      apply(
        tr: Transaction,
        value: CitationNumberingPluginState,
        _oldState: EditorState,
        newState: EditorState
      ): CitationNumberingPluginState {
        // Positions only shift when the document changes; rebuild then.
        if (!tr.docChanged) {
          return value;
        }
        return buildCitationNumberDecorations(newState.doc);
      },
    },
    view: () => ({
      destroy: () => {
        hideTooltip();
        closeSubMenu();
      },
    }),
    props: {
      // NOTE: this workspace resolves `prosemirror-state` to a different
      // package copy than `prosemirror-view`/`prosemirror-transform` in the
      // test environment, so props signatures are cast through `never` at the PM
      // props boundary (runtime objects are identical PM versions).
      decorations: ((state: EditorState) =>
        citationNumberingPluginKey.getState(state)?.decorations ??
        null),
      handleDOMEvents: {
        mouseover: ((view: EditorView, event: Event): boolean => {
          const entryId = entryIdFromEvent(event);
          if (!entryId) {
            return false;
          }
          const target = (event.target as Element)?.closest?.(
            '[data-entry-id]'
          );
          setHover(view, entryId);
          const entry = findEntry(view, entryId);
          if (entry && target) {
            showTooltip(target, entry);
          }
          return false;
        }),
        mouseout: ((view: EditorView, event: Event): boolean => {
          const entryId = entryIdFromEvent(event);
          if (!entryId) {
            return false;
          }
          setHover(view, null);
          hideTooltip();
          return false;
        }),
        click: ((view: EditorView, event: Event): boolean => {
          const target = event.target as Element | null;
          const numEl = target?.closest?.(`.${CITATION_NUMBER_CLASS}`);
          if (!numEl) {
            return false;
          }
          const entryId = numEl.getAttribute('data-entry-id');
          const entry = entryId
            ? findEntry(view, entryId)
            : undefined;
          if (entry) {
            openSubMenu(view, numEl, entry);
          }
          return false;
        }),
      },
    },
  });
}
