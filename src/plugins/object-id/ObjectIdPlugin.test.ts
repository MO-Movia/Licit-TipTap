/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Fragment, Node as PMNode, Schema, Slice } from '@tiptap/pm/model';
import { EditorState, Plugin, TextSelection } from '@tiptap/pm/state';
import type { Transaction } from '@tiptap/pm/state';
import { EditorView } from '@tiptap/pm/view';
import {
  getDeletedObjectIds,
  getObjectId,
  isDirty,
  ObjectIdExtension,
  objectIdPluginKey,
  validateAttr,
} from './index';
import type { IdGenerator, ObjectIdExtensionOptions } from './index';

const objectIdAttrs = {
  objectId: { default: null },
  objectMetaData: { default: null },
  dirty: { default: null },
  selectionId: { default: null },
};

// Test schema that mirrors what `addGlobalAttributes` produces: every
// non-text node type carries the object-identity attributes, and the
// doc node additionally carries `deletedObjectIds`.
const testSchema = new Schema({
  nodes: {
    doc: {
      content: 'block+',
      attrs: { ...objectIdAttrs, deletedObjectIds: { default: [] } },
    },
    paragraph: {
      content: 'text*',
      group: 'block',
      attrs: objectIdAttrs,
      toDOM: () => ['p', 0],
    },
    section: {
      content: 'block+',
      group: 'block',
      attrs: { objectId: { default: null } },
      toDOM: () => ['section', 0],
    },
    text: { group: 'inline' },
  },
});

/**
 * Produces sequential ids so minted ids are distinguishable in tests.
 */
function idSequence(prefix = 'gen'): IdGenerator {
  let n = 0;
  return () => `${prefix}-${++n}`;
}

/**
 * Extracts the ProseMirror plugin the extension registers, so tests can
 * drive it through a plain `EditorState`/`EditorView`.
 */
function getPmPlugin(idGenerator: IdGenerator = idSequence()): Plugin {
  const addPmPlugins = ObjectIdExtension.config
    .addProseMirrorPlugins as (this: {
    options: ObjectIdExtensionOptions;
  }) => Plugin[];
  return addPmPlugins.call({ options: { idGenerator } })[0] as Plugin;
}

function para(
  text: string,
  objectId: string | null = null,
  objectMetaData: unknown = null
): PMNode {
  return testSchema.nodes.paragraph.create(
    { objectId, objectMetaData },
    text ? testSchema.text(text) : undefined
  );
}

function section(objectId: string, ...children: PMNode[]): PMNode {
  return testSchema.nodes.section.create({ objectId }, children);
}

function sliceOf(...nodes: PMNode[]): Slice {
  return new Slice(Fragment.fromArray(nodes), 0, 0);
}

function paraIds(view: EditorView): (string | null)[] {
  const ids: (string | null)[] = [];
  view.state.doc.forEach((node) => {
    ids.push((node.attrs.objectId as string) ?? null);
  });
  return ids;
}

function createMockNode(attrs: Record<string, unknown>): PMNode {
  return { attrs } as unknown as PMNode;
}

// `PluginKey.key` exists at runtime (getState reads `state[this.key]`)
// but is not part of the declared type surface.
const pluginKeyName = (objectIdPluginKey as unknown as { key: string }).key;

describe('validateAttr', () => {
  it('accepts null, undefined, strings and numbers', () => {
    expect(validateAttr(null)).toBe(true);
    expect(validateAttr(undefined)).toBe(true);
    expect(validateAttr('null')).toBe(true);
    expect(validateAttr(0)).toBe(true);
  });

  it('rejects objects and arrays', () => {
    expect(validateAttr(['script', 'badstuff'])).toBe(false);
    expect(validateAttr({})).toBe(false);
  });
});

describe('objectIdPluginKey', () => {
  it('has the correct name', () => {
    expect(pluginKeyName).toBe('objectId$');
  });
});

describe('getObjectId', () => {
  it('returns string objectId when set', () => {
    expect(getObjectId(createMockNode({ objectId: 'obj-1' }))).toBe('obj-1');
  });

  it('returns null when objectId is null or undefined', () => {
    expect(getObjectId(createMockNode({ objectId: null }))).toBeNull();
    expect(getObjectId(createMockNode({}))).toBeNull();
  });

  it('returns null when objectId is not a string', () => {
    expect(getObjectId(createMockNode({ objectId: 123 }))).toBeNull();
  });
});

describe('isDirty', () => {
  it('returns true when dirty is true', () => {
    expect(isDirty(createMockNode({ dirty: true }))).toBe(true);
  });

  it('returns false when dirty is falsy or unset', () => {
    expect(isDirty(createMockNode({ dirty: false }))).toBe(false);
    expect(isDirty(createMockNode({}))).toBe(false);
  });
});

