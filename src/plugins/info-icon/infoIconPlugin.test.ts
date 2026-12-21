/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { schema, builders } from 'prosemirror-test-builder';
import { Editor } from '@tiptap/core';
import { StarterKit } from '@tiptap/starter-kit';
import { EditorState, TextSelection } from '@tiptap/pm/state';
import { EditorView } from '@tiptap/pm/view';
import { Schema } from '@tiptap/pm/model';
import { InfoIconView } from './infoIconView';
import { InfoIconCommand } from './infoIconCommand';
import { InfoIconNodeSpec } from './infoIconNodeSpec';
import {
  bindInfoIconView,
  InfoIconPlugin,
  INFO_ICON,
  KEY_INFO_ICON,
} from './infoIconPlugin';
import { createEditor, doc, p } from '../../test-utils/prosemirrorTestEnv';

describe('Info Icon Command', () => {
  const info = {
    from: 0,
    to: 9,
    description: 'Test description',
    infoIcon: 'faIcon',
  };

  const mySchema = new Schema({
    nodes: schema.spec.nodes.addToEnd('infoicon', InfoIconNodeSpec),
    marks: schema.spec.marks,
  });

  const { doc: pmDoc, p: para } = builders(mySchema, {
    p: { nodeType: 'paragraph' },
  });

  it('should compute parent positions', () => {
    const infoNode = mySchema.node(mySchema.nodes.infoicon, info);
    const state = EditorState.create({
      doc: pmDoc(para('Hello ', infoNode, 'World')),
      schema: mySchema,
    });
    const dom = document.createElement('div');
    const view = new EditorView({ mount: dom }, { state });

    const selection = TextSelection.create(view.state.doc, 1, 3);
    view.dispatch(view.state.tr.setSelection(selection));

    const cmd = new InfoIconCommand();
    expect(cmd.getParentNodeSize(view.state)).toBeGreaterThan(0);
    expect(
      cmd.getParentStartPos(view.state.selection.$head)
    ).toBeGreaterThanOrEqual(1);
  });

  it('InfoIconView basic behaviors', () => {
    const infoNode = mySchema.node(mySchema.nodes.infoicon, info);
    const state = EditorState.create({
      doc: pmDoc(para('Hello ', infoNode, 'World')),
      schema: mySchema,
    });
    const dom = document.createElement('div');
    const view = new EditorView({ mount: dom }, { state });

    const cView = new InfoIconView(view.state.doc.nodeAt(7), view, undefined);
    expect(cView.stopEvent(new MouseEvent('click'))).toBe(false);
    expect(cView.ignoreMutation()).toBe(true);
  });

  it('waitForUserInput returns when a prompt is pending', async () => {
    const editor = createEditor(doc('<cursor>', p('Hello')));
    const dom = document.createElement('div');
    const view = new EditorView({ mount: dom }, { state: editor.state });
    const cmd = new InfoIconCommand();
    cmd._pending = true;
    const result = await cmd.waitForUserInput(editor.state, undefined, view);
    expect(result).toBeUndefined();
  });
});

describe('InfoIconPlugin', () => {
  it('adds the infoicon node spec and nodeView plugin', () => {
    const editor = new Editor({
      extensions: [StarterKit, InfoIconPlugin()],
    });

    expect(editor.schema.nodes[INFO_ICON]).toBeDefined();
    const nodeViewPlugin = editor.state.plugins.find(
      (p) => p.props.nodeViews?.[INFO_ICON]
    );
    expect(nodeViewPlugin).toBeDefined();
    editor.destroy();
  });

  it('keeps the Mod-Alt-i keymap', () => {
    expect(KEY_INFO_ICON.common).toContain('Mod-Alt');
    const editor = new Editor({
      extensions: [StarterKit, InfoIconPlugin()],
    });
    const keymapPlugin = editor.state.plugins.find((plugin) =>
      (plugin as unknown as { key?: string }).key?.includes('InfoIconKeyMap')
    );
    expect(keymapPlugin).toBeDefined();
    editor.destroy();
  });

  it('binds the infoicon nodeView', () => {
    const editor = new Editor({
      extensions: [StarterKit, InfoIconPlugin()],
    });
    const nodeViewPlugin = editor.state.plugins.find(
      (p) => p.props.nodeViews?.[INFO_ICON]
    );
    expect(nodeViewPlugin?.props.nodeViews?.[INFO_ICON]).toBe(bindInfoIconView);
    editor.destroy();
  });

  it('delegates createInfoIcon to command execution', () => {
    expect(
      InfoIconPlugin.createInfoIcon(
        {} as EditorState,
        vi.fn(),
        {} as EditorView
      )
    ).toBe(false);
  });

  it('bindInfoIconView returns an InfoIconView instance', () => {
    const pluginSchema = new Schema({
      nodes: schema.spec.nodes.addToEnd('infoicon', InfoIconNodeSpec),
      marks: schema.spec.marks,
    });
    const { doc: pluginDoc, p: pluginPara } = builders(pluginSchema, {
      p: { nodeType: 'paragraph' },
    });
    const infoNode = pluginSchema.node(pluginSchema.nodes.infoicon, {
      description: 'Test',
      infoIcon: 'faInfo',
    });
    const state = EditorState.create({
      doc: pluginDoc(pluginPara('Hello ', infoNode)),
      schema: pluginSchema,
    });
    const view = new EditorView(document.createElement('div'), { state });

    expect(bindInfoIconView(infoNode, view, () => 1)).toBeInstanceOf(
      InfoIconView
    );
  });
});
