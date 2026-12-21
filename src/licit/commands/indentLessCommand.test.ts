/**
 * @license MIT
 * @copyright Copyright 2025 Modus Operandi Inc. All Rights Reserved.
 */

import { EditorState } from '@tiptap/pm/state';
import IndentLessCommand from './indentLessCommand';
import { Editor } from '@tiptap/core';
import { Transform } from '@tiptap/pm/transform';

describe('IndentLessCommand', () => {
  const hrc = new IndentLessCommand();
  it('should be defined', () => {
    expect(hrc).toBeDefined();
  });
  it('should be handle getEditor', () => {
    expect(hrc.getEditor()).toBeUndefined();
  });
  it('should be handle isEnabled', () => {
    expect(hrc.isEnabled({} as EditorState)).toBeTruthy();
  });
  it('should handle execute', () => {
    vi.spyOn(hrc, 'getEditor').mockReturnValue({
      commands: {
        outdent: () => {
          return true;
        },
      },
    } as Editor);
    expect(hrc.execute({} as EditorState)).toBeDefined();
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
