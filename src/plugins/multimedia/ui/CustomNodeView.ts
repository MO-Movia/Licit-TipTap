/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Node } from '@tiptap/pm/model';
import { Decoration, EditorView, NodeView } from '@tiptap/pm/view';
import { EditorRuntime, EditorVideoRuntime } from '../Types';

import { SelectionObserver } from './SelectionObserver';

export type EditorFocused = EditorView & {
  focused: boolean;
  runtime: EditorRuntime & EditorVideoRuntime;
  readOnly?: boolean;
};
export type NodeViewProps = {
  decorations: Array<Decoration>;
  editorView: EditorFocused;
  getPos: () => number;
  node: Node;
  dom: Element;
  selected: boolean;
  focused: boolean;
};

/**
 * Contract for the plain-DOM view rendered inside a {@link CustomNodeView}'s
 * `dom`. Replaces the React component rendered by the old implementation.
 */
export interface CustomNodeViewBody {
  /** Root element appended to the node view's `dom`. */
  readonly el: HTMLElement;
  /** Called with a fresh props snapshot whenever they change. */
  update?(props: NodeViewProps): void;
  /** Called once after `el` has been inserted into `dom`. */
  mounted?(): void;
  /** Called when the node view is destroyed. */
  destroy?(): void;
}

// Standard className for selected node.
const SELECTED_NODE_CLASS_NAME = 'ProseMirror-selectednode';

/**
 * Per-editor registry of mounted/pending node views plus the observers
 * that track them. Kept in a {@link WeakMap} keyed by `EditorView` so
 * multiple editors on one page don't cross-talk (selection changes in
 * one editor re-render node views in another) and a destroyed editor's
 * state is garbage-collected with the view.
 */
export type ViewRegistry = {
  mountedViews: Set<CustomNodeView>;
  pendingViews: Set<CustomNodeView>;
  mutationObserver: MutationObserver;
  selectionObserver: SelectionObserver;
};

const registries = new WeakMap<EditorView, ViewRegistry>();

/**
 * Returns the {@link ViewRegistry} for `editorView`, creating it (and its
 * observers) on first use.
 * @param editorView - The owning editor view.
 * @returns The registry for that editor.
 */
function getRegistry(editorView: EditorView): ViewRegistry {
  const existing = registries.get(editorView);
  if (existing) {
    return existing;
  }
  const registry: ViewRegistry = {
    mountedViews: new Set(),
    pendingViews: new Set(),
    mutationObserver: new MutationObserver((_mutations, observer) =>
      onMutation(registry, observer)
    ),
    selectionObserver: new SelectionObserver((_entries, observer) =>
      onSelection(registry, observer)
    ),
  };
  registries.set(editorView, registry);
  return registry;
}

/**
 * MutationObserver callback — mounts pending views once their `dom` lands in
 * the document and prunes removed views; disconnects when nothing is left.
 * @param registry - The owning editor's view registry.
 * @param observer - The observing MutationObserver.
 */
export function onMutation(
  registry: ViewRegistry,
  observer: MutationObserver
): void {
  const mountingViews = [];
  for (const view of registry.pendingViews) {
    const el = view.dom;
    if (el.isConnected) {
      registry.pendingViews.delete(view);
      mountingViews.push(view);
      view.__renderViewBody();
    }
  }

  for (const view of registry.mountedViews) {
    const el: Element = view.dom;
    if (!el.isConnected) {
      registry.mountedViews.delete(view);
    }
  }

  for (const view of mountingViews) {
    registry.mountedViews.add(view);
  }

  if (registry.mountedViews.size === 0) {
    observer.disconnect();
  }
}

// Workaround to get in-selection views selected.
// See https://discuss.prosemirror.net/t/copy-selection-issue-with-the-image-node/1673/2;
/**
 * SelectionObserver callback — toggles `ProseMirror-selectednode` on the
 * owning editor's mounted views covered by the current DOM selection.
 * @param registry - The owning editor's view registry.
 * @param observer - The observing SelectionObserver.
 */
export function onSelection(
  registry: ViewRegistry,
  observer: SelectionObserver
): void {
  if (!globalThis.getSelection) {
    console.warn('globalThis.getSelection() is not supported');
    observer.disconnect();
    return;
  }

  const selection = globalThis.getSelection();
  if (!selection?.containsNode) {
    console.warn('selection.containsNode() is not supported');
    observer.disconnect();
    return;
  }

  for (const view of registry.mountedViews) {
    const el = view.dom;
    if (selection.containsNode(el)) {
      view.selectNode();
    } else {
      view.deselectNode();
    }
  }

  if (registry.mountedViews.size === 0) {
    observer.disconnect();
  }
}

