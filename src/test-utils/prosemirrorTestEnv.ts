/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

/**
 * Shared ProseMirror test environment.
 *
 * Drop-in replacement for the prosemirror test helpers this repository
 * used to rely on. Those helpers build documents, states and views
 * with the `@remirror/pm` copy of the `prosemirror-*` packages, which is a
 * different module instance than the `@tiptap/pm` copy used by the source
 * code under test. That mismatch caused `instanceof`, `Fragment.from` and
 * plugin-key failures in tests. Everything exported here is built on top
 * of `@tiptap/pm`, so the produced objects are compatible with the code
 * they exercise.
 */

import { DOMSerializer, Node as PMNode, Schema } from '@tiptap/pm/model';
import type { MarkSpec, MarkType, NodeSpec, NodeType } from '@tiptap/pm/model';
import {
  AllSelection,
  EditorState,
  NodeSelection,
  TextSelection,
} from '@tiptap/pm/state';
import type { Command, Plugin, Selection } from '@tiptap/pm/state';
import { GapCursor } from '@tiptap/pm/gapcursor';
import { cellAround, CellSelection } from '@tiptap/pm/tables';
import { EditorView } from '@tiptap/pm/view';
import type { DirectEditorProps } from '@tiptap/pm/view';
import { inputRules } from '@tiptap/pm/inputrules';
import type { InputRule } from '@tiptap/pm/inputrules';

type Attrs = Record<string, unknown>;
type TagMap = Record<string, number>;

/**
 * A prosemirror node produced by the builders below. When `<tag>` markers
 * were present in the string arguments, `tag` maps each marker name to the
 * resolved document position.
 */
export type TaggedNode = PMNode & { tag?: TagMap };

/**
 * The result of calling a mark builder - a flat list of nodes plus any
 * collected position markers.
 */
export interface MarkBuildResult {
  flat: PMNode[];
  tag: TagMap;
}

type BuilderArg = string | PMNode | MarkBuildResult | Attrs;

/**
 * Builder function for a node type.
 */
export type NodeBuilder = ((...args: BuilderArg[]) => TaggedNode) & {
  flat?: PMNode[];
};

/**
 * Builder function for a mark type.
 */
export type MarkBuilder = (...args: BuilderArg[]) => MarkBuildResult;

/**
 * Map of builder names to builder functions, plus the schema they build
 * against (mirrors `prosemirror-test-builder`'s `builders` result).
 */
export interface BuilderMap {
  schema: Schema;
  [name: string]: Schema | NodeBuilder | MarkBuilder;
}

const noTag: TagMap = Object.create(null) as TagMap;

function isMarkBuildResult(value: unknown): value is MarkBuildResult {
  return (
    typeof value === 'object' &&
    value !== null &&
    Array.isArray((value as MarkBuildResult).flat)
  );
}

function flatten(
  testSchema: Schema,
  children: BuilderArg[],
  f: (node: PMNode) => PMNode
): { nodes: PMNode[]; tag: TagMap } {
  const result: PMNode[] = [];
  let pos = 0;
  let tag = noTag;
  for (const child of children) {
    if (typeof child === 'string') {
      const re = /<(\w+)>/g;
      let m: RegExpExecArray | null;
      let at = 0;
      let out = '';
      while ((m = re.exec(child))) {
        out += child.slice(at, m.index);
        pos += m.index - at;
        at = m.index + m[0].length;
        if (tag === noTag) {
          tag = Object.create(null) as TagMap;
        }
        tag[m[1]] = pos;
      }
      out += child.slice(at);
      pos += child.length - at;
      if (out) {
        result.push(f(testSchema.text(out)));
      }
    } else if (isMarkBuildResult(child) || child instanceof PMNode) {
      const tagged = child as TaggedNode | MarkBuildResult;
      const childTag = (tagged as TaggedNode).tag;
      const flat = (tagged as MarkBuildResult).flat;
      const isFlat = Array.isArray(flat);
      const isText = (tagged as PMNode).isText === true;
      if (childTag && childTag !== noTag) {
        if (tag === noTag) {
          tag = Object.create(null) as TagMap;
        }
        for (const id in childTag) {
          tag[id] = childTag[id] + (isFlat || isText ? 0 : 1) + pos;
        }
      }
      if (isFlat) {
        for (const flatNode of flat) {
          const node = f(flatNode);
          pos += node.nodeSize;
          result.push(node);
        }
      } else {
        const node = f(tagged as PMNode);
        pos += node.nodeSize;
        result.push(node);
      }
    }
  }
  return { nodes: result, tag };
}

