/**
 * @license MIT
 * @copyright Copyright 2025 Modus Operandi Inc. All Rights Reserved.
 */

import { EditorView } from '@tiptap/pm/view';
import { AddCitationCommand } from './AddCitationCommand';
import { CitationFooterView } from './CitationFooterView';
import { EditorState, Transaction } from '@tiptap/pm/state';
import { Node as ProseMirrorNode, Schema } from '@tiptap/pm/model';
import { schema as baseSchema } from 'prosemirror-test-builder';
import { pluginKey } from './Types';
import { CitationMarkSpec } from './CitationMarkSpec';
import { CITATION_MARK } from './Constants';
import { clearCitationRegistry, registerCitation } from './CitationRegistry';
import type { Citation } from './Types';

import type { Mock } from 'vitest';
const testSchema = new Schema({
  nodes: baseSchema.spec.nodes,
  marks: baseSchema.spec.marks.addToEnd(CITATION_MARK, CitationMarkSpec),
});

const citation: Citation = {
  referenceId: 'REF-1001',
  author: 'Jerry Rodgers',
  documentTitle: 'Second document title',
};

function buildCitedDoc() {
  const mark = testSchema.marks[CITATION_MARK].create({
    entries: [{ id: 'e1', referenceId: 'REF-1001' }],
  });
  return testSchema.node('doc', null, [
    testSchema.node('paragraph', null, [testSchema.text('cited text', [mark])]),
  ]);
}

describe('CitationFooterView', () => {
  let view: EditorView;
  let addCitationCommand: AddCitationCommand;
  let footerView: CitationFooterView;
  beforeEach(() => {
    view = {
      dom: document.createElement('div'),
      state: {
        doc: {
          nodeAt: vi.fn(() => ({ attrs: { objectId: 'mockObjectId' } })),
          descendants: vi.fn(),
        } as unknown as ProseMirrorNode,
        tr: {
          setSelection: vi.fn(() => view.state.tr),
        } as unknown as Transaction,
        selection: {
          $from: { before: vi.fn().mockReturnValue(1) },
        } as unknown as EditorState,
      },
      dispatch: vi.fn(),
    } as unknown as EditorView;

    addCitationCommand = {
      citationText: 'Mock Citation',
      citation: {
        referenceId: 'REF-1001',
      },
    } as AddCitationCommand;

    footerView = new CitationFooterView(view, addCitationCommand);
  });

  afterEach(() => {
    vi.clearAllMocks();
    clearCitationRegistry();
  });

  it('should initialize with the correct DOM structure', () => {
    expect(footerView.dom).toBeTruthy();
    expect((footerView.dom as Element).className).toBe('custom-view');
  });

  it('should destroy the view and remove the DOM element', () => {
    footerView.destroy();
    expect(footerView.dom?.parentNode).toBeNull();
  });
  it('should not call scrollToNode when the node is not found', () => {
    const scrollToNodeSpy = vi.spyOn(footerView, 'scrollToNode');
    (view.state.doc.descendants as Mock).mockImplementation(() => true);
    footerView.scrollToSpecificNode(view, undefined);
    expect(scrollToNodeSpy).not.toHaveBeenCalled();
  });
  it('should return undefined if no matching object ID is found', () => {
    const root = document.createElement('div');
    root.innerHTML = `
      <div>
        <p objectid="mockObjectId1"></p>
        <div class="tableWrapper" pmviewdesc='{"node": {"attrs": {"objectId": "mockObjectId2"}}}'></div>
        <ul>
          <li objectid="mockObjectId3"></li>
        </ul>
      </div>
    `;
    vi.spyOn(JSON, 'parse').mockImplementation((value) => {
      return JSON.parse(value) as unknown;
    });
    const foundElement = footerView.findElementByObjectId(
      root,
      'nonExistentObjectId'
    );
    expect(foundElement).toBeUndefined();
  });
  it('should handle selectNode', () => {
    const spy = vi.spyOn(footerView, 'findElementByObjectId');
    const e = { currentTarget: {} } as unknown as MouseEvent;
    footerView.selectNode(e);
    expect(spy).toHaveBeenCalled();
  });
  it('should handle selectNode when e?.currentTarget is null', () => {
    const spy = vi.spyOn(footerView, 'scrollToSpecificNode');
    footerView.dom = undefined;
    const e = { currentTarget: null } as unknown as MouseEvent;
    footerView.selectNode(e);
    expect(spy).toHaveBeenCalled();
  });
  it('should return plugin state from the editor state using pluginKey', () => {
    const mockPluginState = { some: 'value' };
    const mockEditorState = {};
    const spy = vi
      .spyOn(pluginKey, 'getState')
      .mockReturnValue(mockPluginState);

    const result = footerView.getPluginState(mockEditorState);
    expect(result).toBe(mockPluginState);
    expect(spy).toHaveBeenCalledWith(mockEditorState);
  });
  it('should return the matching element when found in the first tag type', () => {
    const root = document.createElement('div');
    const matchingElement = document.createElement('p');
    (matchingElement as unknown as Record<string, unknown>).pmViewDesc = {
      node: {
        attrs: {
          objectId: 'match123',
        },
      },
    };
    root.appendChild(matchingElement);

    const result = footerView.findElementByObjectId(root, 'match123');
    expect(result).toBe(matchingElement);
  });
  it('should list registered citations for citation mark entries', () => {
    registerCitation('e1', citation);
    footerView.populateCitationsOnLoad(buildCitedDoc());
    const paragraphs = (footerView.dom as HTMLElement).querySelectorAll('p');
    expect(paragraphs.length).toBe(1);
    expect(paragraphs[0].innerText).toContain('Jerry Rodgers');
    expect(paragraphs[0].getAttribute('refID')).toBe('REF-1001');
    expect(paragraphs[0].getAttribute('citationID')).toBe('e1');
    expect(footerView.lastAddedCitation).toContain('Jerry Rodgers');
  });
  it('should skip entries with no resolvable citation text', () => {
    // 'e1' is not registered and no citation server is configured.
    footerView.populateCitationsOnLoad(buildCitedDoc());
    expect((footerView.dom as HTMLElement).innerText).toBe('');
  });
  it('should not throw if destroy is called multiple times', () => {
    footerView.destroy();
    expect(() => footerView.destroy()).not.toThrow();
  });
  it('should not call populateCitationsOnLoad if no changes and plugin state not loaded', () => {
    const populateSpy = vi.spyOn(footerView, 'populateCitationsOnLoad');
    vi.spyOn(footerView, 'getPluginState').mockReturnValue({ loaded: false });

    const mockDoc = {
      descendants: vi.fn(),
    };

    footerView.update({ state: { doc: mockDoc } }, { doc: mockDoc });

    expect(populateSpy).not.toHaveBeenCalled();
  });
  it('should return undefined if pluginKey returns undefined', () => {
    vi.spyOn(pluginKey, 'getState').mockReturnValue(undefined);
    const result = footerView.getPluginState({});
    expect(result).toBeUndefined();
  });
  it('selectNode does not throw when the matched element lacks pmViewDesc', () => {
    const p = document.createElement('p');
    p.setAttribute('citation-from', 'missing');
    const event = new MouseEvent('click');
    Object.defineProperty(event, 'target', { value: p });
    vi.spyOn(footerView, 'findElementByObjectId').mockReturnValue(
      document.createElement('p')
    );
    const scrollSpy = vi.spyOn(footerView, 'scrollToSpecificNode');
    expect(() => footerView.selectNode(event)).not.toThrow();
    expect(scrollSpy).toHaveBeenCalledWith(view, undefined);
  });
});
