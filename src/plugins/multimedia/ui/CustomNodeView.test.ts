/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import type { Node } from '@tiptap/pm/model';
import {
  CustomNodeView,
  onMutation,
  onSelection,
} from './CustomNodeView';
import type { CustomNodeViewBody, ViewRegistry } from './CustomNodeView';

function fakeNode(attrs: Record<string, unknown> = {}, eqResult = true): Node {
  return {
    attrs,
    eq: vi.fn().mockReturnValue(eqResult),
  } as unknown as Node;
}

function createEditorView(selection?: { from: number }) {
  const dom = document.createElement('div');
  document.body.appendChild(dom);
  return {
    dom,
    focused: true,
    state: selection ? { selection } : {},
  };
}

class TestNodeView extends CustomNodeView {
  static createdBodies = 0;

  createDOMElement(): HTMLElement {
    return document.createElement('span');
  }

  createViewBody(): CustomNodeViewBody {
    TestNodeView.createdBodies++;
    return {
      el: document.createElement('span'),
      mounted: vi.fn(),
      update: vi.fn(),
      destroy: vi.fn(),
    };
  }
}

function flushMicrotasks(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe('CustomNodeView', () => {
  beforeEach(() => {
    TestNodeView.createdBodies = 0;
    document.body.innerHTML = '';
  });

  it('mounts a view body, reuses it for unchanged props, and cleans it up', async () => {
    const editorView = createEditorView({ from: 0 });
    const view = new TestNodeView(fakeNode(), editorView, () => 0, []);

    await flushMicrotasks();

    expect(TestNodeView.createdBodies).toBe(1);
    expect(view._viewBody?.mounted).toHaveBeenCalled();
    expect(view.dom.childElementCount).toBe(1);

    view.__renderViewBody();
    expect(view._viewBody?.update).not.toHaveBeenCalled();

    view._selected = true;
    view.selectNode();
    expect(view._viewBody?.update).not.toHaveBeenCalled();

    const body = view._viewBody;
    view.destroy();
    expect(body?.destroy).toHaveBeenCalled();
    expect(view._viewBody).toBeNull();
  });

  it('re-renders when selection, focus, or node equality changes', async () => {
    const editorView = createEditorView({ from: 0 });
    const oldNode = fakeNode({ width: 1 });
    const view = new TestNodeView(oldNode, editorView, () => 0, []);
    await flushMicrotasks();

    view.selectNode();
    expect(view._viewBody?.update).toHaveBeenCalled();
    view.selectNode();
    expect(view._viewBody?.update).toHaveBeenCalledTimes(1);

    view.deselectNode();
    expect(view._viewBody?.update).toHaveBeenCalledTimes(2);
    view.deselectNode();
    expect(view._viewBody?.update).toHaveBeenCalledTimes(2);

    const changedNode = fakeNode({ width: 1 }, false);
    view.update(changedNode, []);
    expect(view.props.node).toBe(changedNode);
  });

  it('compares node attribute identities, keys, values, and node equality', () => {
    const editorView = createEditorView();
    const view = new TestNodeView(fakeNode(), editorView, () => 0, []);
    const eqNode = (attrs: Record<string, unknown>, eq = true) =>
      fakeNode(attrs, eq);

    expect(view._shouldUpdate(eqNode({ a: 1 }), eqNode({ a: 1 }))).toBe(false);
    expect(view._shouldUpdate(eqNode({ a: 1 }), eqNode({ a: 1, b: 2 }))).toBe(true);
    expect(view._shouldUpdate(eqNode({ a: 1 }), eqNode({ a: 2 }))).toBe(true);
    expect(view._shouldUpdate(eqNode({ a: 1 }, false), eqNode({ a: 1 }))).toBe(true);

    const sharedAttrs = { a: 1 };
    expect(view._shouldUpdate(eqNode(sharedAttrs, false), eqNode(sharedAttrs, false))).toBe(true);
    view.destroy();
  });

  it('handles missing selections and editor focus when computing render props', async () => {
    const editorView = createEditorView();
    const view = new TestNodeView(fakeNode(), editorView, () => 0, []);
    await flushMicrotasks();

    expect(view.props.selected).toBe(false);
    expect(view.props.focused).toBe(false);
    view.destroy();
  });

  it('moves connected pending views to mounted in the mutation callback', () => {
    const editorView = createEditorView();
    const pendingView = new TestNodeView(fakeNode(), editorView, () => 0, []);
    const disconnectedView = new TestNodeView(fakeNode(), editorView, () => 0, []);
    const registry: ViewRegistry = {
      mountedViews: new Set([disconnectedView]),
      pendingViews: new Set([pendingView]),
      mutationObserver: undefined,
      selectionObserver: undefined,
    };
    document.body.appendChild(pendingView.dom);
    const observer = { disconnect: vi.fn() };

    onMutation(registry, observer);

    expect(registry.pendingViews.has(pendingView)).toBe(false);
    expect(registry.mountedViews.has(pendingView)).toBe(true);
    expect(registry.mountedViews.has(disconnectedView)).toBe(false);
    pendingView.destroy();
    disconnectedView.destroy();
  });

  it('selects and deselects mounted views from the DOM selection', () => {
    const selectedView = {
      dom: document.createElement('span'),
      selectNode: vi.fn(),
      deselectNode: vi.fn(),
    };
    const observer = { disconnect: vi.fn() };
    const registry = {
      mountedViews: new Set([selectedView]),
    };
    const originalGetSelection = globalThis.getSelection;
    globalThis.getSelection = vi.fn().mockReturnValue({
      containsNode: vi.fn().mockReturnValue(true),
    });

    onSelection(registry, observer);
    expect(selectedView.selectNode).toHaveBeenCalled();

    globalThis.getSelection = vi.fn().mockReturnValue({
      containsNode: vi.fn().mockReturnValue(false),
    });
    onSelection(registry, observer);
    expect(selectedView.deselectNode).toHaveBeenCalled();

    registry.mountedViews.clear();
    onSelection(registry, observer);
    expect(observer.disconnect).toHaveBeenCalled();
    globalThis.getSelection = originalGetSelection;
  });
});