describe('getDeletedObjectIds', () => {
  it('returns array when deletedObjectIds is set', () => {
    expect(
      getDeletedObjectIds(createMockNode({ deletedObjectIds: ['id-1'] }))
    ).toEqual(['id-1']);
  });

  it('returns empty array otherwise', () => {
    expect(getDeletedObjectIds(createMockNode({}))).toEqual([]);
    expect(
      getDeletedObjectIds(createMockNode({ deletedObjectIds: 'nope' }))
    ).toEqual([]);
  });
});

describe('ObjectIdExtension', () => {
  it('has the correct name and type', () => {
    expect(ObjectIdExtension.name).toBe('objectId');
    expect(ObjectIdExtension.type).toBe('extension');
  });

  it('addOptions returns a default idGenerator', () => {
    const opts = ObjectIdExtension.config.addOptions?.call({}) as {
      idGenerator: () => string;
    };
    expect(typeof opts.idGenerator).toBe('function');
    expect(typeof opts.idGenerator()).toBe('string');
  });

  it('addGlobalAttributes targets all node types with the four identity attrs', () => {
    const attrs = ObjectIdExtension.config.addGlobalAttributes?.call({}) as {
      types: string;
      attributes: Record<string, { default: unknown; rendered: boolean }>;
    }[];
    expect(attrs).toHaveLength(1);
    expect(attrs[0].types).toBe('nodes');
    expect(Object.keys(attrs[0].attributes).sort()).toEqual(
      ['dirty', 'objectId', 'objectMetaData', 'selectionId'].sort()
    );
    for (const attr of Object.values(attrs[0].attributes)) {
      expect(attr.default).toBeNull();
      // The legacy plugin never serialized these attrs to the DOM.
      expect(attr.rendered).toBe(false);
    }
  });

  it('addProseMirrorPlugins returns a plugin with the correct key', () => {
    const plugins = getPmPlugin();
    expect(plugins.spec.key).toBe(objectIdPluginKey);
  });

  it('plugin init state has loaded false and empty cutObjectIds', () => {
    const plugin = getPmPlugin() as Plugin<{
      loaded: boolean;
      cutObjectIds: unknown[];
    }>;
    const initState = plugin.spec.state.init({}, {} as EditorState);
    expect(initState.loaded).toBe(false);
    expect(initState.cutObjectIds).toEqual([]);
  });

  it('plugin apply carries the loaded flag through transaction meta', () => {
    const plugin = getPmPlugin() as Plugin<{
      loaded: boolean;
      cutObjectIds: unknown[];
    }>;
    const initialValue = plugin.spec.state.init({}, {} as EditorState);
    const fakeTr = {
      getMeta: (key: string): unknown =>
        key === 'objectIdLoaded' ? true : undefined,
    };
    // PluginKey.getState reads `state[key]`, so the mock exposes the
    // plugin state under the key's string property name.
    const oldState = {
      [pluginKeyName]: initialValue,
    } as unknown as EditorState;
    const result = plugin.spec.state.apply(
      fakeTr as never,
      initialValue,
      oldState,
      oldState
    );
    expect(result.loaded).toBe(true);
    expect(result.cutObjectIds).toBe(initialValue.cutObjectIds);
  });
});

describe('ObjectIdExtension.configure', () => {
  it('honours an injected idGenerator', () => {
    const ext = ObjectIdExtension.configure({
      idGenerator: () => 'fixed-id',
    });
    expect(ext.options.idGenerator()).toBe('fixed-id');
  });
});

