/**
 * @license MIT
 * @copyright Copyright 2025 Modus Operandi Inc. All Rights Reserved.
 * @file A generic Floating Menu ProseMirror Plugin
 *
 * The plugin is a pure presenter/dispatcher: it renders whichever
 * {@link FloatingMenuItem}s it is given (label, read-only visibility and
 * click callback are the whole contract) and knows nothing about what
 * the items do. Paragraph decorations are owned by the separate
 * {@link FloatingMenuDecorationsPlugin}; concrete default items and
 * slice/reference wiring live in `FloatingMenuDefaults`.
 */

import { EditorView } from '@tiptap/pm/view';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import type { Rect } from '../../commands/ui/rects';
import { getUiHost } from '../../licit/uiHost';
import type { UiHandle } from '../../licit/uiHost';
import {
  FloatingMenuContext,
  FloatingMenuItem,
  FloatingMenuItemProvider,
} from './model';

export const CMPluginKey = new PluginKey('floating-menu');

/** Options accepted by {@link FloatingMenuPlugin}. */
export interface FloatingMenuPluginOptions {
  /** Static items or a provider resolved each time the menu opens. */
  menuItems?: FloatingMenuItem[] | FloatingMenuItemProvider;
  /** Whether the editor is in read-only mode (hides items not flagged `showInReadOnly`). */
  isReadonly?: boolean;
}

export class FloatingMenuPlugin extends Plugin {
  _popUpHandle: UiHandle | null = null;
  _view: EditorView | null = null;
  menuItems?: FloatingMenuItem[] | FloatingMenuItemProvider;
  isReadonly: boolean;

  constructor(options: FloatingMenuPluginOptions = {}) {
    super({
      key: CMPluginKey,
      view: (view) => {
        const plugin = this as FloatingMenuPlugin;
        plugin._view = view;

        view.dom.addEventListener('pointerdown', (e) => {
          const targetEl = getClosestHTMLElement(e.target, '.float-icon');
          if (!targetEl) return;

          e.preventDefault();
          e.stopPropagation();

          const wrapper = getClosestHTMLElement(targetEl, '.pm-hamburger-wrapper');
          wrapper?.classList.add('popup-open');

          const pos = Number(targetEl.dataset.pos);
          openFloatingMenu(plugin, view, pos, targetEl);
        });

        // --- Alt + Right Click handler ---
        view.dom.addEventListener('contextmenu', (e: MouseEvent) => {
          if (e.altKey && e.button === 2 && view.editable) {
            e.preventDefault();
            e.stopPropagation();

            const pos = {
              x: e ? e.clientX : 0,
              y: e ? e.clientY : 0,
            };

            openFloatingMenu(plugin, view, undefined, undefined, pos);
          }
        });

        // --- Close popup on outside click ---
        const outsideClickHandler = (e: MouseEvent) => {
          const el = e.target as HTMLElement;
          if (
            plugin._popUpHandle &&
            !el.closest('.context-menu') &&
            !el.closest('.float-icon')
          ) {
            plugin._popUpHandle.close(null);
            plugin._popUpHandle = null;
          }
        };
        document.addEventListener('click', outsideClickHandler);
        return {};
      },
    });
    this.menuItems = options.menuItems;
    this.isReadonly = options.isReadonly ?? false;
  }
}

export function closeExistingPopup(plugin: FloatingMenuPlugin): void {
  if (plugin._popUpHandle) {
    plugin._popUpHandle.close(null);
  }
}

export function createOnCloseHandler(
  plugin: FloatingMenuPlugin,
  anchorEl?: HTMLElement
): () => void {
  return () => {
    plugin._popUpHandle = null;
    anchorEl?.closest('.pm-hamburger-wrapper')?.classList.remove('popup-open');
  };
}

/**
 * Resolves the plugin's configured items — either a static array or a
 * provider — each time the menu opens.
 */
async function resolveMenuItems(
  plugin: FloatingMenuPlugin,
  view: EditorView
): Promise<FloatingMenuItem[]> {
  const configured = plugin.menuItems;
  if (typeof configured === 'function') {
    return configured(view);
  }
  return configured ?? [];
}

export function openFloatingMenu(
  plugin: FloatingMenuPlugin,
  view: EditorView,
  pos?: number,
  anchorEl?: HTMLElement,
  contextPos?: { x: number; y: number }
) {
  closeExistingPopup(plugin);

  resolveMenuItems(plugin, view)
    .then((items) => {
      const ctx: FloatingMenuContext = {
        editorState: view.state,
        paragraphPos: pos,
        view,
        close: () => {
          plugin._popUpHandle?.close(null);
          plugin._popUpHandle = null;
        },
      };

      const ui = getUiHost(view.state);
      if (!ui?.openFloatingMenu) {
        createOnCloseHandler(plugin, anchorEl)();
        return;
      }

      plugin._popUpHandle =
        ui.openFloatingMenu({
          anchor: anchorEl ?? view.dom,
          contextPos,
          items,
          context: ctx,
          isReadonly: plugin.isReadonly,
          onClose: createOnCloseHandler(plugin, anchorEl),
        }) ?? null;
    })
    .catch((err) => {
      console.error('Failed to open floating menu:', err);
    });
}

export function addAltRightClickHandler(
  view: EditorView,
  plugin: FloatingMenuPlugin
) {
  view.dom.addEventListener('contextmenu', (e: MouseEvent) => {
    if (e.altKey && e.button === 2) {
      e.preventDefault();
      e.stopPropagation();

      const pos = view.posAtCoords({ left: e.clientX, top: e.clientY })?.pos;
      if (pos == null) return;

      openFloatingMenu(plugin, view, pos);
    }
  });
}

export function positionAboveOrBelow(anchorRect?: Rect, bodyRect?: Rect): Rect {
  if (!anchorRect) {
    return { x: 4, y: 4, w: 0, h: 0 };
  }

  const estimatedWidth = bodyRect && bodyRect.w > 0 ? bodyRect.w : 180;
  const estimatedHeight = bodyRect && bodyRect.h > 0 ? bodyRect.h : 220;


  const menuW = estimatedWidth;
  const menuH = estimatedHeight;

  // available space below/above relative to viewport
  const anchorBottom = anchorRect.y + anchorRect.h;
  const spaceBelow = window.innerHeight - anchorBottom;
  const spaceAbove = anchorRect.y;

  let y: number;
  let x: number;

  if (spaceBelow < menuH && spaceAbove > menuH) {
    y = anchorRect.y - menuH - 6; // small gap
  } else {
    y = anchorBottom + 6;
  }

  x = anchorRect.x;
  if (x + menuW > window.innerWidth - 6) {
    x = Math.max(6, window.innerWidth - menuW - 6);
  }


  x = Math.max(6, x);

  if (y < 6) y = 6;
  if (y + menuH > window.innerHeight - 6) {
    y = Math.max(6, window.innerHeight - menuH - 6);
  }

  return {
    x: Math.round(x),
    y: Math.round(y),
    w: Math.round(menuW),
    h: Math.round(menuH),
  };
}

export function getClosestHTMLElement(
  el: EventTarget | null,
  selector: string
): HTMLElement | null {
  if (!(el instanceof Element)) return null;
  const closest = el.closest(selector);
  return closest instanceof HTMLElement ? closest : null;
}

