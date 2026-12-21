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
import {
  EditorState,
  TextSelection,
  Plugin,
  PluginKey,
} from '@tiptap/pm/state';
import { createMultimediaPMPlugin } from './index';
import { resolveImage } from './ui/resolveImage';
import * as resolveImageMod from './ui/resolveImage';
import { ImageSourceCommand } from './ImageSourceCommand';
import { ImageNodeView } from './ui/ImageNodeView';
import { Schema, Node } from '@tiptap/pm/model';
import { schema } from 'prosemirror-test-builder';
import {
  ImageUploadPlaceholderPlugin,
  uploadImageFiles,
  customEditorView,
} from './ImageUploadPlaceholderPlugin';
import { EditorView } from '@tiptap/pm/view';
import { ImageNodeSpec, getAttrs } from './ImageNodeSpec';
import { VideoNodeSpec } from './VideoNodeSpec';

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

import { EditorFocused } from './ui/CustomNodeView';

class TestPlugin extends Plugin {
  constructor() {
    super({
      key: new PluginKey('TestPlugin'),
    });
  }
}

const plugin = createMultimediaPMPlugin();
const editor = createEditor(doc(p('<cursor>')), {
  plugins: [plugin],
});
const view = editor.view;

const ImageArgs = {
  height: 400,
  id: '',
  src: 'https://images.pexels.com/photos/132472/pexels-photo-132472.jpeg?auto=compress&cs=tinysrgb&dpr=1&w=200&h=400',
  width: 200,
};

const state: EditorState = EditorState.create({
  schema: schema,
  selection: editor.selection,
  plugins: [createMultimediaPMPlugin()],
});
const newstate: EditorState = EditorState.create({
  schema: schema,
  selection: undefined,
  plugins: [createMultimediaPMPlugin()],
});

const selection = TextSelection.create(view.state.doc, 0, 0);
const tr = view.state.tr.setSelection(selection);
view.updateState(
  view.state.reconfigure({ plugins: [plugin, new TestPlugin()] })
);

view.dispatch(tr);
const newstate1: EditorState = EditorState.create({
  schema: schema,
  selection: selection,
  plugins: [createMultimediaPMPlugin()],
});
describe('MultimediaPlugin', () => {
  it('should handle Image', () => {
    const ImgSrcCmd = new ImageSourceCommand();

    ImgSrcCmd.executeWithUserInput(state, view.dispatch, view, ImageArgs);
    const enabled = ImgSrcCmd.__isEnabled(state);
    const enabledWithoutSelection = ImgSrcCmd.__isEnabled(newstate);
    const enabledWithSelection = ImgSrcCmd.__isEnabled(newstate1);
    const isEnabled = ImgSrcCmd.isEnabled(state);
    expect(enabled).toBeDefined();
    expect(enabledWithoutSelection).toBeDefined();
    expect(enabledWithSelection).toBeDefined();
    expect(isEnabled).toBeDefined();
  });

  it('ImageNodespec', () => {
    const img = document.createElement('img');
    img.src = '1200x800';
    img.setAttribute('align', 'left');
    const attrs = getAttrs(img) as { align?: string | null };
    expect(attrs?.align).toBe('left');
  });

  it('ImageNodespec (case 2)', () => {
    const img = document.createElement('img');
    img.src = '1200x800';
    img.style.cssFloat = 'left';
    const attrs = getAttrs(img) as { align?: string | null };
    expect(attrs?.align).toBe('left');
  });

  it('ImageNodespec (case 3)', () => {
    const img = document.createElement('img');
    img.src = '1200x800';
    img.style.cssFloat = 'right';
    const attrs = getAttrs(img) as { align?: string | null };
    expect(attrs?.align).toBe('right');
  });

  it('ImageNodespec (case 4)', () => {
    const img = document.createElement('img');
    img.src = '1200x800';
    img.style.display = 'block';
    const attrs = getAttrs(img) as { align?: string | null };
    expect(attrs?.align).toBe('block');
  });

  it('ImageNodeView', () => {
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
    expect(ImageNodeSpec.toDOM?.(node)).toEqual([
      'img',
      {
        align: null,
        alt: '',
        crop: null,
        height: 200,
        id: '',
        rotate: null,
        src: 'https://images.pexels.com/photos/132472/pexels-photo-132472.jpeg?auto=compress&cs=tinysrgb&dpr=1&w=200&h=400',
        title: '',
        width: 400,
      },
    ]);
  });
});