describe('objectId insert rules', () => {
  let views: EditorView[] = [];

  afterEach(() => {
    for (const view of views) {
      view.destroy();
    }
    views = [];
  });

  function createView(plugin: Plugin, ...nodes: PMNode[]): EditorView {
    const state = EditorState.create({
      schema: testSchema,
      doc: testSchema.nodes.doc.create(null, nodes),
      plugins: [plugin],
    });
    const view = new EditorView(document.createElement('div'), { state });
    views.push(view);
    return view;
  }

  it('assigns a doc-level objectId and keeps paragraph ids when typing', () => {
    const view = createView(getPmPlugin(), para('text', 'id-a'));
    view.dispatch(view.state.tr.insertText('!', 2));

    expect(view.state.doc.attrs.objectId).toBeTruthy();
    expect(view.state.doc.attrs.objectMetaData).toBeNull();
    expect(paraIds(view)[0]).toBe('id-a');
  });

  it('assigns an objectId to an inserted node that lacks one', () => {
    const view = createView(getPmPlugin(), para('a', 'id-a'));
    view.dispatch(
      view.state.tr.insert(view.state.doc.content.size, para('fresh'))
    );

    const ids = paraIds(view);
    expect(ids[0]).toBe('id-a');
    expect(ids[1]).toBeTruthy();
  });

  it('copy -> paste mints a fresh objectId and keeps the source id', () => {
    const view = createView(getPmPlugin(), para('Source', 'src-1'));
    view.dispatch(
      view.state.tr.setSelection(TextSelection.atEnd(view.state.doc))
    );
    view.dispatch(
      view.state.tr.replaceSelection(sliceOf(para('Source', 'src-1')))
    );

    const ids = paraIds(view);
    expect(ids.filter((id) => id === 'src-1')).toHaveLength(1);
    const pasted = view.state.doc.lastChild;
    expect(pasted.attrs.objectId).toBeTruthy();
    expect(pasted.attrs.objectId).not.toBe('src-1');
    expect(new Set(ids).size).toBe(ids.filter(Boolean).length);
  });

  it('a second insertion of the same id rewrites again', () => {
    const view = createView(getPmPlugin(), para('Source', 'src-1'));
    const source = sliceOf(para('Source', 'src-1'));
    view.dispatch(
      view.state.tr.setSelection(TextSelection.atEnd(view.state.doc))
    );
    view.dispatch(view.state.tr.replaceSelection(source));
    view.dispatch(
      view.state.tr.setSelection(TextSelection.atEnd(view.state.doc))
    );
    view.dispatch(view.state.tr.replaceSelection(source));

    const ids = paraIds(view);
    expect(ids).toHaveLength(3);
    expect(ids[0]).toBe('src-1');
    expect(ids.filter((id) => id === 'src-1')).toHaveLength(1);
    expect(ids[1]).toBeTruthy();
    expect(ids[2]).toBeTruthy();
    expect(ids[1]).not.toBe(ids[2]);
  });

  it('cut -> paste keeps ids pending a cutObjectIds restore', () => {
    const plugin = getPmPlugin();
    const view = createView(plugin, para('text', 't-1'));
    const state = objectIdPluginKey.getState(view.state);
    state.cutObjectIds.push(
      { objectId: 'cut-a', objectMetaData: { m: 1 }, selectionId: 's1' },
      { objectId: 'cut-b', objectMetaData: null, selectionId: 's2' }
    );

    view.dispatch(
      view.state.tr.replaceSelection(
        sliceOf(para('A', 'cut-a'), para('B', 'cut-b'))
      )
    );

    const ids = paraIds(view);
    expect(ids).toContain('cut-a');
    expect(ids).toContain('cut-b');
  });

  it('cut -> paste restores objectMetaData on pasted nodes', () => {
    const plugin = getPmPlugin();
    const view = createView(plugin, para('text', 't-1'));
    const state = objectIdPluginKey.getState(view.state);
    state.cutObjectIds.push(
      { objectId: 'cut-a', objectMetaData: { m: 1 }, selectionId: 's1' },
      { objectId: 'cut-b', objectMetaData: { m: 2 }, selectionId: 's2' }
    );

    view.dispatch(
      view.state.tr.replaceSelection(
        sliceOf(para('A', 'cut-a'), para('B', 'cut-b'))
      )
    );

    const nodes: PMNode[] = [];
    view.state.doc.forEach((n) => nodes.push(n));
    const restored = nodes.filter((n) =>
      ['cut-a', 'cut-b'].includes(n.attrs.objectId as string)
    );
    expect(restored).toHaveLength(2);
    expect(
      restored.find((n) => n.attrs.objectId === 'cut-a').attrs.objectMetaData
    ).toEqual({ m: 1 });
    expect(
      restored.find((n) => n.attrs.objectId === 'cut-b').attrs.objectMetaData
    ).toEqual({ m: 2 });
  });

  it('container nodes get objectIds too (no ALLOWED_NODES list)', () => {
    const view = createView(getPmPlugin(), para('a', 'id-a'));
    view.dispatch(
      view.state.tr.insert(
        view.state.doc.content.size,
        section('sec-9', para('inner', 'in-9'))
      )
    );

    const inserted = view.state.doc.lastChild;
    expect(inserted.type.name).toBe('section');
    // Foreign ids are rewritten on every inserted node, containers
    // included — object identity now covers all node types.
    expect(inserted.attrs.objectId).toBeTruthy();
    expect(inserted.attrs.objectId).not.toBe('sec-9');
    const inner = inserted.child(0);
    expect(inner.attrs.objectId).toBeTruthy();
    expect(inner.attrs.objectId).not.toBe('in-9');
  });

  it('in-doc move keeps the moved node objectId', () => {
    const view = createView(
      getPmPlugin(),
      para('One', 'id-a'),
      para('Two', 'id-b')
    );
    const moved = view.state.doc.child(0);
    const tr = view.state.tr.delete(0, moved.nodeSize);
    tr.insert(tr.doc.content.size, moved);
    view.dispatch(tr);

    expect(paraIds(view)).toEqual(['id-b', 'id-a']);
  });

  it('undo/redo transactions keep restored objectIds', () => {
    const view = createView(getPmPlugin(), para('a', 'id-a'));
    const tr = view.state.tr
      .insert(view.state.doc.content.size, para('restored', 'id-undo'))
      .setMeta('history', { undo: true });
    view.dispatch(tr);

    expect(paraIds(view)).toContain('id-undo');
  });

  it('whole-document replacement preserves stored objectIds', () => {
    const view = createView(getPmPlugin(), para('old', 'old-1'));
    const content = Fragment.fromArray([
      para('S1', 'stored-1'),
      para('S2', 'stored-2'),
    ]);
    view.dispatch(
      view.state.tr.replace(
        0,
        view.state.doc.content.size,
        new Slice(content, 0, 0)
      )
    );

    expect(paraIds(view)).toEqual(['stored-1', 'stored-2']);
  });

  it('initial style normalization preserves stored objectIds', () => {
    const view = createView(
      getPmPlugin(),
      para('One', 'id-a'),
      para('Two', 'id-b')
    );
    const first = view.state.doc.child(0);
    const tr = view.state.tr
      .replace(0, first.nodeSize, sliceOf(para('One', 'id-a')))
      .setMeta('styleInitialLoad', true);
    view.dispatch(tr);

    expect(paraIds(view)).toEqual(['id-a', 'id-b']);
  });

  it('preserveObjectIds meta preserves foreign ids on load', () => {
    const view = createView(getPmPlugin(), para('a', 'id-a'));
    const tr = view.state.tr
      .insert(view.state.doc.content.size, para('loaded', 'load-7'))
      .setMeta('preserveObjectIds', true);
    view.dispatch(tr);

    expect(paraIds(view)).toContain('load-7');
  });

  it('foreign insertion outside paste paths gets a fresh id', () => {
    const view = createView(getPmPlugin(), para('a', 'id-a'));
    view.dispatch(
      view.state.tr.insert(
        view.state.doc.content.size,
        para('new', 'foreign-9')
      )
    );

    const ids = paraIds(view);
    expect(ids[0]).toBe('id-a');
    expect(ids[1]).toBeTruthy();
    expect(ids[1]).not.toBe('foreign-9');
  });

  it('a paragraph split mints a fresh id on the second half', () => {
    const view = createView(getPmPlugin(), para('splitme', 'id-x'));
    view.dispatch(view.state.tr.split(4));

    const ids = paraIds(view);
    expect(ids).toHaveLength(2);
    expect(ids[0]).toBe('id-x');
    expect(ids[1]).toBeTruthy();
    expect(ids[1]).not.toBe('id-x');
  });

  it('marks a changed textblock dirty', () => {
    const view = createView(getPmPlugin(), para('text', 'id-a'));
    view.dispatch(view.state.tr.insertText('!', 2));

    expect(view.state.doc.child(0).attrs.dirty).toBe(true);
  });

  it('only the first paste after a cut restores ids; later pastes mint', () => {
    const plugin = getPmPlugin();
    const view = createView(plugin, para('text', 't-1'));
    const state = objectIdPluginKey.getState(view.state);
    state.cutObjectIds.push({
      objectId: 'cut-a',
      objectMetaData: { m: 1 },
      selectionId: 's1',
    });
    const source = sliceOf(para('A', 'cut-a'));
    const paste = (tr: Transaction): Transaction =>
      tr.setMeta('uiEvent', 'paste').setMeta('paste', true);

    view.dispatch(
      view.state.tr.setSelection(TextSelection.atEnd(view.state.doc))
    );
    view.dispatch(paste(view.state.tr.replaceSelection(source)));

    expect(paraIds(view)).toContain('cut-a');

    view.dispatch(
      view.state.tr.setSelection(TextSelection.atEnd(view.state.doc))
    );
    view.dispatch(paste(view.state.tr.replaceSelection(source)));

    const ids = paraIds(view);
    expect(ids).toHaveLength(3);
    expect(ids.filter((id) => id === 'cut-a')).toHaveLength(1);
    expect(ids[2]).toBeTruthy();
    expect(ids[2]).not.toBe('cut-a');
  });

  it('an in-doc move does not mark the moved id as deleted', () => {
    const view = createView(
      getPmPlugin(),
      para('One', 'id-a'),
      para('Two', 'id-b')
    );
    const moved = view.state.doc.child(0);
    const tr = view.state.tr.delete(0, moved.nodeSize);
    tr.insert(tr.doc.content.size, moved);
    view.dispatch(tr);

    expect(paraIds(view)).toEqual(['id-b', 'id-a']);
    expect(getDeletedObjectIds(view.state.doc)).not.toContain('id-a');
  });

  it('a truncated surviving node is not marked deleted', () => {
    const view = createView(
      getPmPlugin(),
      para('abcdef', 'id-a'),
      para('tail', 'id-b')
    );
    view.dispatch(
      view.state.tr.delete(3, view.state.doc.content.size)
    );

    expect(paraIds(view)).toEqual(['id-a']);
    const deleted = getDeletedObjectIds(view.state.doc);
    expect(deleted).toContain('id-b');
    expect(deleted).not.toContain('id-a');
  });

  it('a different node reusing a deleted id still mints a fresh id', () => {
    const view = createView(
      getPmPlugin(),
      para('One', 'id-a'),
      para('Two', 'id-b')
    );
    const tr = view.state.tr.delete(0, view.state.doc.child(0).nodeSize);
    tr.insert(tr.doc.content.size, para('Different', 'id-a'));
    view.dispatch(tr);

    const ids = paraIds(view);
    expect(ids[0]).toBe('id-b');
    expect(ids[1]).toBeTruthy();
    expect(ids[1]).not.toBe('id-a');
    expect(getDeletedObjectIds(view.state.doc)).toContain('id-a');
  });

  it('tracks deleted objectIds on the doc node', () => {
    const view = createView(
      getPmPlugin(),
      para('a', 'id-a'),
      para('b', 'id-b')
    );
    view.dispatch(view.state.tr.delete(0, view.state.doc.child(0).nodeSize));

    expect(view.state.doc.attrs.deletedObjectIds).toContain('id-a');
    expect(paraIds(view)).toEqual(['id-b']);
  });
});

