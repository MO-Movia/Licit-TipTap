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

import {
  ImageUploadPlaceholderPlugin,
  customEditorView,
  findImageUploadPlaceholder,
  uploadImageFiles,
} from './ImageUploadPlaceholderPlugin';
import { Schema } from '@tiptap/pm/model';
import { EditorState } from '@tiptap/pm/state';
import { createEditor, doc, p } from '../../test-utils/prosemirrorTestEnv';

import { EditorView } from '@tiptap/pm/view';
import { createMultimediaPMPlugin } from './index';
import { schema } from 'prosemirror-test-builder';

describe('image upload place holder plugin', () => {
  const plugin = createMultimediaPMPlugin();
  const editor = createEditor(doc(p('<cursor>')), {
    plugins: [plugin],
  });

  it('should handle uploadImageFiles', () => {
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
      readOnly: true,
      disabled: true,
    };
    const view: customEditorView = cusEdtView as customEditorView;
    const filex: File = new File([], 'NEW FILE');
    expect(uploadImageFiles(view, [filex], { x: 1, y: 2 })).toBeDefined();
  });
  it('should handle uploadImageFiles (case 2)', () => {
    const mockSchema = new Schema({
      nodes: {
        doc: { content: 'image' },
        text: {},
        image: {
          inline: true,
          attrs: {
            src: { default: '' },
            alt: { default: null },
          },
          group: 'inline',
          draggable: true,
          parseDOM: [
            {
              tag: 'img[src]',
              getAttrs(dom: string | HTMLElement) {
                if (typeof dom === 'string') {
                  return false;
                }
                return {
                  src: dom.getAttribute('src'),
                  alt: dom.getAttribute('alt'),
                };
              },
            },
          ],
          toDOM(node) {
            return ['img', { src: node.attrs.src, alt: node.attrs.alt || '' }];
          },
        },
      },
    });
    const state: EditorState = EditorState.create({
      schema: mockSchema,
      selection: editor.selection,
      plugins: [createMultimediaPMPlugin(), new ImageUploadPlaceholderPlugin()],
    });
    const view1 = new EditorView(document.querySelector('#editor'), {
      state,
    });
    const cusEdtView = {
      ...view1,
      readOnly: false,
      disabled: false,
      runtime: {
        uploadImage: () => Promise.resolve(true),
        canUploadImage: () => true,
      },
      posAtCoords: () => undefined,
    };
    const view: customEditorView = cusEdtView as unknown as customEditorView;
    const filex: File = new File([], 'NEW FILE', { type: 'image/png' });
    vi.useFakeTimers();
    expect(
      uploadImageFiles(view, [filex, filex], { x: 1, y: 2 })
    ).toBeDefined();
    vi.runAllTimers();
    // expect defered task not to fail
  });
  it('should handle uploadImageFiles (case 3)', () => {
    const mockSchema = new Schema({
      nodes: {
        doc: { content: 'image' },
        text: {},
        image: {
          inline: true,
          attrs: {
            src: { default: '' },
            alt: { default: null },
          },
          group: 'inline',
          draggable: true,
          parseDOM: [
            {
              tag: 'img[src]',
              getAttrs(dom: string | HTMLElement) {
                if (typeof dom === 'string') {
                  return false;
                }
                return {
                  src: dom.getAttribute('src'),
                  alt: dom.getAttribute('alt'),
                };
              },
            },
          ],
          toDOM(node) {
            return ['img', { src: node.attrs.src, alt: node.attrs.alt || '' }];
          },
        },
      },
    });

    const editorState = EditorState.create({
      schema: mockSchema,
      plugins: [createMultimediaPMPlugin(), new ImageUploadPlaceholderPlugin()],
    });

    const mockEditorView = {
      state: editorState,
      dispatch: vi.fn(),
      posAtCoords: () => {
        return {
          pos: 1,
          inside: 1,
        };
      },
      destroy: vi.fn(),
    };
    const customeditorView = {
      runtime: { canUploadImage: true, uploadImage: true },
      readOnly: false,
      disabled: false,

      ...mockEditorView,
    } as unknown as customEditorView;
    const mockFiles = [
      new File(['file1 content'], 'file1.jpeg', { type: 'image/jpeg' }),
      new File(['file2 content'], 'file2.gif', { type: 'image/gif' }),
      new File(['file3 content'], 'file3.png', { type: 'image/png' }),
    ];

    expect(
      uploadImageFiles(customeditorView, mockFiles, { x: 1, y: 2 })
    ).toBeDefined();
  });

  it('should handle uploadImageFiles if !imageType', () => {
    const mockSchema = new Schema({
      nodes: {
        doc: { content: 'paragraph+' },
        text: {},
        paragraph: {
          content: 'text*',
        },
      },
      marks: {
        bold: {},
        italic: {},
      },
    });

    const editorState = EditorState.create({
      schema: mockSchema,
      plugins: [createMultimediaPMPlugin(), new ImageUploadPlaceholderPlugin()],
    });

    const mockEditorView = {
      state: editorState,
      dispatch: vi.fn(),
      posAtCoords: () => {
        return {
          pos: 1,
          inside: 1,
        };
      },
      destroy: vi.fn(),
    };
    const customeditorView = {
      runtime: { canUploadImage: true, uploadImage: true },
      readOnly: false,
      disabled: false,

      ...mockEditorView,
    } as unknown as customEditorView;
    const mockFiles = [
      new File(['file1 content'], 'file1.jpeg', { type: 'image/jpeg' }),
      new File(['file2 content'], 'file2.gif', { type: 'image/gif' }),
      new File(['file3 content'], 'file3.png', { type: 'image/png' }),
    ];

    expect(
      uploadImageFiles(customeditorView, mockFiles, { x: 1, y: 2 })
    ).toBeFalsy();
  });

  it('should handle uploadImageFiles if files does not contain image filetype', () => {
    const mockSchema = new Schema({
      nodes: {
        doc: { content: 'image' },
        text: {},
        image: {
          inline: true,
          attrs: {
            src: { default: '' },
            alt: { default: null },
          },
          group: 'inline',
          draggable: true,
          parseDOM: [
            {
              tag: 'img[src]',
              getAttrs(dom: string | HTMLElement) {
                if (typeof dom === 'string') {
                  return false;
                }
                return {
                  src: dom.getAttribute('src'),
                  alt: dom.getAttribute('alt'),
                };
              },
            },
          ],
          toDOM(node) {
            return ['img', { src: node.attrs.src, alt: node.attrs.alt || '' }];
          },
        },
      },
    });

    const editorState = EditorState.create({
      schema: mockSchema,
      plugins: [createMultimediaPMPlugin(), new ImageUploadPlaceholderPlugin()],
    });

    const mockEditorView = {
      state: editorState,
      dispatch: vi.fn(),
      posAtCoords: () => {
        return {
          pos: 1,
          inside: 1,
        };
      },
      destroy: vi.fn(),
    };
    const customeditorView = {
      runtime: { canUploadImage: true, uploadImage: true },
      readOnly: false,
      disabled: false,

      ...mockEditorView,
    } as unknown as customEditorView;
    const mockFiles = [
      new File(['file1 content'], 'file1.txt', { type: 'image/txt' }),
      new File(['file2 content'], 'file2.txt', { type: 'image/txt' }),
    ];

    expect(
      uploadImageFiles(customeditorView, mockFiles, { x: 1, y: 2 })
    ).toBeFalsy();
  });

  it('should handle uploadImageFiles if plugins does not contain imageUploadPlaceholderPlugin', () => {
    const mockSchema = new Schema({
      nodes: {
        doc: { content: 'image' },
        text: {},
        image: {
          inline: true,
          attrs: {
            src: { default: '' },
            alt: { default: null },
          },
          group: 'inline',
          draggable: true,
          parseDOM: [
            {
              tag: 'img[src]',
              getAttrs(dom: string | HTMLElement) {
                if (typeof dom === 'string') {
                  return false;
                }
                return {
                  src: dom.getAttribute('src'),
                  alt: dom.getAttribute('alt'),
                };
              },
            },
          ],
          toDOM(node) {
            return ['img', { src: node.attrs.src, alt: node.attrs.alt || '' }];
          },
        },
      },
    });

    const editorState = EditorState.create({
      schema: mockSchema,
      plugins: [createMultimediaPMPlugin()],
    });

    const mockEditorView = {
      state: editorState,
      dispatch: vi.fn(),
      posAtCoords: () => {
        return {
          pos: 1,
          inside: 1,
        };
      },
      destroy: vi.fn(),
    };
    const customeditorView = {
      runtime: { canUploadImage: true, uploadImage: true },
      readOnly: false,
      disabled: false,

      ...mockEditorView,
    } as unknown as customEditorView;
    const mockFiles = [
      new File(['file1 content'], 'file1.jpeg', { type: 'image/jpeg' }),
      new File(['file2 content'], 'file2.gif', { type: 'image/gif' }),
      new File(['file3 content'], 'file3.png', { type: 'image/png' }),
    ];

    expect(
      uploadImageFiles(customeditorView, mockFiles, { x: 1, y: 2 })
    ).toBeFalsy();
  });

  it('should handle uploadImageFiles if poseAtCoords is null', () => {
    const mockSchema = new Schema({
      nodes: {
        doc: { content: 'image' },
        text: {},
        image: {
          inline: true,
          attrs: {
            src: { default: '' },
            alt: { default: null },
          },
          group: 'inline',
          draggable: true,
          parseDOM: [
            {
              tag: 'img[src]',
              getAttrs(dom: string | HTMLElement) {
                if (typeof dom === 'string') {
                  return false;
                }
                return {
                  src: dom.getAttribute('src'),
                  alt: dom.getAttribute('alt'),
                };
              },
            },
          ],
          toDOM(node) {
            return ['img', { src: node.attrs.src, alt: node.attrs.alt || '' }];
          },
        },
      },
    });

    const editorState = EditorState.create({
      schema: mockSchema,
      plugins: [createMultimediaPMPlugin(), new ImageUploadPlaceholderPlugin()],
    });

    const mockEditorView = {
      state: editorState,
      dispatch: vi.fn(),
      posAtCoords: () => null,
      destroy: vi.fn(),
    };
    const customeditorView = {
      runtime: { canUploadImage: true, uploadImage: true },
      readOnly: false,
      disabled: false,

      ...mockEditorView,
    } as unknown as customEditorView;
    const mockFiles = [
      new File(['file1 content'], 'file1.jpeg', { type: 'image/jpeg' }),
      new File(['file2 content'], 'file2.gif', { type: 'image/gif' }),
      new File(['file3 content'], 'file3.png', { type: 'image/png' }),
    ];

    expect(
      uploadImageFiles(customeditorView, mockFiles, { x: 1, y: 2 })
    ).toBeFalsy();
  });

  it('should handle uploadImageFiles if coords is null', () => {
    const mockSchema = new Schema({
      nodes: {
        doc: { content: 'image' },
        text: {},
        image: {
          inline: true,
          attrs: {
            src: { default: '' },
            alt: { default: null },
          },
          group: 'inline',
          draggable: true,
          parseDOM: [
            {
              tag: 'img[src]',
              getAttrs(dom: string | HTMLElement) {
                if (typeof dom === 'string') {
                  return false;
                }
                return {
                  src: dom.getAttribute('src'),
                  alt: dom.getAttribute('alt'),
                };
              },
            },
          ],
          toDOM(node) {
            return ['img', { src: node.attrs.src, alt: node.attrs.alt || '' }];
          },
        },
      },
    });

    const editorState = EditorState.create({
      schema: mockSchema,
      plugins: [createMultimediaPMPlugin(), new ImageUploadPlaceholderPlugin()],
    });

    const mockEditorView = {
      state: editorState,
      dispatch: vi.fn(),
      posAtCoords: () => {
        return {
          pos: 1,
          inside: 1,
        };
      },
      destroy: vi.fn(),
    };
    const customeditorView = {
      runtime: { canUploadImage: true, uploadImage: true },
      readOnly: false,
      disabled: false,

      ...mockEditorView,
    } as unknown as customEditorView;
    const mockFiles = [
      new File(['file1 content'], 'file1.jpeg', { type: 'image/jpeg' }),
      new File(['file2 content'], 'file2.gif', { type: 'image/gif' }),
      new File(['file3 content'], 'file3.png', { type: 'image/png' }),
    ];

    expect(
      uploadImageFiles(
        customeditorView,
        mockFiles,
        undefined as unknown as { x: number; y: number }
      )
    ).toBeDefined();
  });

  it('should handle uploadImageFiles (case 4)', () => {
    const mockSchema = new Schema({
      nodes: {
        doc: { content: 'image' },
        text: {},
        image: {
          inline: true,
          attrs: {
            src: { default: '' },
            alt: { default: null },
          },
          group: 'inline',
          draggable: true,
          parseDOM: [
            {
              tag: 'img[src]',
              getAttrs(dom: string | HTMLElement) {
                if (typeof dom === 'string') {
                  return false;
                }
                return {
                  src: dom.getAttribute('src'),
                  alt: dom.getAttribute('alt'),
                };
              },
            },
          ],
          toDOM(node) {
            return ['img', { src: node.attrs.src, alt: node.attrs.alt || '' }];
          },
        },
      },
    });

    const editorState = EditorState.create({
      schema: mockSchema,
      plugins: [createMultimediaPMPlugin(), new ImageUploadPlaceholderPlugin()],
    });

    const mockEditorView = {
      state: editorState,
      dispatch: vi.fn(),
      posAtCoords: () => {
        return {
          pos: 1,
          inside: 1,
        };
      },
      destroy: vi.fn(),
    };
    const customeditorView = {
      runtime: { canUploadImage: true, uploadImage: true },
      readOnly: false,
      disabled: false,

      ...mockEditorView,
    } as unknown as customEditorView;
    const mockFiles = [
      new File(['file1 content'], 'file1.jpeg', { type: 'image/jpeg' }),
      new File(['file2 content'], 'file2.gif', { type: 'image/gif' }),
      new File(['file3 content'], 'file3.png', { type: 'image/png' }),
    ];

    expect(
      uploadImageFiles(customeditorView, mockFiles, { x: 1, y: 2 })
    ).toBeDefined();
  });

  it('should not find Image Upload Placeholder', () => {
    const placeholder = {
      getState: () => undefined,
    } as unknown as ImageUploadPlaceholderPlugin;
    expect(
      findImageUploadPlaceholder(placeholder, {} as EditorState, {})
    ).toBeFalsy();
  });

  it('should handle apply', () => {
    const mockSchema = new Schema({
      nodes: {
        doc: { content: 'image' },
        text: {},
        image: {
          inline: true,
          attrs: {
            src: { default: '' },
            alt: { default: null },
          },
          group: 'inline',
          draggable: true,
          parseDOM: [
            {
              tag: 'img[src]',
              getAttrs(dom: string | HTMLElement) {
                if (typeof dom === 'string') {
                  return false;
                }
                return {
                  src: dom.getAttribute('src'),
                  alt: dom.getAttribute('alt'),
                };
              },
            },
          ],
          toDOM(node) {
            return ['img', { src: node.attrs.src, alt: node.attrs.alt || '' }];
          },
        },
      },
    });

    const plugin = new ImageUploadPlaceholderPlugin();
    const editorState = EditorState.create({
      schema: mockSchema,
      plugins: [createMultimediaPMPlugin(), plugin],
    });
    expect(() =>
      editorState.apply(editorState.tr.insert(0, p()))
    ).not.toThrow();
    expect(() =>
      editorState.apply(editorState.tr.setMeta(plugin, { add: { pos: 0 } }))
    ).not.toThrow();
    expect(() =>
      editorState.apply(editorState.tr.setMeta(plugin, { remove: { id: 0 } }))
    ).not.toThrow();
  });
});
