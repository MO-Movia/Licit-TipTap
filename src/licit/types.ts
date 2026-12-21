/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { EditorState } from '@tiptap/pm/state';
import { Transform } from '@tiptap/pm/transform';
import type { EditorUiHost } from './uiHost';

export type NodeSpec = {
  attrs?: Record<string, unknown>;
  content?: string;
  draggable?: boolean;
  group?: string;
  inline?: boolean;
  name?: string;
  defining?: boolean;
  parseDOM?: Record<string, unknown>[];
  toDOM?: (node) => (string | number | Record<string, unknown>)[];
};

export type MarkSpec = {
  attrs?: Record<string, unknown>;
  inline?: boolean;
  defining?: boolean;
  draggable?: boolean;
  excludes?: string;
  group?: string;
  inclusive?: boolean;
  name?: string;
  spanning?: boolean;
  parseDOM: Array<Record<string, unknown>>;
  toDOM: (node) => (string | number | Record<string, unknown>)[];
};

export type DirectEditorProps = {
  clipboardSerializer;
  dispatchTransaction: (tr: Transform) => void;
  editable: () => boolean;
  nodeViews;
  state: EditorState;
  transformPastedHTML: (html: string) => string;
  handleDOMEvents;
};

export type ImageLike = {
  height: number;
  id: string;
  src: string;
  width: number;
};

export type RecentColor = {
  id: number,
  color: string
};

export type EditorRuntime = {
  // Image Proxy
  canProxyImageSrc?: (src: string) => boolean;
  getProxyImageSrc?: (src: string) => Promise<string>;

  // Image Upload
  canUploadImage?: () => boolean;
  uploadImage?: (obj: Blob) => Promise<{ src: string }>;

  // Video
  canUploadVideo?: () => boolean;
  uploadVideo?: (obj: Blob) => Promise<{ src: string }>;
  getVideoSrc?: (id: string) => Promise<string>;

  // Document
  fetchCompleteDoc?: () => unknown;

  // Navigation
  goToInnerLinkSection?: (selectionId: unknown) => void;

  // Host-provided UI surfaces — see {@link EditorUiHost}. Absent surfaces
  // are no-ops, which is what keeps the editor headless.
  ui?: EditorUiHost;
};