describe('Image Node View', () => {
  it('should handle View', () => {
    const MMplugin = createMultimediaPMPlugin();
    const editor = createEditor(doc(p('<cursor>')), {
      plugins: [MMplugin],
    });

    const schema = multimediaSchema(editor.schema);

    const modSchema = new Schema({
      nodes: schema.spec.nodes,
    });

    const effSchema = multimediaSchema(modSchema);
    const newNode = effSchema.node(effSchema.nodes.paragraph);
    const newruntime = {} as EditorFocused['runtime'];
    const foc = {
      focused: true,
      runtime: newruntime,
    };
    const editfoc = Object.assign(view, foc);

    const ImageNdView = new ImageNodeView(newNode, editfoc, () => 0, []);
    expect(ImageNdView).toBeTruthy();
    // Need to catch async errors from this call
    // ImageNdView.__renderReactComponent();
  });
  it('should handle image placeholder plugin', () => {
    const plugin = new ImageUploadPlaceholderPlugin();
    expect(plugin).toBeDefined();

    const editor = createEditor(doc(p('<cursor>')), {
      plugins: [plugin],
    });
    const state: EditorState = EditorState.create({
      schema: schema,
      selection: editor.selection,
      plugins: [plugin],
    });
    expect(state.plugins).toContain(plugin);
  });
});

describe('resolveImage (img instance)', () => {
  it('should resolve Image - Img Instance', async () => {
    const res = {
      complete: true,
      height: 400,
      naturalHeight: 400,
      naturalWidth: 200,
      src: 'https://images.pexels.com/photos/132472/pexels-photo-132472.jpeg?auto=compress&cs=tinysrgb&dpr=1&w=200&h=400',
      width: 200,
    };

    const isImgInsMock = vi.spyOn(resolveImageMod, 'isImgInstance');
    isImgInsMock.mockReturnValue(true);
    globalThis.document.createElement = (function (create) {
      return function (...args) {
        const element = create.apply(this, args);

        if (element.tagName === 'IMG') {
          setTimeout(() => {
            element.dispatchEvent(new Event('load'));
          }, 100);
        }
        return element as HTMLElement;
      };
    })(document.createElement);

    const resolved = await resolveImage(res.src);
    expect(resolved.src).toBe(res.src);
  });
});

describe('ImageEditor', () => {
  it('should handle image placeholder plugin (case 2)', () => {
    const plugin = new ImageUploadPlaceholderPlugin();
    const editor = createEditor(doc(p('<cursor>')), {
      plugins: [plugin],
    });
    const state: EditorState = EditorState.create({
      schema: schema,
      selection: editor.selection,
      plugins: [plugin],
    });
    expect(plugin).toBeDefined();
    expect(state.plugins).toContain(plugin);
  });

  it('should upload image files readonly and disabled true and runtime.canuploadimage true', () => {
    const state: EditorState = EditorState.create({
      schema: schema,
      selection: editor.selection,
      plugins: [createMultimediaPMPlugin()],
    });
    const view1 = new EditorView(document.querySelector('#editor'), {
      state,
    });
    const cusEdtView = {
      ...view1,
      runtime: { canUploadImage: () => true },
      readOnly: false,
      disabled: false,
    };
    const view: customEditorView = cusEdtView as customEditorView;

    const filex: File = new File([], 'NEW FILE');

    expect(uploadImageFiles(view, [filex], { x: 1, y: 2 })).toBeDefined();
  });

  it('should upload image files readonly and disabled true and runtime.canuploadimage true (case 2)', () => {
    const state: EditorState = EditorState.create({
      schema: schema,
      selection: editor.selection,
      plugins: [createMultimediaPMPlugin()],
    });
    const view1 = new EditorView(document.querySelector('#editor'), {
      state,
    });
    const cusEdtView = {
      ...view1,
      runtime: {},
      readOnly: false,
      disabled: false,
    };
    const view: customEditorView = cusEdtView as customEditorView;
    const filex: File = new File([], 'NEW FILE');

    expect(uploadImageFiles(view, [filex], { x: 1, y: 2 })).toBeDefined();
  });
});