function takeAttrs(attrs: Attrs | null, args: BuilderArg[]): Attrs | null {
  const a0 = args[0];
  if (
    args.length === 0 ||
    (a0 !== null &&
      a0 !== undefined &&
      (typeof a0 === 'string' || a0 instanceof PMNode || isMarkBuildResult(a0)))
  ) {
    return attrs;
  }
  args.shift();
  if (!attrs) {
    return (a0 as Attrs) ?? null;
  }
  if (!a0) {
    return attrs;
  }
  return { ...attrs, ...(a0 as Attrs) };
}

function block(type: NodeType, attrs: Attrs | null = null): NodeBuilder {
  const result = ((...args: BuilderArg[]): TaggedNode => {
    const myAttrs = takeAttrs(attrs, args);
    const { nodes, tag } = flatten(type.schema, args, (n) => n);
    const node = type.create(myAttrs, nodes) as TaggedNode;
    if (tag !== noTag) {
      node.tag = tag;
    }
    return node;
  }) as NodeBuilder;
  if (type.isLeaf) {
    try {
      result.flat = [type.create(attrs)];
    } catch {
      // Some leaf nodes (e.g. image) require attrs; ignore failures.
    }
  }
  return result;
}

function mark(type: MarkType, attrs?: Attrs): MarkBuilder {
  return (...args: BuilderArg[]): MarkBuildResult => {
    const mk = type.create(takeAttrs(attrs ?? null, args));
    const { nodes, tag } = flatten(type.schema, args, (n) => {
      const newMarks = mk.addToSet(n.marks);
      return newMarks.length > n.marks.length ? n.mark(newMarks) : n;
    });
    return { flat: nodes, tag };
  };
}

/**
 * Create node/mark builder functions for the given schema. Mirrors the
 * `builders` export of `prosemirror-test-builder`, including support for
 * `<tag>` position markers inside string arguments (e.g. `<cursor>`).
 *
 * @param testSchema - the schema the builders should create nodes against
 * @param names - optional extra builders mapping a name to a node or mark
 *   type plus default attributes
 * @returns a map of builder names to builder functions, plus `schema`
 */
export function builders(
  testSchema: Schema,
  names?: Record<string, Attrs>
): BuilderMap {
  const result: BuilderMap = { schema: testSchema };
  for (const name in testSchema.nodes) {
    result[name] = block(testSchema.nodes[name], {});
  }
  for (const name in testSchema.marks) {
    result[name] = mark(testSchema.marks[name], {});
  }
  if (names) {
    for (const name in names) {
      const value = names[name];
      const typeName =
        (value.nodeType as string) || (value.markType as string) || name;
      const nodeType = testSchema.nodes[typeName];
      const markType = testSchema.marks[typeName];
      if (nodeType) {
        result[name] = block(nodeType, value);
      } else if (markType) {
        result[name] = mark(markType, value);
      }
    }
  }
  return result;
}