// This implements the `NodeView` interface and renders a Node with a plain
// DOM view body (see {@link CustomNodeViewBody}).
// https://prosemirror.net/docs/ref/#view.NodeView
// https://github.com/ProseMirror/prosemirror-view/blob/master/src/viewdesc.js#L429
export class CustomNodeView implements NodeView {
  dom: HTMLElement;
  _onClick: (() => void) | undefined;
  props: NodeViewProps;
  _viewBody: CustomNodeViewBody | null = null;
  _selected: boolean;
  _lastRenderedProps: NodeViewProps | null;
  _registry: ViewRegistry;
  constructor(
    node: Node,
    editorView: EditorFocused,
    getPos: () => number,
    decorations: Array<Decoration>
  ) {
    this.props = {
      decorations,
      editorView,
      getPos,
      node,
      dom: undefined,
      selected: false,
      focused: false,
    };
    // The editor will use this as the node's DOM representation
    const dom = this.createDOMElement();
    this.dom = dom;
    dom.onclick = this._onClick;
    this.props.dom = dom;

    this._lastRenderedProps = null;
    const registry = getRegistry(editorView);
    this._registry = registry;
    registry.pendingViews.add(this);
    if (registry.pendingViews.size === 1) {
      // Observe the editorview's dom insteadof root document so that
      // if multiple instances of editor in a page shouldn't cross-talk
      registry.mutationObserver.observe(/*document*/ editorView.dom, {
        childList: true,
        subtree: true,
      });
      // `selectionchange` only fires on `document`, so listeners must
      // attach to the editor's ownerDocument while the selection is
      // resolved against the editor dom.
      registry.selectionObserver.observe(
        editorView.dom,
        editorView.dom.ownerDocument
      );
    }

    queueMicrotask(() => {
      if (!registry.pendingViews.delete(this)) {
        return;
      }
      this.__renderViewBody();
      registry.mountedViews.add(this);
    });
  }

  update(node: Node, _decorations: Array<Decoration>): boolean {
    const oldNode = this.props.node;
    this.props = {
      ...this.props,
      node,
    };
    // Only re-render if the node actually changed
    if (this._shouldUpdate(oldNode, node)) {
      this.__renderViewBody();
    }
    return true;
  }
  _shouldUpdate(oldNode: Node, newNode: Node): boolean {
    // Check if node attributes changed (this is a shallow comparison)
    // For deep comparison, you might need to compare individual attributes
    const oldAttrs = oldNode?.attrs;
    const newAttrs = newNode?.attrs;
    if (oldAttrs !== newAttrs) {
      // Check if any attribute actually changed
      const oldKeys = Object.keys(oldAttrs);
      const newKeys = Object.keys(newAttrs);
      if (oldKeys?.length !== newKeys?.length) {
        return true;
      }
      for (const key of oldKeys) {
        if (oldAttrs[key] !== newAttrs[key]) {
          return true;
        }
      }
    }
    // Check if it's a different node entirely
    if (!oldNode?.eq?.(newNode)) {
      return true;
    }
    return false;
  }

  stopEvent(): boolean {
    return false;
  }

  // Mark this node as being the selected node.
  selectNode(): void {
    const wasSelected = this._selected;
    this._selected = true;
    this.dom.classList.add(SELECTED_NODE_CLASS_NAME);
    // Only re-render if selection state changed
    if (!wasSelected) {
      this.__renderViewBody();
    }
  }

  // Remove selected node marking from this node.
  deselectNode(): void {
    const wasSelected = this._selected;
    this._selected = false;
    this.dom.classList.remove(SELECTED_NODE_CLASS_NAME);
    // Only re-render if selection state changed
    if (wasSelected) {
      this.__renderViewBody();
    }
  }

  // This should be overwrite by subclass.
  createDOMElement(): HTMLElement {
    // The editor will use this as the node's DOM representation.
    // return document.createElement('span');
    throw new Error('not implemented');
  }

  // This should be overwritten by subclass: it creates the DOM view body
  // rendered inside `this.dom` (the old `renderReactComponent` hook).
  createViewBody(_props: NodeViewProps): CustomNodeViewBody {
    throw new Error('not implemented');
  }

  /**
   * Legacy name kept for callers written against the React-based
   * implementation. Returns the DOM view body; callers own the result.
   */
  renderReactComponent(): CustomNodeViewBody {
    return this.createViewBody(this.props);
  }

  destroy(): void {
    // Called when the node view is removed from the editor or the whole
    // editor is destroyed.
    // sub-class may override this method.
    // When destroying the node view, remove from the set.
    // FIX: This solves the image missing issue.
    this._registry?.pendingViews.delete(this);
    this._registry?.mountedViews.delete(this);
    this.cleanup();
  }

  cleanup(): void {
    this._viewBody?.destroy?.();
    this._viewBody = null;
    this._lastRenderedProps = null;
  }

  __renderViewBody(): void {
    const { editorView, getPos } = this.props;
    let selected = false;
    let focused = false;
    if (editorView?.state?.selection) {
      const { from } = editorView.state.selection;
      const pos = getPos();
      selected = this._selected;
      // logic: if the node is selected, it's focused (if the editor has focus).
      // pos === from is strict check for cursor position, but for NodeSelection
      // the node itself is the selection.
      focused = editorView.focused && (selected || pos === from);
    }
    // Only re-render if props actually changed
    const propsChanged =
      this._lastRenderedProps?.selected !== selected ||
      this._lastRenderedProps?.focused !== focused ||
      !this._lastRenderedProps?.node?.eq?.(this.props.node);
    if (!propsChanged) {
      return; // Skip render if nothing changed
    }
    // Update the props with new selection/focus state
    this.props.selected = selected;
    this.props.focused = focused;
    // The body receives a snapshot so later mutations of `this.props` do not
    // leak into what it last rendered (matching React's props spread).
    const nextProps = { ...this.props };
    if (!this._viewBody) {
      this._viewBody = this.createViewBody(nextProps);
      this.dom.appendChild(this._viewBody.el);
      this._viewBody.mounted?.();
    } else {
      this._viewBody.update?.(nextProps);
    }
    // Store the props we just rendered for comparison next time
    this._lastRenderedProps = {
      ...this.props,
      selected,
      focused,
    };
  }
}