describe('cut/paste DOM handlers', () => {
  let views: EditorView[] = [];

  afterEach(() => {
    for (const view of views) {
      view.destroy();
    }
    views = [];
  });

  function createView(plugin: Plugin, ...nodes: PMNode[]): EditorView {
    const state = EditorState.create({
      schema: testSchema,
      doc: testSchema.nodes.doc.create(null, nodes),
      plugins: [plugin],
    });
    const view = new EditorView(document.createElement('div'), { state });
    views.push(view);
    return view;
  }

  it('records cut node identities in plugin state', () => {
    const plugin = getPmPlugin();
    const view = createView(plugin, para('hello', 'id-1'));
    view.dispatch(
      view.state.tr.setSelection(
        TextSelection.between(
          view.state.doc.resolve(1),
          view.state.doc.resolve(6)
        )
      )
    );

    plugin.props.handleDOMEvents.cut.call(plugin, view, new Event('cut'));

    const state = objectIdPluginKey.getState(view.state);
    expect(state.cutObjectIds).toHaveLength(1);
    expect(state.cutObjectIds[0]).toEqual({
      objectId: 'id-1',
      objectMetaData: null,
      selectionId: null,
    });
  });

  it('handlePaste restores the cut objectId and objectMetaData', () => {
    const plugin = getPmPlugin();
    const view = createView(plugin, para('target', 't-1'));
    const state = objectIdPluginKey.getState(view.state);
    state.cutObjectIds.push({
      objectId: 'cut-1',
      objectMetaData: { restored: true },
      selectionId: 's1',
    });
    view.dispatch(
      view.state.tr.setSelection(TextSelection.create(view.state.doc, 1))
    );

    const handled = plugin.props.handlePaste.call(
      plugin,
      view,
      new Event('paste'),
      Slice.empty
    );

    expect(handled).toBe(false);
    const node = view.state.doc.child(0);
    expect(node.attrs.objectId).toBe('cut-1');
    expect(node.attrs.objectMetaData).toEqual({ restored: true });
    expect(state.cutObjectIds).toHaveLength(0);
  });

  it('handlePaste is a no-op without pending cutObjectIds', () => {
    const plugin = getPmPlugin();
    const view = createView(plugin, para('target', 't-1'));

    const handled = plugin.props.handlePaste.call(
      plugin,
      view,
      new Event('paste'),
      Slice.empty
    );

    expect(handled).toBe(false);
    expect(view.state.doc.child(0).attrs.objectId).toBe('t-1');
  });
});
