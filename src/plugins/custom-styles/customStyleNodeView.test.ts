/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import type { Node } from '@tiptap/pm/model';
import type { EditorView } from '@tiptap/pm/view';
import {
  CustomStyleParagraphNodeView,
  createCustomStyleParagraphNodeViewFactory,
} from './customStyleNodeView';
import {
  isCustomStyleDOMAttribute,
  toCustomStyleDOM,
} from './CustomStyleNodeSpec';

vi.mock('./CustomStyleNodeSpec', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./CustomStyleNodeSpec')>();
  return {
    ...actual,
    isCustomStyleDOMAttribute: vi.fn(),
    toCustomStyleDOM: vi.fn(),
  };
});

function makeNode(typeName = 'paragraph', specToDOM?): Node {
  return {
    type: {
      name: typeName,
      spec: specToDOM === undefined ? {} : { toDOM: specToDOM },
    },
  } as unknown as Node;
}

function makeView(spec): EditorView {
  const host = document.createElement('div');
  document.body.appendChild(host);
  return {
    dom: host,
    state: { outputSpec: spec },
  } as unknown as EditorView;
}

function makeViewAndNode(spec, node = makeNode()) {
  vi.mocked(toCustomStyleDOM).mockImplementation((base, _node, state) => {
    const outputSpec = (state as { outputSpec?: unknown })?.outputSpec;
    return outputSpec ?? base(_node);
  });
  const view = makeView(spec);
  return { node, view, nodeView: new CustomStyleParagraphNodeView(node, view) };
}

describe('CustomStyleParagraphNodeView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.body.innerHTML = '';
    vi.mocked(isCustomStyleDOMAttribute).mockImplementation(
      (name: string) => name.startsWith('data-cs-')
    );
  });

  it('renders schema and fallback specs through the custom-style serializer', () => {
    const schemaDom = vi.fn().mockReturnValue(['p', { class: 'schema' }, 0]);
    const explicit = makeViewAndNode(
      ['p', { class: 'custom' }, 0],
      makeNode('paragraph', schemaDom)
    );
    expect(explicit.nodeView.dom.className).toBe('custom');
    expect(explicit.nodeView.contentDOM).toBeInstanceOf(HTMLElement);

    const fallbackNode = makeNode();
    const fallback = makeViewAndNode(undefined, fallbackNode);
    expect(fallback.nodeView.dom.tagName).toBe('P');
  });

  it('syncs controlled attributes without removing unknown editor attributes', () => {
    const { nodeView } = makeViewAndNode(['p', {}, 0]);
    nodeView.dom.setAttribute('data-cs-stale', 'remove');
    nodeView.dom.setAttribute('data-editor-keep', 'keep');
    nodeView.dom.classList.add('ProseMirror-selectednode');

    vi.mocked(toCustomStyleDOM).mockReturnValue([
      'p',
      {
        class: 'next',
        'data-cs-number': 12,
        'data-cs-enabled': true,
        'data-cs-bigint': BigInt(4),
        'data-cs-object': { nested: true },
        'data-cs-null': null,
        'data-editor-null': null,
        style: 'margin-left: 10px',
      },
      0,
    ]);
    nodeView.refresh();

    expect(nodeView.dom.getAttribute('data-cs-stale')).toBeNull();
    expect(nodeView.dom.getAttribute('data-editor-keep')).toBe('keep');
    expect(nodeView.dom.getAttribute('data-cs-number')).toBe('12');
    expect(nodeView.dom.getAttribute('data-cs-enabled')).toBe('true');
    expect(nodeView.dom.getAttribute('data-cs-bigint')).toBe('4');
    expect(nodeView.dom.getAttribute('data-cs-object')).toBe('{"nested":true}');
    expect(nodeView.dom.getAttribute('data-cs-null')).toBeNull();
    expect(nodeView.dom.getAttribute('data-editor-null')).toBeNull();
    expect(nodeView.dom.style.marginLeft).toBe('10px');
    expect(nodeView.dom.classList.contains('ProseMirror-selectednode')).toBe(true);
  });

  it('tolerates non-array and malformed specs when synchronizing attrs', () => {
    const { nodeView } = makeViewAndNode(['p', {}, 0]);
    nodeView.dom.setAttribute('data-cs-stale', 'remove');

    vi.mocked(toCustomStyleDOM).mockReturnValue('not-an-array');
    expect(() => nodeView.refresh()).not.toThrow();
    expect(nodeView.dom.getAttribute('data-cs-stale')).toBeNull();

    vi.mocked(toCustomStyleDOM).mockReturnValue(['p', ['not attrs'], 0]);
    expect(() => nodeView.refresh()).not.toThrow();
  });

  it('accepts updates for the same node type and rejects other node types', () => {
    const paragraphNode = makeNode('paragraph');
    const headingNode = makeNode('heading');
    const { nodeView } = makeViewAndNode(['p', {}, 0], paragraphNode);
    const refresh = vi.spyOn(nodeView, 'refresh');

    expect(nodeView.update(headingNode)).toBe(false);
    expect(nodeView.update(paragraphNode)).toBe(true);
    expect(refresh).toHaveBeenCalled();
  });

  it('ignores attribute mutations and delegates content mutation ownership', () => {
    const { nodeView } = makeViewAndNode(['p', {}, 0]);
    const inside = document.createElement('span');
    const outside = document.createElement('span');
    nodeView.contentDOM?.appendChild(inside);

    expect(nodeView.ignoreMutation({ type: 'attributes', target: inside } as MutationRecord)).toBe(true);
    expect(nodeView.ignoreMutation({ type: 'childList', target: inside } as MutationRecord)).toBe(false);
    expect(nodeView.ignoreMutation({ type: 'childList', target: outside } as MutationRecord)).toBe(true);

    nodeView.contentDOM = undefined;
    expect(nodeView.ignoreMutation({ type: 'childList', target: inside } as MutationRecord)).toBe(true);
  });

  it('registers factory-created views and unregisters them on destroy', () => {
    const registry = new Set<CustomStyleParagraphNodeView>();
    const factory = createCustomStyleParagraphNodeViewFactory(registry);
    const node = makeNode();
    const view = makeView(['p', {}, 0]);
    vi.mocked(toCustomStyleDOM).mockImplementation((base, currentNode) =>
      base(currentNode)
    );
    const nodeView = factory(node, view);

    expect(registry.has(nodeView)).toBe(true);
    nodeView.destroy();
    expect(registry.has(nodeView)).toBe(false);
  });
});