const nodeSpecs: Record<string, NodeSpec> = {
  doc: { content: 'block+' },
  orderedList: {
    content: 'listItem+',
    group: 'block',
    attrs: { order: { default: 1 } },
    parseDOM: [
      {
        tag: 'ol',
        getAttrs: (dom) => ({
          order: dom.hasAttribute('start')
            ? Number(dom.getAttribute('start'))
            : 1,
        }),
      },
    ],
    toDOM: (node) =>
      node.attrs.order === 1
        ? ['ol', 0]
        : ['ol', { start: node.attrs.order }, 0],
  },
  bulletList: {
    content: 'listItem+',
    group: 'block',
    parseDOM: [{ tag: 'ul' }],
    toDOM: () => ['ul', 0],
  },
  listItem: {
    content: 'paragraph block*',
    defining: true,
    parseDOM: [{ tag: 'li' }],
    toDOM: () => ['li', 0],
  },
  paragraph: {
    content: 'inline*',
    group: 'block',
    parseDOM: [{ tag: 'p' }],
    toDOM: () => ['p', 0],
  },
  text: { group: 'inline' },
  horizontalRule: {
    group: 'block',
    parseDOM: [{ tag: 'hr' }],
    toDOM: () => ['hr'],
  },
  atomInline: {
    inline: true,
    group: 'inline',
    atom: true,
    selectable: true,
    parseDOM: [{ tag: 'span[data-node-type="atomInline"]' }],
    toDOM: () => ['span', { 'data-node-type': 'atomInline' }],
  },
  atomBlock: {
    inline: false,
    group: 'block',
    atom: true,
    selectable: true,
    parseDOM: [{ tag: 'div[data-node-type="atomBlock"]' }],
    toDOM: () => ['div', { 'data-node-type': 'atomBlock' }],
  },
  atomContainer: {
    inline: false,
    group: 'block',
    content: 'atomBlock+',
    parseDOM: [{ tag: 'div[data-node-type="atomBlockContainer"]' }],
    toDOM: () => ['div', { 'data-node-type': 'atomBlockContainer' }],
  },
  containerWithRestrictedContent: {
    inline: false,
    group: 'block',
    content: 'paragraph+',
    parseDOM: [{ tag: 'div[data-node-type="containerWithRestrictedContent"]' }],
    toDOM: () => [
      'div',
      { 'data-node-type': 'containerWithRestrictedContent' },
    ],
  },
  table: {
    content: 'table_row+',
    tableRole: 'table',
    isolating: true,
    group: 'block',
    parseDOM: [{ tag: 'table' }],
    toDOM: () => ['table', ['tbody', 0]],
  },
  table_row: {
    content: '(table_cell | table_header)*',
    tableRole: 'row',
    parseDOM: [{ tag: 'tr' }],
    toDOM: () => ['tr', 0],
  },
  table_cell: {
    content: 'block+',
    tableRole: 'cell',
    isolating: true,
    attrs: {
      colspan: { default: 1 },
      rowspan: { default: 1 },
      colwidth: { default: null },
      pretty: { default: true },
      ugly: { default: false },
    },
    parseDOM: [{ tag: 'td' }],
    toDOM: () => ['td', 0],
  },
  table_header: {
    content: 'block+',
    tableRole: 'header_cell',
    isolating: true,
    attrs: {
      colspan: { default: 1 },
      rowspan: { default: 1 },
      colwidth: { default: null },
      pretty: { default: true },
      ugly: { default: false },
    },
    parseDOM: [{ tag: 'th' }],
    toDOM: () => ['th', 0],
  },
  blockquote: {
    content: 'block+',
    group: 'block',
    defining: true,
    parseDOM: [{ tag: 'blockquote' }],
    toDOM: () => ['blockquote', 0],
  },
  heading: {
    attrs: { level: { default: 1 } },
    content: 'inline*',
    group: 'block',
    defining: true,
    parseDOM: [
      { tag: 'h1', attrs: { level: 1 } },
      { tag: 'h2', attrs: { level: 2 } },
      { tag: 'h3', attrs: { level: 3 } },
      { tag: 'h4', attrs: { level: 4 } },
      { tag: 'h5', attrs: { level: 5 } },
      { tag: 'h6', attrs: { level: 6 } },
    ],
    toDOM: (node) => [`h${node.attrs.level}`, 0],
  },
  code_block: {
    content: 'text*',
    marks: '',
    group: 'block',
    code: true,
    defining: true,
    parseDOM: [{ tag: 'pre', preserveWhitespace: 'full' }],
    toDOM: () => ['pre', ['code', 0]],
  },
  hard_break: {
    inline: true,
    group: 'inline',
    selectable: false,
    parseDOM: [{ tag: 'br' }],
    toDOM: () => ['br'],
  },
  image: {
    inline: true,
    attrs: {
      src: {},
      alt: { default: null },
      title: { default: null },
    },
    group: 'inline',
    draggable: true,
    parseDOM: [{ tag: 'img[src]' }],
    toDOM: (node) => ['img', node.attrs],
  },
};

