/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Extension, Node } from '@tiptap/core';
import type { Command, RawCommands } from '@tiptap/core';
import type { DOMOutputSpec, Node as PMNode } from '@tiptap/pm/model';

import { Plugin, PluginKey } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import { VideoNodeView } from './ui/VideoNodeView';
import { VIDEO } from './Constants';
import { VideoNodeSpec } from './VideoNodeSpec';
import { EditorFocused } from './ui/CustomNodeView';
import { ImageUploadCommand } from './ImageUploadCommand';
import { createToolbarButtonsPlugin } from '../../core';
import { ImageNodeView } from './ui/ImageNodeView';
import { ImageNodeSpec } from './ImageNodeSpec';

const IMAGE = 'image';

/** Plugin key for the multimedia plugin. */
export const MULTIMEDIA_PLUGIN_KEY = new PluginKey('MultimediaPlugin');

/**
 * Tiptap {@link Node} form of {@link ImageNodeSpec}. Preserves the
 * `image` inline node name, attribute names/defaults, and `img[src]`
 * parse/serialize behaviour for document compatibility.
 */
export const ImageNode = Node.create({
  name: IMAGE,
  group: 'inline',
  inline: true,
  draggable: true,
  addAttributes() {
    return {...ImageNodeSpec.attrs};
  },
  parseHTML() {
    return [...(ImageNodeSpec.parseDOM ?? [])];
  },
  renderHTML({node}: {node: PMNode}): DOMOutputSpec {
    return ImageNodeSpec.toDOM?.(node) ?? ['img', node.attrs];
  },
});

/**
 * Tiptap {@link Node} form of {@link VideoNodeSpec}. Preserves the
 * `video` inline node name, attribute names/defaults, and `iframe[src]`
 * parse/serialize behaviour for document compatibility.
 */
export const VideoNode = Node.create({
  name: VIDEO,
  group: 'inline',
  inline: true,
  draggable: true,
  addAttributes() {
    return {...VideoNodeSpec.attrs};
  },
  parseHTML() {
    return [...(VideoNodeSpec.parseDOM ?? [])];
  },
  renderHTML({node}: {node: PMNode}): DOMOutputSpec {
    return VideoNodeSpec.toDOM?.(node) ?? ['iframe', node.attrs];
  },
});

/**
 * Creates the raw ProseMirror plugin used by {@link MultimediaExtension}
 * — registers the {@link ImageNodeView} / {@link VideoNodeView} nodeViews.
 */
export function createMultimediaPMPlugin(): Plugin {
  const nodeViewPlugin = new Plugin({
    key: MULTIMEDIA_PLUGIN_KEY,
    props: {
      nodeViews: {
        [VIDEO]: bindVideoView,
        [IMAGE]: bindImageView,
      },
    },
  });
  return nodeViewPlugin;
}

/**
 * Tiptap extension for image/video support (ADR-0001).
 *
 * Replaces the legacy `MultimediaPlugin` PM-plugin class. It contributes
 * the `image` and `video` inline nodes (via {@link ImageNode} /
 * {@link VideoNode}) and registers the {@link ImageNodeView} /
 * {@link VideoNodeView} nodeViews via {@link createMultimediaPMPlugin}.
 */
export const MultimediaExtension = Extension.create({
  name: 'multimedia',

  addExtensions() {
    return [ImageNode, VideoNode];
  },

  addCommands() {
    return {
      /**
       * Runs {@link ImageUploadCommand.execute}, which opens the image
       * upload dialog and inserts the uploaded image.
       */
      uploadImage:
        (): Command =>
        ({state, dispatch, view}): boolean => {
          return Boolean(
            new ImageUploadCommand().execute(state, dispatch, view)
          );
        },
    } as Partial<RawCommands>;
  },

  addProseMirrorPlugins() {
    return [
      createMultimediaPMPlugin(),
      createToolbarButtonsPlugin('multimediaToolbarButtons', () => ({
        '[mms] Insert MultiMedia': [
          {
            'Upload image from computer': new ImageUploadCommand(),
          },
        ],
      })),
    ];
  },
});

/**
 * Compatibility factory preserving the legacy `new MultimediaPlugin()`
 * call shape. Returns a configured {@link MultimediaExtension}; register
 * the result in the editor's `extensions` array.
 */
export function MultimediaPlugin(): Extension {
  return MultimediaExtension.configure({});
}

export function bindVideoView(
  node: PMNode,
  view: EditorView,
  curPos: () => number
): VideoNodeView {
  return new VideoNodeView(node, view as EditorFocused, curPos, null);
}

export function bindImageView(
  node: PMNode,
  view: EditorView,
  curPos: () => number
): ImageNodeView {
  return new ImageNodeView(node, view as EditorFocused, curPos, null);
}
