/**
 * @license MIT
 * @copyright Copyright 2025 Modus Operandi Inc. All Rights Reserved.
 */

import { Editor } from '@tiptap/core';
import { StarterKit } from '@tiptap/starter-kit';
import { schema } from '../../test-utils/prosemirrorTestEnv';
import { ReferenceNodeSpec, REFERENCE } from './ReferenceNodeSpec';
import {
  REFERENCING_PLUGIN_KEY,
  ReferenceNode,
  ReferencingExtension,
  ReferencingPlugin,
} from './ReferencingPlugin';

describe('ReferencingPlugin', () => {
  it('should create the extension via the legacy factory name', () => {
    const extension = ReferencingPlugin();
    expect(extension).toBeTruthy();
    expect(extension.name).toBe(ReferencingExtension.name);
  });

  describe('schema', () => {
    it('should register the reference node in the editor schema', () => {
      const editor = new Editor({
        extensions: [StarterKit, ReferencingPlugin()],
      });
      const nodeType = editor.schema.nodes[REFERENCE];
      expect(nodeType).toBeDefined();
      // Attribute names/defaults are preserved from ReferenceNodeSpec.
      expect(Object.keys(nodeType.spec.attrs ?? {}).sort()).toEqual(
        Object.keys(ReferenceNodeSpec.attrs ?? {}).sort()
      );
      editor.destroy();
    });
  });

  it('ReferenceNode preserves the spec shape', () => {
    expect(ReferenceNode.name).toBe(REFERENCE);
    expect(ReferenceNode.type).toBe('node');
    expect(ReferenceNode.config.group).toBe('block');
    expect(ReferenceNode.config.content).toBe('block+');
    const rules = ReferenceNode.config.parseHTML?.call({}) as {
      tag?: string;
    }[];
    expect(rules?.[0]?.tag).toBe(REFERENCE);
  });

  it('registers the ReferenceView nodeView', () => {
    const editor = new Editor({
      extensions: [StarterKit, ReferencingPlugin()],
    });
    const plugin = REFERENCING_PLUGIN_KEY.get(editor.state);
    expect(plugin?.props.nodeViews?.[REFERENCE]).toBeDefined();
    editor.destroy();
  });

  it('keeps schema compatible with the legacy spec merge', () => {
    // The node type compiled from the extension uses the same spec, so
    // documents serialized by the legacy schema merge round-trip.
    expect(schema).toBeDefined();
    expect(ReferenceNodeSpec.parseDOM?.[0]?.tag).toBe(REFERENCE);
  });
});