const markSpecs: Record<string, MarkSpec> = {
  link: {
    attrs: { href: {}, title: { default: null } },
    inclusive: false,
    parseDOM: [{ tag: 'a[href]' }],
    toDOM: (mk) => ['a', { href: mk.attrs.href, title: mk.attrs.title }, 0],
  },
  em: {
    parseDOM: [{ tag: 'i' }, { tag: 'em' }],
    toDOM: () => ['em', 0],
  },
  strong: {
    parseDOM: [{ tag: 'strong' }, { tag: 'b' }],
    toDOM: () => ['strong', 0],
  },
  code: {
    parseDOM: [{ tag: 'code' }],
    toDOM: () => ['code', 0],
  },
  strike: {
    parseDOM: [{ tag: 's' }, { tag: 'del' }, { tag: 'strike' }],
    toDOM: () => ['s', 0],
  },
};

/**
 * Default test schema - a drop-in replacement for the `schema` export of
 * the previous prosemirror test helpers, instantiated with the
 * `@tiptap/pm` copy of `prosemirror-model`.
 */
export const schema = new Schema({ nodes: nodeSpecs, marks: markSpecs });

const built = builders(schema, {
  doc: { nodeType: 'doc' },
  p: { nodeType: 'paragraph' },
  text: { nodeType: 'text' },
  atomInline: { nodeType: 'atomInline' },
  atomBlock: { nodeType: 'atomBlock' },
  atomContainer: { nodeType: 'atomContainer' },
  li: { nodeType: 'listItem' },
  ul: { nodeType: 'bulletList' },
  ol: { nodeType: 'orderedList' },
  table: { nodeType: 'table' },
  tr: { nodeType: 'table_row' },
  td: { nodeType: 'table_cell' },
  th: { nodeType: 'table_cell' },
  blockquote: { nodeType: 'blockquote' },
  h1: { nodeType: 'heading', level: 1 },
  h2: { nodeType: 'heading', level: 2 },
  h3: { nodeType: 'heading', level: 3 },
  h4: { nodeType: 'heading', level: 4 },
  h5: { nodeType: 'heading', level: 5 },
  h6: { nodeType: 'heading', level: 6 },
  a: { markType: 'link', href: 'foo' },
  strong: { markType: 'strong' },
  em: { markType: 'em' },
  code: { markType: 'code' },
});

function nodeBuilder(name: string): NodeBuilder {
  return built[name] as NodeBuilder;
}

function markBuilder(name: string): MarkBuilder {
  return built[name] as MarkBuilder;
}

export const doc = nodeBuilder('doc');
export const p = nodeBuilder('p');
export const paragraph = nodeBuilder('paragraph');
export const text = nodeBuilder('text');
export const table = nodeBuilder('table');
export const tr = nodeBuilder('tr');
export const td = nodeBuilder('td');
export const th = nodeBuilder('th');
export const tableRow = nodeBuilder('table_row');
export const tableCell = nodeBuilder('table_cell');
export const tableHeaderCell = nodeBuilder('table_header');
export const li = nodeBuilder('li');
export const ul = nodeBuilder('ul');
export const ol = nodeBuilder('ol');
export const listItem = nodeBuilder('listItem');
export const bulletList = nodeBuilder('bulletList');
export const orderedList = nodeBuilder('orderedList');
export const blockquote = nodeBuilder('blockquote');
export const heading = nodeBuilder('heading');
export const h1 = nodeBuilder('h1');
export const h2 = nodeBuilder('h2');
export const h3 = nodeBuilder('h3');
export const h4 = nodeBuilder('h4');
export const h5 = nodeBuilder('h5');
export const h6 = nodeBuilder('h6');
export const image = nodeBuilder('image');
export const img = nodeBuilder('image');
export const codeBlock = nodeBuilder('code_block');
export const pre = nodeBuilder('code_block');
export const horizontalRule = nodeBuilder('horizontalRule');
export const hr = nodeBuilder('horizontalRule');
export const hardBreak = nodeBuilder('hard_break');
export const br = nodeBuilder('hard_break');
export const atomInline = nodeBuilder('atomInline');
export const atomBlock = nodeBuilder('atomBlock');
export const atomContainer = nodeBuilder('atomContainer');
export const containerWithRestrictedContent = nodeBuilder(
  'containerWithRestrictedContent'
);
export const em = markBuilder('em');
export const strong = markBuilder('strong');
export const a = markBuilder('a');
export const link = markBuilder('link');
export const code = markBuilder('code');
export const tdEmpty = td(p());
export const thEmpty = th(p());
export const tdCursor = td(p('<cursor>'));
export const thCursor = th(p('<cursor>'));

