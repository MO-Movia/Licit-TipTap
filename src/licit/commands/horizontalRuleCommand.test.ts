/**
 * @license MIT
 * @copyright Copyright 2025 Modus Operandi Inc. All Rights Reserved.
 */

import { EditorState } from '@tiptap/pm/state';
import { Schema } from '@tiptap/pm/model';
import HorizontalRuleCommand from './horizontalRuleCommand';
import { Editor } from '@tiptap/core';
import { Transform } from '@tiptap/pm/transform';

function createState(extraNodes: Record<string, object> = {}): EditorState {
  const schema = new Schema({
    nodes: {
      doc: { content: 'block+' },
      paragraph: { group: 'block', content: 'text*' },
      text: {},
      horizontal_rule: { group: 'block' },
      ...extraNodes,
    },
  });
  return EditorState.create({
    schema,
    doc: schema.node('doc', null, [
      schema.node('paragraph', null, [schema.text('x')]),
    ]),
  });
}

describe('HorizontalRuleCommand', () => {
  const hrc = new HorizontalRuleCommand();
  it('should be defined', () => {
    expect(hrc).toBeDefined();
  });
  it('should be handle getEditor', () => {
    expect(hrc.getEditor()).toBeUndefined();
  });
  it('should be handle isEnabled', () => {
    expect(hrc.isEnabled(createState())).toBeTruthy();
  });
  it('should be disabled where the parent cannot hold a horizontal rule', () => {
    const state = createState({
      notes: { group: 'block', content: 'paragraph+' },
    });
    const doc = state.schema.node('doc', null, [
      state.schema.node('notes', null, [
        state.schema.node('paragraph', null, [state.schema.text('x')]),
      ]),
    ]);
    const notesState = EditorState.create({ schema: state.schema, doc });
    expect(hrc.isEnabled(notesState)).toBeFalsy();
  });
  it('should handle execute', () => {
    vi.spyOn(hrc, 'getEditor').mockReturnValue({
      commands: {
        setHorizontalRule: () => {
          return true;
        },
      },
    } as Editor);
    expect(hrc.execute(createState())).toBeDefined();
  });
  it('should handle waitForUserInput', () => {
    vi.spyOn(hrc, 'getEditor').mockReturnValue({
      commands: {
        setHorizontalRule: () => {
          return true;
        },
      },
    } as Editor);
    expect(hrc.waitForUserInput({} as EditorState)).toBeDefined();
  });
  it('should handle executeWithUserInput', () => {
    vi.spyOn(hrc, 'getEditor').mockReturnValue({
      commands: {
        setHorizontalRule: () => {
          return true;
        },
      },
    } as Editor);
    expect(hrc.executeWithUserInput({} as EditorState)).toBeFalsy();
  });
  it('should be handle cancel', () => {
    expect(hrc.cancel()).toBe(null);
  });
  it('should handle executeCustom', () => {
    vi.spyOn(hrc, 'getEditor').mockReturnValue({
      commands: {
        setHorizontalRule: () => {
          return true;
        },
      },
    } as Editor);
    expect(
      hrc.executeCustom({} as EditorState, {} as Transform, 1, 2)
    ).toBeDefined();
  });
});