describe('resolveImage', () => {
  it('should resolve Image - onLoad', async () => {
    const res = {
      complete: true,
      height: 400,
      naturalHeight: 400,
      naturalWidth: 200,
      src: 'https://images.pexels.com/photos/132472/pexels-photo-132472.jpeg?auto=compress&cs=tinysrgb&dpr=1&w=200&h=400',
      width: 200,
    };

    const resolved = await resolveImage(res.src);
    expect(resolved.src).toBe(res.src);
  });
});

describe('resolveImage (group 2)', () => {
  it('should resolve Image - onLoad offline', async () => {
    const res = {
      complete: true,
      height: 400,
      naturalHeight: 400,
      naturalWidth: 200,
      src: 'https://images.pexels.com/photos/132472/pexels-photo-132472.jpeg?auto=compress&cs=tinysrgb&dpr=1&w=200&h=400',
      width: 200,
    };

    const resolved = await resolveImage(res.src);
    expect(resolved.src).toBe(res.src);
  });
});

describe('Image Node View (group 2)', () => {
  it('should change attrs', () => {
    const MMplugin = createMultimediaPMPlugin();
    const editor = createEditor(doc(p('<cursor>')), {
      plugins: [MMplugin],
    });

    const schema = multimediaSchema(editor.schema);

    const modSchema = new Schema({
      nodes: schema.spec.nodes,
    });

    const effSchema = multimediaSchema(modSchema);
    const newNode = effSchema.node(effSchema.nodes.paragraph, {
      active: true,
      crop: false,
      rotate: false,
    });

    const dom = document.createElement('div');
    document.body.appendChild(dom);
    const view = new EditorView(
      { mount: dom },
      {
        state: state,
      }
    );

    const newState = EditorState.create({
      doc: schema.nodeFromJSON({
        type: 'doc',
        attrs: { layout: null, padding: null, width: null, counterFlags: null },
        content: [
          {
            type: 'paragraph',
            attrs: {
              align: null,
              color: null,
              id: null,
              indent: null,
              lineSpacing: null,
              paddingBottom: null,
              paddingTop: null,
            },
            content: [
              {
                type: 'image',
                attrs: {
                  align: null,
                  alt: '',
                  crop: false,
                  height: null,
                  rotate: false,
                  src: 'https://images.pexels.com/photos/132472/pexels-photo-132472.jpeg?auto=compress&cs=tinysrgb&dpr=1&w=200&h=400',
                  title: '',
                  width: null,
                  fitToParent: 0,
                },
              },
            ],
          },
        ],
      }),
      plugins: [createMultimediaPMPlugin()],
    });

    view.updateState(newState);

    const spyresolveImage = vi.spyOn(resolveImageMod, 'resolveImage');
    spyresolveImage.mockResolvedValue({
      complete: true,
      height: 200,
      naturalHeight: 10,
      naturalWidth: 10,
      src: 'https://images.pexels.com/photos/132472/pexels-photo-132472.jpeg?auto=compress&cs=tinysrgb&dpr=1&w=200&h=400',
      width: 150,
    });

    vi.doMock('./ui/ImageNodeView', () =>
      mockModule(() => ({
        myFunction: vi.fn().mockReturnValue(true),
      }))
    );
    const foc = {
      focused: true,
      readOnly: false,
      // Image Proxy
      canProxyImageSrc: (_src: string) => true,
      getProxyImageSrc: vi
        .fn()
        .mockReturnValue(Promise.resolve('http:image.png')),

      // Image Upload
      canUploadImage: () => true,
      uploadImage: vi.fn().mockResolvedValue({
        height: 200,
        id: 'Test-1',
        src: '',
        width: 150,
      }),
    };
    const editFoc = { ...editor.view, ...foc } as unknown as EditorFocused;
    const ImageNdView = new ImageNodeView(newNode, editFoc, () => 10, []);
    expect(ImageNdView).toBeTruthy();
  });
});