function isNumber(value: unknown): value is number {
  return typeof value === 'number';
}

function createTextSelection(
  taggedDoc: PMNode,
  start: number,
  end: number | undefined
): Selection {
  const $start = taggedDoc.resolve(start);
  const $end =
    end !== undefined && start <= end
      ? taggedDoc.resolve(end)
      : taggedDoc.resolve($start.end());
  return TextSelection.between($start, $end);
}

function initSelection(taggedDoc: PMNode): Selection | undefined {
  const tag = (taggedDoc as TaggedNode).tag ?? {};
  const { cursor, node, start, end, anchor, head, all, gap } = tag;
  if (isNumber(all)) {
    return new AllSelection(taggedDoc);
  }
  if (isNumber(node)) {
    return NodeSelection.create(taggedDoc, taggedDoc.resolve(node).before());
  }
  if (isNumber(cursor)) {
    return TextSelection.near(taggedDoc.resolve(cursor));
  }
  if (isNumber(gap)) {
    return new GapCursor(taggedDoc.resolve(gap));
  }
  if (isNumber(anchor) && isNumber(head)) {
    return TextSelection.between(
      taggedDoc.resolve(anchor),
      taggedDoc.resolve(head)
    );
  }
  if (isNumber(start)) {
    return createTextSelection(taggedDoc, start, end);
  }
  if (isNumber(anchor)) {
    const $anchor = cellAround(taggedDoc.resolve(anchor));
    if ($anchor) {
      const $head = isNumber(head) ? cellAround(taggedDoc.resolve(head)) : null;
      return new CellSelection($anchor, $head ?? undefined);
    }
  }
  return undefined;
}

/**
 * Create an `EditorState` from a (possibly tagged) document and a set of
 * plugins. Equivalent to the previous helpers' `createState`.
 *
 * @param taggedDocument - document node, optionally carrying `<tag>`
 *   position markers
 * @param plugins - prosemirror plugins to add to the state
 * @returns the created editor state
 */
export function createState(
  taggedDocument: PMNode,
  plugins: Plugin[] = []
): EditorState {
  return EditorState.create({
    doc: taggedDocument,
    selection: initSelection(taggedDocument),
    schema: taggedDocument.type.schema,
    plugins,
  });
}

/**
 * Editor view type used by tests, mirroring the previous helpers'
 * `TestEditorView`.
 */
export type TestEditorView = EditorView;

/**
 * Properties handed to `TestEditor.callback` functions.
 */
export interface TestEditorCallbackProps {
  start: number;
  end: number;
  state: EditorState;
  view: EditorView;
  schema: Schema;
  selection: Selection;
  doc: PMNode;
}

