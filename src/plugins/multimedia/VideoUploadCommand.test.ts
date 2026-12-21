/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

vi.mock('./ui/Icon', () =>
  mockModule(() => ({
    __esModule: true,
    Icon: {
      get: vi.fn(() => null),
    },
  }))
);

import { VideoUploadCommand } from './VideoUploadCommand';
import { EditorState } from '@tiptap/pm/state';
import { schema } from 'prosemirror-schema-basic';
import { EditorView } from '@tiptap/pm/view';
import { Transform } from '@tiptap/pm/transform';
import { getEditorRuntime } from '../../commands/runtimePlugin';

import { createMultimediaPMPlugin } from './index';
import { createEditor, doc, p } from '../../test-utils/prosemirrorTestEnv';

import type { Mock } from 'vitest';
vi.mock('../../commands/runtimePlugin', () =>
  mockModule(() => ({
    getEditorRuntime: vi.fn(),
    createRuntimePlugin: vi.fn(() => ({})),
    RUNTIME_PLUGIN_KEY: {},
  }))
);
// Mock data
const plugin = createMultimediaPMPlugin();
const editor = createEditor(doc(p('<cursor>')), {
  plugins: [plugin],
});
const editorState = EditorState.create({
  schema: schema,
  selection: editor.selection,
  plugins: [createMultimediaPMPlugin()],
});

// Mock ProseMirror editor view
const dummyEditorview = {
  focused: true,
  runtime: undefined,
  readOnly: false,
  state: editorState,
  dispatch: vi.fn(),
  update: vi.fn(),

  dom: document.createElement('div'),

  focus: vi.fn(),
  hasFocus: vi.fn(),
};
describe('video upload command', () => {
  const videouploadcommand = new VideoUploadCommand();
  beforeEach(() => {
    vi.clearAllMocks();
  });
  it('should be defined', () => {
    expect(videouploadcommand).toBeDefined();
  });
  it('should handle isEnabled', () => {
    expect(videouploadcommand.isEnabled(editorState)).toBeFalsy();
  });
  it('should handle isEnabled when view is present', () => {
    expect(
      videouploadcommand.isEnabled(
        editorState,
        dummyEditorview as unknown as EditorView
      )
    ).toBeFalsy();
  });
  it('should handle isEnabled when  !canUploadVideo', () => {
    const dummyEditorview = {
      focused: true,
      runtime: {},
      readOnly: false,
      state: editorState,
      dispatch: vi.fn(),
      update: vi.fn(),
      dom: document.createElement('div'),
      focus: vi.fn(),
      hasFocus: vi.fn(),
    };
    (getEditorRuntime as unknown as Mock).mockReturnValue(
      dummyEditorview.runtime
    );
    expect(
      videouploadcommand.isEnabled(
        editorState,
        dummyEditorview as unknown as EditorView
      )
    ).toBeFalsy();
  });
  it('should handle isEnabled when  !uploadVideo', () => {
    const dummyEditorview = {
      focused: true,
      runtime: { canUploadVideo: () => undefined },
      readOnly: false,
      state: editorState,
      dispatch: vi.fn(),
      update: vi.fn(),
      dom: document.createElement('div'),
      focus: vi.fn(),
      hasFocus: vi.fn(),
    };
    (getEditorRuntime as unknown as Mock).mockReturnValue(
      dummyEditorview.runtime
    );
    expect(
      videouploadcommand.isEnabled(
        editorState,
        dummyEditorview as unknown as EditorView
      )
    ).toBeFalsy();
  });
  it('should handle isEnabled when !canUploadVideo and uploadVideo', () => {
    const dummyEditorview = {
      focused: true,
      runtime: { uploadVideo: () => undefined },
      readOnly: false,
      state: editorState,
      dispatch: vi.fn(),
      update: vi.fn(),
      dom: document.createElement('div'),
      focus: vi.fn(),
      hasFocus: vi.fn(),
    };
    (getEditorRuntime as unknown as Mock).mockReturnValue(
      dummyEditorview.runtime
    );
    expect(
      videouploadcommand.isEnabled(
        editorState,
        dummyEditorview as unknown as EditorView
      )
    ).toBeFalsy();
  });
  it('should handle isEnabled when !canUploadVideo and uploadVideo (case 2)', () => {
    const dummyEditorview = {
      focused: true,
      runtime: {
        uploadVideo: () => undefined,
        canUploadVideo: () => undefined,
      },
      readOnly: false,
      state: editorState,
      dispatch: vi.fn(),
      update: vi.fn(),
      dom: document.createElement('div'),
      focus: vi.fn(),
      hasFocus: vi.fn(),
    };
    (getEditorRuntime as unknown as Mock).mockReturnValue(
      dummyEditorview.runtime
    );
    expect(
      videouploadcommand.isEnabled(
        editorState,
        dummyEditorview as unknown as EditorView
      )
    ).toBeFalsy();
  });
  it('should handle isEnabled when canUploadVideo and uploadVideo', () => {
    const dummyEditorview = {
      focused: true,
      runtime: { uploadVideo: () => true, canUploadVideo: () => true },
      readOnly: false,
      state: editorState,
      dispatch: vi.fn(),
      update: vi.fn(),
      dom: document.createElement('div'),
      focus: vi.fn(),
      hasFocus: vi.fn(),
    };
    (getEditorRuntime as unknown as Mock).mockReturnValue(
      dummyEditorview.runtime
    );
    expect(
      videouploadcommand.isEnabled(
        editorState,
        dummyEditorview as unknown as EditorView
      )
    ).toBeTruthy();
  });
  it('should render label', () => {
    expect(videouploadcommand.renderLabel()).toBeNull();
  });
  it('should be active', () => {
    expect(videouploadcommand.isActive()).toBeTruthy();
  });
  it('should execute custom', () => {
    const mockTransform = {} as unknown as Transform;
    const mockState = null as unknown as EditorState;
    expect(videouploadcommand.executeCustom(mockState, mockTransform)).toBe(
      mockTransform
    );
  });
  it('should noop executeCustom', () => {
    const tr = {} as Transform;
    const command = new VideoUploadCommand();
    expect(command.executeCustom(null!, tr)).toBe(tr);
  });
  it('should noop executeCustomStyleForTable', () => {
    const tr = {} as Transform;
    const command = new VideoUploadCommand();
    expect(command.executeCustomStyleForTable(null!, tr)).toBe(tr);
  });
});
