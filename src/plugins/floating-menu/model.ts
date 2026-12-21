/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { EditorState } from '@tiptap/pm/state';
import { EditorView } from '@tiptap/pm/view';

export interface SliceModel {
  name: string;
  description: string;
  id: string;
  referenceType: string;
  source: string;
  from: string;
  to: string;
  ids: string[];
}

export interface FloatRuntime {
  createSlice(slice: SliceModel): Promise<SliceModel>;

  retrieveSlices(): Promise<SliceModel[]>;

  insertInfoIconFloat(): void;

  insertCitationFloat(): void;

  insertReference(): Promise<SliceModel>;

  isReadonly: boolean
}

/**
 * Context handed to a {@link FloatingMenuItem}'s `isEnabled`/`onClick`
 * callbacks when the menu opens and when an item is activated.
 */
export interface FloatingMenuContext {
  editorState: EditorState;
  paragraphPos?: number;
  view: EditorView;
  /** Closes the currently-open menu. */
  close: () => void;
}

/**
 * A single entry rendered by the floating menu. The menu itself is a
 * generic presenter/dispatcher — it does not know what any item does.
 */
export interface FloatingMenuItem {
  /** Optional stable render key; defaults to `label`. */
  id?: string;
  /** Text displayed in the menu. */
  label: string;
  /**
   * Invoked when the item is clicked. Items that only group children may
   * omit this callback.
   */
  onClick?: (ctx: FloatingMenuContext) => void;
  /** Optional child items rendered as a submenu by capable hosts. */
  items?: FloatingMenuItem[];
  /** Whether the item stays visible when the editor is read-only. */
  showInReadOnly?: boolean;
  /** Optional per-open enablement; items are enabled by default. */
  isEnabled?: (ctx: FloatingMenuContext) => boolean;
}

/**
 * Produces the menu's items at open time. May be synchronous or async
 * (e.g. to inspect the clipboard before deciding enablement).
 */
export type FloatingMenuItemProvider = (
  view: EditorView
) => FloatingMenuItem[] | Promise<FloatingMenuItem[]>;

/**
 * Request passed to a host/component renderer after the orchestrating
 * extension has positioned and opened its floating-menu shell.
 */
export interface FloatingMenuRenderRequest {
  /** Empty shell owned by the extension; render only inside this element. */
  element: HTMLElement;
  /** Items to render, including any nested child items. */
  items: FloatingMenuItem[];
  /** Context captured when the menu opened. */
  context: FloatingMenuContext;
  /** Whether the editor is in read-only mode. */
  isReadonly: boolean;
}

/**
 * Renders menu contents into the supplied shell. Returning a function uses
 * that function as the renderer-specific cleanup when the shell closes.
 */
export type FloatingMenuRenderer = (
  request: FloatingMenuRenderRequest
) => void | (() => void);
