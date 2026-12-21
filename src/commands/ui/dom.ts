/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

/**
 * Minimal hyperscript-style DOM builder used by the non-React UI layer.
 *
 * `attrs` supports:
 * - `class` / `className` — string class list
 * - `style` — object merged onto `el.style` (camelCase keys) or a cssText string
 * - `dataset` — object merged onto `el.dataset`
 * - `on<Event>` — camelCase event handlers, e.g. `onClick`, `onMouseDown`
 *   (registered via `addEventListener` with the lower-cased type)
 * - anything else — passed to `el.setAttribute` (skipping `null`/`undefined`/
 *   `false`; `true` sets an empty attribute)
 */
export type DomChild = Node | string | number | null | undefined | false;

export type DomAttrs = Record<string, unknown> & {
  class?: string;
  className?: string;
  style?: string | Partial<CSSStyleDeclaration>;
  dataset?: Record<string, string>;
};

const EVENT_ATTR = /^on[A-Z]/;

// Attribute values accept any printable value — intentional stringification.
const toAttrString = (value: unknown): string =>
  // eslint-disable-next-line @typescript-eslint/no-base-to-string
  String(value);

function applyAttrs(el: HTMLElement, attrs: DomAttrs): void {
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) {
      continue;
    }
    if (key === 'class' || key === 'className') {
      el.className = toAttrString(value);
    } else if (key === 'style') {
      if (typeof value === 'string') {
        el.style.cssText = value;
      } else {
        Object.assign(el.style, value);
      }
    } else if (key === 'dataset') {
      Object.assign(el.dataset, value);
    } else if (EVENT_ATTR.test(key) && typeof value === 'function') {
      const type = key.slice(2).toLowerCase();
      el.addEventListener(type, value as EventListener);
    } else if (value === true) {
      el.setAttribute(key, '');
    } else {
      el.setAttribute(key, toAttrString(value));
    }
  }
}

/**
 * Creates an element with attributes and children.
 * @param tag - Tag name, e.g. `'div'`, `'span'`, `'button'`.
 * @param attrs - Attributes/handlers (see {@link DomAttrs}); may be omitted.
 * @param children - Child nodes/strings; arrays are flattened, falsy skipped.
 * @returns The created element.
 */
export function el<T extends keyof HTMLElementTagNameMap>(
  tag: T,
  attrs?: DomAttrs | null,
  ...children: Array<DomChild | DomChild[]>
): HTMLElementTagNameMap[T] {
  const node = document.createElement(tag);
  if (attrs) {
    applyAttrs(node, attrs);
  }
  appendChildren(node, children);
  return node;
}

/**
 * Appends children (strings become text nodes; nested arrays flattened).
 * @param parent - The parent node.
 * @param children - Children to append; `null`/`undefined`/`false` skipped.
 */
export function appendChildren(
  parent: Node,
  children: Array<DomChild | DomChild[]>
): void {
  for (const child of children) {
    if (child === null || child === undefined || child === false) {
      continue;
    }
    if (Array.isArray(child)) {
      appendChildren(parent, child);
    } else if (child instanceof Node) {
      parent.appendChild(child);
    } else {
      parent.appendChild(document.createTextNode(String(child)));
    }
  }
}

/**
 * Replaces all children of `parent` with the given nodes.
 * @param parent - The parent element to clear.
 * @param children - New children.
 */
export function replaceChildren(
  parent: Node,
  ...children: Array<DomChild | DomChild[]>
): void {
  parent.textContent = '';
  appendChildren(parent, children);
}
