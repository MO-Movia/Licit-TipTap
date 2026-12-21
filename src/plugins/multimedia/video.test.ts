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

import { createEditor, doc, p } from '../../test-utils/prosemirrorTestEnv';
import { EditorState } from '@tiptap/pm/state';
import { createMultimediaPMPlugin } from './index';
import { ImageNodeSpec } from './ImageNodeSpec';
import { VideoNodeSpec } from './VideoNodeSpec';
import { Schema, Node } from '@tiptap/pm/model';

/**
 * Builds a schema with the `image`/`video` node specs appended — mirrors
 * the node contribution {@link MultimediaExtension} makes through the
 * extension path.
 */
function multimediaSchema(base: Schema): Schema {
  return new Schema({
    nodes: base.spec.nodes.append({
      video: VideoNodeSpec,
      image: ImageNodeSpec,
    }),
    marks: base.spec.marks,
  });
}

import type { VideoEditorState } from './Types';
import { VideoSourceCommand } from './VideoSourceCommand';
import {
  CursorPlaceholderPlugin,
  showCursorPlaceholder,
  hideCursorPlaceholder,
  specFinder,
  isPlugin,
  resetInstance,
} from './CursorPlaceholderPlugin';
import { resolveVideo } from './ui/resolveVideo';
import { VideoNodeView, VideoViewBody } from './ui/VideoNodeView';
import { EditorView } from '@tiptap/pm/view';
import { EditorFocused } from './ui/CustomNodeView';

