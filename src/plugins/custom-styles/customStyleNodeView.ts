/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { DOMSerializer, type DOMOutputSpec, type Node } from '@tiptap/pm/model';
import type { EditorState } from '@tiptap/pm/state';
import type { EditorView, NodeView } from '@tiptap/pm/view';
import {
  isCustomStyleDOMAttribute,
  toCustomStyleDOM,
} from './CustomStyleNodeSpec';

type AttributeMap = Record<string, unknown>;

function schemaSpec(node: Node, state: EditorState): DOMOutputSpec {
  const schemaToDOM = node.type.spec.toDOM as
    | ((node: Node) => DOMOutputSpec)
    | undefined;
  const base = (current: Node): DOMOutputSpec =>
    schemaToDOM?.(current) ?? ['p', {}, 0];
  return toCustomStyleDOM(base, node, state);
}

function specAttributes(spec: DOMOutputSpec): AttributeMap {
  if (!Array.isArray(spec)) {
    return {};
  }
  const attrs = spec[1];
  return attrs && typeof attrs === 'object' && !Array.isArray(attrs)
    ? (attrs as AttributeMap)
    : {};
}

function attributeText(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    typeof value === 'bigint'
  ) {
    return String(value);
  }
  return JSON.stringify(value) ?? '';
}

function setAttribute(dom: HTMLElement, name: string, value: unknown): void {
  const text = attributeText(value);
  if (name === 'style') {
    dom.style.cssText = text;
    return;
  }
  dom.setAttribute(name, text);
}

/**
 * Synchronize the controlled attributes of an existing paragraph element with
 * a freshly resolved output spec. Unknown attributes are preserved so editor
 * runtime classes/decorations are not accidentally stripped; stale attributes
 * owned by custom-style rendering are removed.
 */
function syncDomAttributes(dom: HTMLElement, spec: DOMOutputSpec): void {
  const next = specAttributes(spec);
  const selected = dom.classList.contains('ProseMirror-selectednode');

  for (const name of Array.from(dom.getAttributeNames())) {
    if (
      isCustomStyleDOMAttribute(name) &&
      (next[name] === null || next[name] === undefined)
    ) {
      dom.removeAttribute(name);
    }
  }

  for (const [name, value] of Object.entries(next)) {
    if (value === null || value === undefined) {
      if (isCustomStyleDOMAttribute(name)) {
        dom.removeAttribute(name);
      }
      continue;
    }
    if (dom.getAttribute(name) !== attributeText(value)) {
      setAttribute(dom, name, value);
    }
  }

  if (selected) {
    dom.classList.add('ProseMirror-selectednode');
  }
}

/**
 * Paragraph NodeView owned by the custom-styles plugin. Schema serialization
 * cannot access editor plugin state, so this view resolves the same DOM spec
 * against `view.state` and exposes {@link refresh} for style-list transactions.
 * Content editing still belongs to ProseMirror through `contentDOM`.
 */
export class CustomStyleParagraphNodeView implements NodeView {
  dom: HTMLElement;
  contentDOM?: HTMLElement;
  destroy?(): void;

  private node: Node;
  private readonly view: EditorView;

  constructor(node: Node, view: EditorView) {
    this.node = node;
    this.view = view;
    const spec = schemaSpec(node, view.state);
    const rendered = DOMSerializer.renderSpec(view.dom.ownerDocument, spec);
    this.dom = rendered.dom;
    this.contentDOM = rendered.contentDOM;
  }

  update(node: Node): boolean {
    if (node.type !== this.node.type) {
      return false;
    }
    this.node = node;
    this.refresh();
    return true;
  }

  /** Re-resolve style-derived DOM attrs from current plugin state. */
  refresh(): void {
    syncDomAttributes(this.dom, schemaSpec(this.node, this.view.state));
  }

  ignoreMutation(mutation: MutationRecord): boolean {
    // Attribute mutations are produced by this view itself when style state
    // changes. Content mutations remain ProseMirror-owned.
    if (mutation.type === 'attributes') {
      return true;
    }
    return this.contentDOM
      ? !this.contentDOM.contains(mutation.target)
      : true;
  }
}

/**
 * Create a paragraph node view and register it with the owning plugin instance.
 *
 * @param registry The plugin-instance registry updated when the view destroys.
 * @returns A ProseMirror nodeView factory.
 */
export function createCustomStyleParagraphNodeViewFactory(
  registry: Set<CustomStyleParagraphNodeView>
): (node: Node, view: EditorView) => CustomStyleParagraphNodeView {
  return (node: Node, view: EditorView) => {
    const nodeView = new CustomStyleParagraphNodeView(node, view);
    registry.add(nodeView);
    const destroy = nodeView.destroy?.bind(nodeView);
    nodeView.destroy = (): void => {
      registry.delete(nodeView);
      destroy?.();
    };
    return nodeView;
  };
}
