/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { EditorView } from '@tiptap/pm/view';
import type { Node as PMNode } from '@tiptap/pm/model';
import { AddCitationCommand } from './AddCitationCommand';
import { TextSelection } from '@tiptap/pm/state';
import { CITATION_MARK } from './Constants';
import { defaultCitationText } from './CitationBuilder';
import { Citation, pluginKey } from './Types';
import { findMergeableMarks } from '../overlapping-marks';
import type { CitationEntry } from './CitationMarkSpec';
import { getRegisteredCitation, registerCitation } from './CitationRegistry';
import { CitationRuntime } from './CitationRuntime';

type ViewDescNode = {
  attrs?: {
    objectId?: string;
  };
};

type PmViewDesc = {
  node?: ViewDescNode;
};

type ElementWithPmViewDesc = {
  pmViewDesc?: PmViewDesc;
};

export class CitationFooterView {
  addCitationCommand: AddCitationCommand;
  dom?: globalThis.Node;
  view?: EditorView;
  lastAddedCitation?: string;
  private readonly citationRuntime = new CitationRuntime();

  constructor(view, addCitationCommand: AddCitationCommand) {
    this.view = view;
    this.addCitationCommand = addCitationCommand;
    this.dom = document.createElement('div');
    (this.dom as Element).className = 'custom-view';
    view.dom.parentNode?.insertBefore(this.dom, view.dom.nextSibling);
    this.dom?.addEventListener('click', this.selectNode.bind(this));
  }

  selectNode(e: MouseEvent): void {
    const attrsFrom = (e.target as Element)?.getAttribute('citation-from');
    const editor = document.querySelector('.ltt-editor-frame-body-scroll');
    const element = this.findElementByObjectId(editor, attrsFrom);
    const descNode = (
      element as ElementWithPmViewDesc | undefined
    )?.pmViewDesc?.node;
    this.scrollToSpecificNode(this.view, descNode);
  }

  findElementByObjectId(root: Element, id: string): Element {
    const tags = ['p', 'div.tableWrapper', 'ul'];
    let element: Element;
    for (const tag of tags) {
      const elements: Element[] = Array.from(root?.querySelectorAll(tag) || []);
      const e = elements.find((value) => {
        const elementWithDesc = value as ElementWithPmViewDesc;
        return elementWithDesc?.['pmViewDesc']?.node?.attrs?.objectId === id;
      });

      if (e) {
        element = e;
      }
    };

    return element;
  }

  scrollToNode(view, pos) {
    const transaction = view.state.tr.setSelection(
      TextSelection.create(view.state.doc, pos)
    );
    view.dispatch(transaction.scrollIntoView(true));
  }

  scrollToSpecificNode(view, node) {
    if (!view || !node) {
      return;
    }
    const { doc } = view.state;
    doc.descendants((n, pos) => {
      if (n === node) {
        this.scrollToNode(view, pos);
        return false;
      }
      return true;
    });
  }

  update(view, prevState) {
    if (view.state.doc !== prevState.doc) {
      this.populateCitationsOnLoad(view.state.doc);
    } else if (this.getPluginState(view.state).loaded) {
      this.populateCitationsOnLoad(view.state.doc);
      this.getPluginState(view.state).loaded = false;
    }
  }

  getPluginState(state) {
    return pluginKey.getState(state) as Record<string, unknown>;
  }

  /**
   * Resolves the full citation for a mark entry: session registry first,
   * then an async provider fetch by `referenceId`. Once a fetch resolves the
   * citation is registered and the footer repopulates.
   */
  resolveCitation(entry: CitationEntry): Citation | undefined {
    const cached = getRegisteredCitation(entry.id);
    if (cached) {
      return cached;
    }
    if (
      entry.referenceId &&
      typeof this.citationRuntime.fetchCitationsByRefId === 'function'
    ) {
      Promise.resolve(
        this.citationRuntime.fetchCitationsByRefId(entry.referenceId)
      )
        .then((citation) => {
          if (citation) {
            registerCitation(entry.id, citation);
            if (this.view) {
              this.populateCitationsOnLoad(this.view.state.doc);
            }
          }
        })
        .catch(() => undefined);
    }
    return undefined;
  }

  getObjectId(doc: PMNode, pos: number): string | undefined {
    try {
      const attrs = doc.resolve(pos).parent?.attrs as
        | { objectId?: string }
        | undefined;
      return attrs?.objectId;
    } catch (_e) {
      return undefined;
    }
  }

  populateCitationsOnLoad(doc: PMNode) {
    const citations: {
      citationText: string;
      pos: number;
      refId: string;
      citationId: string;
      objectId: string;
    }[] = [];
    const seen = new Set<string>();
    const builder = this.addCitationCommand?.citationBuilder ?? defaultCitationText;
    for (const markRange of findMergeableMarks<CitationEntry>(
      doc,
      CITATION_MARK
    )) {
      for (const entry of markRange.entries) {
        if (seen.has(entry.id)) {
          continue;
        }
        seen.add(entry.id);
        const citation = this.resolveCitation(entry);
        const citationText = citation ? builder(citation) : '';
        if (citationText) {
          citations.push({
            citationText,
            pos: markRange.from,
            refId: entry.referenceId,
            citationId: entry.id,
            objectId: this.getObjectId(doc, markRange.from),
          });
        }
      }
    }
    citations.sort((a, b) => a.pos - b.pos);
    (this.dom as HTMLElement).innerText = '';
    for (const citation of citations) {
      const content = document.createElement('p');
      content.innerText = citation.citationText;
      content.setAttribute('refID', citation.refId);
      content.setAttribute('citationID', citation.citationId);
      content.setAttribute('citation-from', citation.objectId);
      this.dom.appendChild(content);
    };
    if (citations.length > 0) {
      this.lastAddedCitation = citations.at(-1).citationText;
    }
  }

  destroy() {
    (this.dom as Element).remove();
  }
}
