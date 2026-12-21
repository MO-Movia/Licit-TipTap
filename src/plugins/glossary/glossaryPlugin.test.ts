/**
 * @license MIT
 * @copyright Copyright 2025 Modus Operandi Inc. All Rights Reserved.
 */

import { Editor } from '@tiptap/core';
import { StarterKit } from '@tiptap/starter-kit';
import { cache, updateCache } from './glossaryView';
import { GlossaryCommand } from './glossaryCommand';
import { GLOSSARY, GLOSSARY_PLUGIN_KEY, type IndexItem } from './types';
import { GlossaryNodeSpec } from './glossaryNodeSpec';
import {
  GlossaryExtension,
  GlossaryNode,
  GlossaryPlugin,
  KEY_GLOSSARY,
} from './glossaryPlugin';
import { schema, builders } from 'prosemirror-test-builder';
import { Schema } from '@tiptap/pm/model';
import { EditorState, TextSelection } from '@tiptap/pm/state';
import { EditorView } from '@tiptap/pm/view';
import { createEditor, doc, p } from '../../test-utils/prosemirrorTestEnv';

const runtime = {
  glossaryService: {
    openManagementDialog: (): Promise<IndexItem | null> => {
      return Promise.resolve(null);
    },
  },
};

describe('Glossary Helpers', () => {
  const buildSchema = () =>
    new Schema({
      nodes: schema.spec.nodes.addToEnd('glossary', GlossaryNodeSpec),
      marks: schema.spec.marks,
    });

  beforeEach(() => {
    for (const key of Object.keys(cache)) {
      delete cache[key];
    }
  });

  it('should init cache from array', () => {
    const id = 'cacheA';
    updateCache([{ id, term: id, definition: id }]);
    expect(cache[id]).toBeDefined();
  });

  it('should init cache from promise', async () => {
    const id = 'cacheP';
    const promise = Promise.resolve([{ id, term: id, definition: id }]);
    updateCache(promise);
    await promise;
    expect(cache[id]).toBeDefined();
  });

  it('should executeWithUserInput', () => {
    const effSchema = buildSchema();
    const { doc: pmDoc, p: para } = builders(effSchema, {
      p: { nodeType: 'paragraph' },
    });
    const state = EditorState.create({
      doc: pmDoc(para('Hello')),
      schema: effSchema,
    });
    const dom = document.createElement('div');
    const view = new EditorView({ mount: dom }, { state });

    const selection = TextSelection.create(view.state.doc, 1, 2);
    const tr = view.state.tr.setSelection(selection);
    view.dispatch(tr);

    const cmd = new GlossaryCommand(runtime);
    const item: IndexItem = {
      id: 'test',
      term: 'term',
      definition: 'def',
      description: 'desc',
    };

    const ok = cmd.executeWithUserInput(view.state, view.dispatch, view, item);
    expect(ok).toBeTruthy();
  });

  it('should Wait For User Input', async () => {
    const editor = createEditor(doc('<cursor>', p('Hello')));
    const dom = document.createElement('div');
    const view = new EditorView({ mount: dom }, { state: editor.state });

    const glossaryCmd = new GlossaryCommand(runtime);
    const result = await glossaryCmd.waitForUserInput(
      editor.state,
      undefined,
      view
    );
    expect(result).toBeNull();
  });

  it('should return false when selection is empty doc', () => {
    const effSchema = buildSchema();
    const { doc: pmDoc } = builders(effSchema, {});
    const state = EditorState.create({ doc: pmDoc(), schema: effSchema });

    const glossaryCmd = new GlossaryCommand(runtime);
    const result = glossaryCmd.isEnabled(state);
    expect(result).toBeFalsy();
  });
});

describe('GlossaryNode', () => {
  it('is an inline glossary node named "glossary"', () => {
    expect(GlossaryNode.name).toBe(GLOSSARY);
    expect(GlossaryNode.type).toBe('node');
    expect(GlossaryNode.config.group).toBe('inline');
    expect(GlossaryNode.config.inline).toBe(true);
    expect(GlossaryNode.config.atom).toBe(true);
    expect(GlossaryNode.config.isolating).toBe(true);
    expect(GlossaryNode.config.selectable).toBe(true);
  });

  it('preserves the spec attributes and parse rule', () => {
    const attrs = GlossaryNode.config.addAttributes?.call({}) as Record<
      string,
      unknown
    >;
    expect(Object.keys(attrs ?? {}).sort()).toEqual(
      Object.keys(GlossaryNodeSpec.attrs ?? {}).sort()
    );
    const rules = GlossaryNode.config.parseHTML?.call({}) as {
      tag?: string;
    }[];
    expect(rules?.[0]?.tag).toBe(GLOSSARY);
  });
});

describe('GlossaryExtension', () => {
  it('registers the glossary node in the editor schema', () => {
    const editor = new Editor({
      extensions: [StarterKit, GlossaryPlugin(runtime)],
    });
    expect(editor.schema.nodes[GLOSSARY]).toBeDefined();
    editor.destroy();
  });

  it('keeps the runtime in plugin state through init and apply', () => {
    const editor = new Editor({
      extensions: [StarterKit, GlossaryPlugin(runtime)],
    });
    const pluginState = GLOSSARY_PLUGIN_KEY.getState(editor.state) as
      | { runtime?: unknown }
      | undefined;
    expect(pluginState?.runtime).toBe(runtime);
    editor.destroy();
  });

  it('registers the glossary nodeView', () => {
    const editor = new Editor({
      extensions: [StarterKit, GlossaryPlugin(runtime)],
    });
    const plugin = GLOSSARY_PLUGIN_KEY.get(editor.state);
    expect(plugin?.props.nodeViews?.[GLOSSARY]).toBeDefined();
    editor.destroy();
  });

  it('keeps the Mod-Alt-g keymap', () => {
    expect(KEY_GLOSSARY.common).toContain('Mod-Alt');
    const editor = new Editor({
      extensions: [StarterKit, GlossaryPlugin(runtime)],
    });
    const keymapPlugin = editor.state.plugins.find((plugin) =>
      (plugin as unknown as { key?: string }).key?.includes('GlossaryKeyMap')
    );
    expect(keymapPlugin).toBeDefined();
    editor.destroy();
  });

  it('GlossaryExtension is the raw extension the factory configures', () => {
    expect(GlossaryExtension.name).toBe('glossaryExtension');
    const configured = GlossaryPlugin(runtime);
    expect(configured.options.runtime).toBe(runtime);
  });
});