describe('Video Plugin - Test', () => {
  const plugin = createMultimediaPMPlugin();
  const editor = createEditor(doc(p('<cursor>')), {
    plugins: [plugin],
  });
  const view = editor.view;

  const schema = multimediaSchema(editor.schema);
  const state: EditorState = EditorState.create({
    schema: schema,
    selection: editor.selection,
    plugins: [createMultimediaPMPlugin()],
  });

  const attrs = {
    id: '',
    align: null,
    alt: '',
    crop: null,
    height: 113,
    rotate: null,
    src: 'https://www.youtube.com/embed/ru60J99ojJw',

    title: '',
    width: 200,
  };

  const veState: VideoEditorState = {
    id: attrs.id,
    src: attrs.src,
    width: attrs.width,
    height: attrs.height,
    validValue: true,
  };

  it('should Init VideoSourceCommand', () => {
    const cmd = new VideoSourceCommand().executeWithUserInput(
      state,
      view.dispatch,
      view,
      veState
    );
    const state1 = EditorState.create({
      doc: doc(p('Hello World!!')),
      schema: schema,
    });
    const dom = document.createElement('div');

    const editorView = new EditorView(
      { mount: dom },
      {
        state: state1,
      }
    );
    const enabled = new VideoSourceCommand().__isEnabled(state1, editorView);

    expect(cmd).toBeFalsy();
    expect(enabled).toBeTruthy();
  });

  it('should call promptUserInput', () => {
    expect(() => new VideoSourceCommand().promptUserInput()).toThrow(
      'Not implemented'
    );
  });

  it('should call waitforuserInput', async () => {
    const state2 = EditorState.create({
      doc: doc(p('Hello World!!')),
      schema: schema,
    });
    const dom = document.createElement('div');

    const editorView = new EditorView(
      { mount: dom },
      {
        state: state2,
      }
    );
    const wait = new VideoSourceCommand()
      .waitForUserInput(state, () => undefined, editorView)
      .then(() => true)
      .catch(() => false);
    // Headless: with no host UI registered the prompt resolves immediately.
    expect(await wait).toBeTruthy();
  });

  it('should showCursorPlaceholder', () => {
    const state: EditorState = EditorState.create({
      schema: schema,
      selection: editor.selection,
      plugins: [new CursorPlaceholderPlugin()],
    });
    const trans = showCursorPlaceholder(state);
    expect(trans).toBeDefined();
  });

  it('should call isPlugin', () => {
    const stateWithoutPlugin: EditorState = EditorState.create({
      schema: schema,
      selection: editor.selection,
      plugins: [],
    });
    expect(isPlugin(null, stateWithoutPlugin.tr)).toBe(true);
  });

  it('should resolve video', async () => {
    const res = {
      complete: true,
      height: 113,
      id: '',
      src: 'https://www.youtube.com/embed/ru60J99ojJw',
      width: 200,
    };

    const exp = await resolveVideo(veState);
    expect(exp).toStrictEqual(res);
  });

  it('should resolve video (case 2)', async () => {
    const nullsrcState: VideoEditorState = {
      id: attrs.id,
      src: '',
      width: attrs.width,
      height: attrs.height,
      validValue: true,
    };
    const res = {
      complete: true,
      height: 113,
      id: '',
      src: '',
      width: 200,
    };

    const exp = await resolveVideo(nullsrcState);
    expect(exp).toEqual(res);
  });

  it('should change on Resize', () => {
    const ResizeProp = {
      height: 200,
      onResizeEnd: () => undefined,
      src: '',
      width: 113,
      node: {
        attrs: {
          crop: undefined,
        },
      } as unknown as Node,
      getPos: () => 0,
      editorView: createEditor(doc(p('Hello')))
        .view as unknown as import('./ui/CustomNodeView').EditorFocused,
      decorations: [],
      dom: document.createElement('div'),
      selected: false,
      focused: false,
    };

    const VdoViewBody = new VideoViewBody(ResizeProp);
    expect(VdoViewBody.getScaleSize()).toBeDefined();
    VdoViewBody._renderInlineEditor();
    void VdoViewBody._resolveOriginalSize();
    VdoViewBody._onResizeEnd(250, 500);
    VdoViewBody._onChange({ align: 'right' });
    expect(
      VdoViewBody.getClipStyle(
        200,
        500,
        150,
        {
          width: 100,
          height: 200,
          left: 5,
          top: 1,
        },
        2,
        {
          width: 100,
          height: 200,
          complete: true,
        }
      )
    ).toBeDefined();
  });

  it('should wait For User Input - Video', () => {
    const node = {
      attrs: {
        id: '',
        align: null,
        alt: '',
        crop: null,
        height: 200,
        rotate: null,
        src: 'https://images.pexels.com/photos/132472/pexels-photo-132472.jpeg?auto=compress&cs=tinysrgb&dpr=1&w=200&h=400',

        title: '',
        width: 400,
      },
    } as unknown as Node;
    const videoNodeView = new VideoNodeView(
      node,
      view as unknown as EditorFocused,
      () => 0,
      []
    );
    videoNodeView.createDOMElement();
    videoNodeView.renderReactComponent();
    const img = document.createElement('img');
    videoNodeView._updateDOM(img);
    expect(videoNodeView).toBeDefined();
  });

  it('should hideCursorPlaceholder', () => {
    const state: EditorState = EditorState.create({
      schema: schema,
      selection: editor.selection,
      plugins: [new CursorPlaceholderPlugin()],
    });
    const trans = hideCursorPlaceholder(state);
    resetInstance();
    const tr2 = hideCursorPlaceholder(state);
    expect(trans).toBeTruthy();
    expect(tr2).toBeTruthy();
  });

  it('should plugin apply', () => {
    const state: EditorState = EditorState.create({
      schema: schema,
      selection: editor.selection,
      plugins: [new CursorPlaceholderPlugin()],
    });
    const tr = state.tr.setMeta(state.plugins[0], {
      add: {
        pos: 0,
      },
    });
    const s = state.apply(tr);
    s.applyTransaction(s.tr);

    const tr1 = state.tr.setMeta(state.plugins[0], {
      remove: {
        pos: 0,
      },
    });
    const s1 = state.apply(tr1);
    s1.applyTransaction(s1.tr);
    expect(s.tr).toBeDefined();
    expect(s1.tr).toBeDefined();
  });

  it('should call  specFinder', () => {
    const state: EditorState = EditorState.create({
      schema: schema,
      selection: editor.selection,
      plugins: [new CursorPlaceholderPlugin()],
    });
    const tr = specFinder(state.schema as unknown as { id: { name: string } });
    expect(tr).toBeFalsy();
  });
});

describe('Video Plugin - non-satisfying condition', () => {
  const plugin = createMultimediaPMPlugin();
  const editor = createEditor(doc(p('<cursor>')), {
    plugins: [plugin],
  });

  const schema = multimediaSchema(editor.schema);
  const state: EditorState = EditorState.create({
    schema: schema,
    selection: undefined,
    plugins: [],
  });

  it('should showCursorPlaceholder-else', () => {
    resetInstance();
    const trans = showCursorPlaceholder(state);
    expect(trans).toBeTruthy();
  });
});