function dispatchKeyEvent(
  view: EditorView,
  type: string,
  init: KeyboardEventInit
): void {
  const event = new KeyboardEvent(type, {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  view.dom.dispatchEvent(event);
}

/**
 * Chainable test editor - a replacement for the previous helpers'
 * `ProsemirrorTestChain`, backed by a real `EditorView` built on the
 * `@tiptap/pm` prosemirror packages.
 */
export class TestEditor {
  /**
   * Wrap an existing editor view in a `TestEditor`.
   *
   * @param view - the view to wrap
   * @returns a new `TestEditor`
   */
  static of(view: EditorView): TestEditor {
    return new TestEditor(view);
  }

  /** The prosemirror view. */
  readonly view: EditorView;

  constructor(view: EditorView) {
    this.view = view;
  }

  /** The current document node. */
  get doc(): PMNode {
    return this.state.doc;
  }

  /** The prosemirror schema. */
  get schema(): Schema {
    return this.state.schema;
  }

  /** The current editor state. */
  get state(): EditorState {
    return this.view.state;
  }

  /** The current selection. */
  get selection(): Selection {
    return this.state.selection;
  }

  /** The start of the current selection. */
  get start(): number {
    return this.state.selection.from;
  }

  /** The end of the current selection. */
  get end(): number {
    return this.state.selection.to;
  }

  /**
   * The clipboard content that would be produced by copying the current
   * selection.
   */
  get copied(): { html: string; text: string } {
    const { dom, text: clipboardText } = this.view.serializeForClipboard(
      this.state.selection.content()
    );
    return { html: dom.innerHTML, text: clipboardText };
  }

  /**
   * Run a prosemirror command against the current state and view.
   *
   * @param command - the command to run
   * @returns this editor, for chaining
   */
  command(command: Command): this {
    command(this.state, this.view.dispatch.bind(this.view), this.view);
    return this;
  }

  /**
   * Invoke a callback with the current editor content.
   *
   * @param fn - callback receiving `start`, `end`, `state`, `view`,
   *   `schema`, `selection` and `doc`
   * @returns this editor, for chaining
   */
  callback(fn: (content: TestEditorCallbackProps) => void): this {
    fn({
      start: this.start,
      end: this.end,
      state: this.state,
      view: this.view,
      schema: this.schema,
      selection: this.selection,
      doc: this.doc,
    });
    return this;
  }

  /**
   * Insert text at the current selection, honouring `handleTextInput`
   * plugin props like a real editor would.
   *
   * @param textToInsert - the text to insert
   * @returns this editor, for chaining
   */
  insertText(textToInsert: string): this {
    let pos = this.selection.from;
    for (const character of textToInsert) {
      if (
        !this.view.someProp('handleTextInput', (f) =>
          f(this.view, pos, pos, character, () =>
            this.state.tr.insertText(character, pos, pos)
          )
        )
      ) {
        this.view.dispatch(this.state.tr.insertText(character, pos, pos));
      }
      pos = this.state.selection.anchor;
    }
    return this;
  }

  /**
   * Simulate a key press by dispatching synthetic keyboard events through
   * the editor's DOM (and therefore its `handleKeyDown`/`keymap` plugins).
   *
   * @param char - the key value (e.g. `'Enter'`, `'a'`)
   * @returns this editor, for chaining
   */
  press(char: string): this {
    const init: KeyboardEventInit = { key: char };
    dispatchKeyEvent(this.view, 'keydown', init);
    dispatchKeyEvent(this.view, 'keypress', init);
    dispatchKeyEvent(this.view, 'keyup', init);
    return this;
  }

  /**
   * Simulate a keyboard shortcut such as `'Ctrl-Alt-Shift-E'` or
   * `'Mod-Z'` by dispatching synthetic key events.
   *
   * @param shortcutText - `'-'`-separated modifiers followed by the key
   * @returns this editor, for chaining
   */
  shortcut(shortcutText: string): this {
    const parts = shortcutText.split('-');
    const key = parts.pop() ?? '';
    const init: KeyboardEventInit = { key };
    for (const part of parts) {
      const modifier = part.toLowerCase();
      if (modifier === 'ctrl' || modifier === 'control') {
        init.ctrlKey = true;
      } else if (modifier === 'alt') {
        init.altKey = true;
      } else if (modifier === 'shift') {
        init.shiftKey = true;
      } else if (
        modifier === 'mod' ||
        modifier === 'meta' ||
        modifier === 'cmd'
      ) {
        init.metaKey = true;
      }
    }
    dispatchKeyEvent(this.view, 'keydown', init);
    dispatchKeyEvent(this.view, 'keyup', init);
    return this;
  }

  /**
   * Simulate pressing backspace `times` times by deleting text backwards.
   *
   * @param times - number of positions to delete
   * @returns this editor, for chaining
   */
  backspace(times = 1): this {
    const { selection, tr } = this.state;
    const { from, empty } = selection;
    if (empty) {
      this.view.dispatch(tr.delete(from - times, from));
      return this;
    }
    tr.deleteSelection();
    if (times > 1) {
      tr.delete(from - (times - 1), from);
    }
    this.view.dispatch(tr);
    return this;
  }

  /**
   * Replace the selection with the given one.
   *
   * @param sel - a position, `[from, to]` tuple or `{anchor, head}` object
   * @returns this editor, for chaining
   */
  selectText(
    sel: number | [number, number] | { anchor: number; head?: number }
  ): this {
    const tr = this.state.tr;
    let selection: Selection;
    if (typeof sel === 'number') {
      selection = TextSelection.create(tr.doc, sel);
    } else if (Array.isArray(sel)) {
      selection = TextSelection.create(tr.doc, sel[0], sel[1]);
    } else {
      selection = TextSelection.create(
        tr.doc,
        sel.anchor,
        sel.head ?? sel.anchor
      );
    }
    this.view.dispatch(tr.setSelection(selection));
    return this;
  }

  /**
   * Overwrite the whole document content.
   *
   * @param newDocument - the new content to insert
   * @returns this editor, for chaining
   */
  overwrite(newDocument: PMNode): this {
    const tr = this.state.tr.replaceWith(
      0,
      this.state.doc.nodeSize - 2,
      newDocument
    );
    tr.setMeta('addToHistory', false);
    this.view.dispatch(tr);
    return this;
  }

  /**
   * Paste content into the editor at the current selection.
   *
   * @param content - plain text, a prosemirror node, or
   *   `{text, html}` clipboard data
   * @returns this editor, for chaining
   */
  paste(content: string | PMNode | { text: string; html?: string }): this {
    if (typeof content === 'string') {
      this.view.pasteText(content);
    } else if (content instanceof PMNode) {
      const div = document.createElement('div');
      div.append(
        DOMSerializer.fromSchema(this.schema).serializeFragment(content.content)
      );
      this.view.pasteHTML(div.innerHTML || content.textContent);
    } else if (content.html) {
      this.view.pasteHTML(content.html);
    } else {
      this.view.pasteText(content.text);
    }
    return this;
  }
}

/**
 * Options accepted by `createEditor`, mirroring the previous helpers.
 * Extra properties are forwarded to the `EditorView`.
 */
export interface CreateEditorOptions extends Partial<DirectEditorProps> {
  /** Extra prosemirror plugins for the editor state. */
  plugins?: Plugin[];
  /** Input rules to enable. */
  rules?: InputRule[];
  /** Whether to destroy the view and remove the element after each test. */
  autoClean?: boolean;
}

const cleanupItems = new Set<[EditorView, HTMLElement]>();

afterEach(() => {
  for (const [view, element] of cleanupItems) {
    view.destroy();
    if (element.parentNode) {
      element.remove();
    }
  }
  cleanupItems.clear();
});

/**
 * Create a real prosemirror editor view inside jsdom from a (possibly
 * tagged) document and return a chainable `TestEditor` around it.
 * Replacement for the previous helpers' `createEditor`.
 *
 * @param taggedDocument - document node, optionally carrying `<tag>`
 *   position markers such as `<cursor>`
 * @param options - plugins, input rules and additional `EditorView` props
 * @returns a `TestEditor` wrapping the mounted `EditorView`
 */
export function createEditor(
  taggedDocument: PMNode,
  options: CreateEditorOptions = {}
): TestEditor {
  const {
    plugins = [],
    rules = [],
    autoClean = true,
    ...editorOptions
  } = options;
  const element = document.createElement('div');
  document.body.append(element);
  const state = createState(taggedDocument, [
    ...plugins,
    inputRules({ rules }),
  ]);
  const view = new EditorView(element, { state, ...editorOptions });
  if (autoClean) {
    cleanupItems.add([view, element]);
  }
  return new TestEditor(view);
}

declare module 'vitest' {
  interface Assertion {
    /**
     * Assert that two prosemirror nodes are structurally equal (same
     * markup, attributes and content).
     */
    toEqualProsemirrorNode(expected: PMNode): void;
  }
  interface AsymmetricMatchersContaining {
    toEqualProsemirrorNode(expected: PMNode): unknown;
  }
}

expect.extend({
  toEqualProsemirrorNode(
    received: unknown,
    expected: unknown
  ): { pass: boolean; message: () => string } {
    const pass =
      received instanceof PMNode &&
      expected instanceof PMNode &&
      received.eq(expected);
    return {
      pass,
      message: (): string =>
        `Expected ${this.utils.printReceived(received)} ${
          pass ? 'not ' : ''
        }to equal ProseMirror node ${this.utils.printExpected(expected)}`,
    };
  },
});
