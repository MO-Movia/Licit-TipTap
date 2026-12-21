/**
 * @license MIT
 * @copyright Copyright 2025 Modus Operandi Inc. All Rights Reserved.
 */

import { EditorState, TextSelection } from '@tiptap/pm/state';
import { Transform } from '@tiptap/pm/transform';
import { EditorView } from '@tiptap/pm/view';
import { UICommand } from '../../core';
import TableInsertCommand from './tableInsertCommand';
import { Schema } from '@tiptap/pm/model';
import { Editor } from '@tiptap/core';

vi.mock('../uiHost', () =>
  mockModule(() => ({
    getUiHost: vi.fn(() => ({
      promptTableGrid: vi.fn(() => Promise.resolve('mocked value')),
    })),
  }))
);

describe('TableInsertCommand', () => {
  let command;
  let editorState;
  let view;
  let dispatchMock;
  let viewMock;

  // Mock state and selection
  const mySchema = new Schema({
    nodes: {
      doc: {
        attrs: { lineSpacing: { default: 'test' } },
        content: 'block+',
      },
      paragraph: {
        attrs: { lineSpacing: { default: 'test' } },
        content: 'text*',
        group: 'block',
      },
      heading: {
        attrs: { lineSpacing: { default: 'test' } },
        content: 'text*',
        group: 'block',
        defining: true,
      },
      bullet_list: {
        content: 'list_item+',
        group: 'block',
      },
      list_item: {
        attrs: { lineSpacing: { default: 'test' } },
        content: 'paragraph',
        defining: true,
      },
      blockquote: {
        attrs: { lineSpacing: { default: 'test' } },
        content: 'block+',
        group: 'block',
      },
      text: {
        inline: true,
      },
    },
  });
  const dummyDoc = mySchema.node('doc', null, [
    mySchema.node('heading', { marks: [] }, [mySchema.text('Heading 1')]),
    mySchema.node('paragraph', { marks: [] }, [
      mySchema.text('This is a paragraph'),
    ]),
    mySchema.node('bullet_list', { marks: [] }, [
      mySchema.node('list_item', { marks: [] }, [
        mySchema.node('paragraph', { marks: [] }, [
          mySchema.text('List item 1'),
        ]),
      ]),
      mySchema.node('list_item', { marks: [] }, [
        mySchema.node('paragraph', { marks: [] }, [
          mySchema.text('List item 2'),
        ]),
      ]),
    ]),
    mySchema.node('blockquote', { marks: [] }, [
      mySchema.node('paragraph', { marks: [] }, [
        mySchema.text('This is a blockquote'),
      ]),
    ]),
  ]);

  beforeEach(() => {
    command = new TableInsertCommand();
    editorState = {
      doc: dummyDoc,
      schema: mySchema,
      selection: {
        from: 0,
        to: 0,
        $head: {
          depth: 1,
          node: vi.fn(() => ({ type: { spec: { tableRole: '' } } })),
        },
      },
    };
    view = {};
    // Create a mock for close method
  });

  it('should enable the command when the selection is valid', () => {
    editorState.selection = TextSelection.create(editorState.doc, 0, 0);

    const result = command.isEnabled(editorState);
    expect(result).toBe(true);
  });

  it('should disable the command if selection is inside a table', () => {
    editorState.selection = TextSelection.create(editorState.doc, 0, 0);
    editorState.selection.$head.depth = 1;
    editorState.selection.$head.node = vi.fn().mockReturnValueOnce({
      type: { spec: { tableRole: 'row' } },
    });
    const result = command.isEnabled(editorState);
    expect(result).toBe(false);
  });

  it('should return to if the target is not htnl element', () => {
    editorState.selection = {};

    const result = command.isEnabled(editorState);
    expect(result).toBe(false);
  });

  it('waitForUserInput should create a pop-up and resolve', async () => {
    const state = {
      plugins: [],
      selection: { from: 1, to: 2 },
      schema: { marks: { 'mark-text-color': 'mark-text-color' } },
      doc: {
        nodeAt: (_x) => {
          return { isAtom: true, isLeaf: true, isText: false };
        },
      },
      tr: {
        doc: {
          nodeAt: (_x) => {
            return { isAtom: true, isLeaf: true, isText: false, marks: [] };
          },
        },
      },
    } as unknown as EditorState;

    const parentMenu = document.createElement('div');
    parentMenu.id = 'parent-id';
    const anchor = document.createElement('div');
    parentMenu.appendChild(anchor);
    document.body.appendChild(parentMenu);
    Object.defineProperty(anchor, 'offsetParent', {
      value: parentMenu,
    });

    const _dispatch = vi.fn();
    const event_ = {
      currentTarget: anchor,
    } as unknown as Event;

    const editorview = {} as unknown as EditorView;

    const result = command.waitForUserInput(
      state,
      _dispatch,
      editorview,
      event_
    );

    await expect(result).resolves.toBe('mocked value');

    expect(parentMenu.isConnected).toBe(true);
    parentMenu.remove();
  });

  it('waitForUserInput should resolve with undefined if a prompt is pending', async () => {
    const eventMock = {
      currentTarget: document.createElement('div'),
      type: 'mouseenter',
    } as unknown as Event;
    command._pending = true;
    const result = await command.waitForUserInput(
      editorState,
      dispatchMock,
      viewMock,
      eventMock
    );
    expect(result).toBeUndefined();
  });

  it('should handle invalid target in waitForUserInput gracefully', async () => {
    const eventMock = {
      currentTarget: document.createElement('div'),
      type: 'mouseenter',
    } as unknown as Event;
    // Making the target null to simulate an invalid event
    Object.defineProperty(eventMock, 'currentTarget', {
      value: null,
      writable: true,
    });
    const result = await command.waitForUserInput(
      editorState,
      dispatchMock,
      viewMock,
      eventMock
    );
    expect(result).toBeUndefined();
  });

  it('should execute with user input', () => {
    const inputs = { rows: 3, cols: 3 };
    const insertTableMock = vi.fn().mockReturnValue(true);

    // Mock the getEditor function to return a mock editor
    UICommand.prototype.editor = {
      view: { focus: () => {}, dispatch: () => {} },
      commands: {
        redo: vi.fn(),
        setCellAttribute: vi.fn(),
        insertTable: insertTableMock,
      },
    } as unknown as Editor;

    const result = command.executeWithUserInput(
      editorState,
      undefined,
      view,
      inputs
    );

    expect(result).toBe(true);
    expect(insertTableMock).toHaveBeenCalledWith({ rows: 3, cols: 3 });
  });

  it('should return false if no user input is provided', () => {
    const result = command.executeWithUserInput(editorState);
    expect(result).toBe(false);
  });

  it('should detect and handle a mouse enter event', () => {
    const mouseEnterEvent = new MouseEvent('mouseenter');
    const result = command.shouldRespondToUIEvent(mouseEnterEvent);
    expect(result).toBe(true);
  });

  it('should not respond to non-mouseenter events', () => {
    const clickEvent = new MouseEvent('click');
    const result = command.shouldRespondToUIEvent(clickEvent);
    expect(result).toBe(false);
  });

  it('should handle cancel', () => {
    const result = command.cancel();
    expect(result).toBeNull();
  });

  it('should handle executeCustomStyleForTable', () => {
    const mockState = {} as EditorState;
    const mockTransform = {} as Transform;
    const result = command.executeCustomStyleForTable(mockState, mockTransform);
    expect(result).toBe(mockTransform);
  });

  describe('executeCustom', () => {
    it('should return the given Transform', () => {
      const mockTransform = {} as Transform;
      const result = command.executeCustom(editorState, mockTransform, 0, 1);
      expect(result).toBe(mockTransform);
    });
  });
});
