/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 * @file Orchestrating floating-menu extension.
 *
 * This extension owns the complete floating-menu interaction model while
 * remaining headless: licit creates the hamburger decorations, trigger
 * handling, menu state, item resolution, and positioning shell; the host (or
 * a caller-provided renderer) owns the visual menu contents.
 */

import { computePosition, flip, offset, shift } from '@floating-ui/dom';
import { Extension } from '@tiptap/core';
import { FloatingMenuPlugin as TiptapFloatingMenuPlugin } from '@tiptap/extension-floating-menu';
import { Plugin, PluginKey, Selection } from '@tiptap/pm/state';
import type { EditorState } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import { getUiHost } from '../../licit/uiHost';
import { FloatingMenuDecorationsPlugin } from './FloatingMenuDecorationsPlugin';
import { createFloatingMenuDefaults } from './FloatingMenuDefaults';
import type { UrlConfig } from './FloatingMenuDefaults';
import { getClosestHTMLElement } from './FloatingMenuPlugin';
import type {
  FloatRuntime,
  FloatingMenuContext,
  FloatingMenuItem,
  FloatingMenuItemProvider,
  FloatingMenuRenderRequest,
  FloatingMenuRenderer,
} from './model';

/** Options accepted by {@link FloatingMenuExtension}. */
export interface FloatingMenuExtensionOptions {
  /**
   * Menu items or an async provider. When omitted and `sliceRuntime` is
   * configured, the default item set from `FloatingMenuDefaults` is used.
   */
  menuItems?: FloatingMenuItem[] | FloatingMenuItemProvider;
  /** Whether the editor is in read-only mode. */
  isReadonly?: boolean;
  /**
   * Hook invoked when the decorations plugin's view initializes (for
   * example, loading slices that drive `isDeco` flag icons). When
   * `sliceRuntime` is configured this defaults to the built-in slice loader.
   */
  onViewInit?: (view: EditorView) => void;
  /** Host-provided floating-menu/slice service; enables the default wiring. */
  sliceRuntime?: FloatRuntime;
  /** Optional URL configuration for reference pasting. */
  urlConfig?: UrlConfig;
  /**
   * Optional renderer for menu contents. When omitted, the editor's
   * registered UI host is asked to mount the menu inside the managed shell.
   */
  renderMenu?: FloatingMenuRenderer;
  /** Class applied to the managed floating-menu shell. */
  className?: string;
}

/**
 * Tiptap extension that provides the complete licit floating-menu feature.
 *
 * The extension internally uses Tiptap's floating-menu ProseMirror plugin for
 * generic shell positioning and lifecycle, but consumers only register this
 * one extension. Visual rendering is delegated through `renderMenu` or the
 * host's `mountFloatingMenu` method, preserving licit-tiptap's headless UI
 * boundary.
 */
export const FloatingMenuExtension =
  Extension.create<FloatingMenuExtensionOptions>({
    name: 'floatingMenu',

    addOptions() {
      return {
        menuItems: undefined,
        isReadonly: undefined,
        onViewInit: undefined,
        sliceRuntime: undefined,
        urlConfig: undefined,
        renderMenu: undefined,
        className: undefined,
      };
    },

    addProseMirrorPlugins() {
      const plugins: Plugin[] = [];
      let menuItems = this.options.menuItems;
      let onViewInit = this.options.onViewInit;
      let configuredReadonly = this.options.isReadonly;

      if (this.options.sliceRuntime) {
        const defaults = createFloatingMenuDefaults({
          sliceRuntime: this.options.sliceRuntime,
          urlConfig: this.options.urlConfig,
        });
        menuItems ??= defaults.items;
        onViewInit ??= (view: EditorView): void => {
          void defaults.loadSlices(view);
        };
        configuredReadonly ??= this.options.sliceRuntime.isReadonly;
        plugins.push(...defaults.keymap);
      }

      const menuPluginKey = new PluginKey('licit-floating-menu');
      const triggerPluginKey = new PluginKey('licit-floating-menu-trigger');
      const element = document.createElement('div');
      element.className = this.options.className ?? 'licit-floating-menu';
      element.style.visibility = 'hidden';
      element.style.opacity = '0';
      element.style.zIndex = '50001';

      let menuOpen = false;
      let menuOpening = false;
      let openSerial = 0;
      let currentView: EditorView | null = null;
      let currentAnchor: HTMLElement | null = null;
      let currentPoint: { x: number; y: number } | null = null;
      let rendererCleanup: (() => void) | null = null;

      /**
       * Resolve the configured item array or provider for this menu open.
       * @param view - Editor view passed to provider-based item sources.
       * @returns The configured menu items.
       */
      const resolveConfiguredMenuItems = async (
        view: EditorView
      ): Promise<FloatingMenuItem[]> => {
        if (typeof menuItems === 'function') {
          return menuItems(view);
        }
        return menuItems ?? [];
      };

      /**
       * Determine whether this editor should use read-only menu filtering.
       * @returns True when read-only filtering applies.
       */
      const isReadonlyMenu = (): boolean => configuredReadonly ?? false;

      /**
       * Recursively remove items that are hidden in read-only mode.
       * @param items - Items to filter.
       * @returns Items visible for the current mode.
       */
      const filterReadonlyItems = (
        items: FloatingMenuItem[]
      ): FloatingMenuItem[] => {
        if (!isReadonlyMenu()) {
          return items;
        }
        return items
          .filter((item) => item.showInReadOnly)
          .map((item) => ({
            ...item,
            items: item.items ? filterReadonlyItems(item.items) : undefined,
          }));
      };

      /**
       * Remove the active hamburger affordance and optionally install a new one.
       * @param anchor - Hamburger element to mark active, if any.
       */
      const setAnchor = (anchor: HTMLElement | null): void => {
        currentAnchor
          ?.closest('.pm-hamburger-wrapper')
          ?.classList.remove('popup-open');
        currentAnchor = anchor;
        currentAnchor
          ?.closest('.pm-hamburger-wrapper')
          ?.classList.add('popup-open');
      };

      /**
       * Invoke renderer cleanup and clear all rendered menu contents.
       */
      const unmountMenu = (): void => {
        rendererCleanup?.();
        rendererCleanup = null;
        element.replaceChildren();
      };

      /**
       * Mark the shell hidden and remove renderer/menu state without sending
       * another hide transaction.
       */
      const handleMenuHidden = (): void => {
        menuOpen = false;
        menuOpening = false;
        openSerial += 1;
        currentPoint = null;
        setAnchor(null);
        unmountMenu();
      };

      /**
       * Close the menu and ask Tiptap's floating-menu plugin to hide its shell.
       * @param dispatchHide - Whether to dispatch the plugin hide transaction.
       */
      const closeMenu = (dispatchHide = true): void => {
        openSerial += 1;
        if (!menuOpen && !menuOpening) {
          return;
        }
        menuOpen = false;
        menuOpening = false;
        currentPoint = null;
        setAnchor(null);
        unmountMenu();
        if (dispatchHide && currentView) {
          try {
            currentView.dispatch(
              currentView.state.tr.setMeta(menuPluginKey, 'hide')
            );
          } catch (_error) {
            // The editor may already be destroyed while a deferred close runs.
          }
        }
      };

      /**
       * Wrap leaf item callbacks so activation always closes the menu first.
       * Child items are wrapped recursively while grouping-only parents remain
       * renderer-driven.
       * @param items - Items visible for this open.
       * @param context - Context captured when the menu opened.
       * @returns Items with close-on-select click handlers.
       */
      const wrapItems = (
        items: FloatingMenuItem[],
        context: FloatingMenuContext
      ): FloatingMenuItem[] =>
        items.map((item) => ({
          ...item,
          onClick: item.onClick
            ? (): void => {
                closeMenu();
                item.onClick?.(context);
              }
            : undefined,
          items: item.items ? wrapItems(item.items, context) : undefined,
        }));

      /**
       * Render resolved items through the explicit renderer or registered host.
       * @param items - Wrapped items to render.
       * @param context - Floating-menu context for this open.
       * @param view - Current editor view.
       * @returns True when a renderer accepted the menu.
       */
      const mountMenu = (
        items: FloatingMenuItem[],
        context: FloatingMenuContext,
        view: EditorView
      ): boolean => {
        const request: FloatingMenuRenderRequest = {
          element,
          items,
          context,
          isReadonly: isReadonlyMenu(),
        };

        if (this.options.renderMenu) {
          const cleanup = this.options.renderMenu(request);
          rendererCleanup = typeof cleanup === 'function' ? cleanup : null;
          return true;
        }

        const handle = getUiHost(view.state)?.mountFloatingMenu?.(request);
        if (!handle) {
          return false;
        }
        rendererCleanup = (): void => {
          if (handle.destroy) {
            handle.destroy();
          } else {
            handle.close();
          }
        };
        return true;
      };

      /**
       * Create a virtual Floating UI reference for viewport coordinates.
       * @param point - Viewport point used as the positioning reference.
       * @returns A virtual reference accepted by Floating UI.
       */
      const createPointReference = (
        point: { x: number; y: number }
      ): Parameters<typeof computePosition>[0] => {
        const rect = {
          x: point.x,
          y: point.y,
          width: 0,
          height: 0,
          top: point.y,
          right: point.x,
          bottom: point.y,
          left: point.x,
          toJSON: () => ({}),
        } as DOMRect;
        return {
          getBoundingClientRect: () => rect,
        };
      };

      /**
       * Reposition the shell from Tiptap's selection anchor to the hamburger
       * or context-menu point that actually opened the menu.
       */
      const repositionToAnchor = (): void => {
        if (!menuOpen || !element.isConnected) {
          return;
        }
        const reference = currentAnchor ??
          (currentPoint ? createPointReference(currentPoint) : null);
        if (!reference) {
          return;
        }
        void computePosition(reference, element, {
          placement: 'bottom-end',
          strategy: 'fixed',
          middleware: [offset(4), flip(), shift({ padding: 8 })],
        }).then(({ x, y }) => {
          if (!menuOpen) {
            return;
          }
          Object.assign(element.style, {
            position: 'fixed',
            left: `${x}px`,
            top: `${y}px`,
          });
        });
      };

      /**
       * Schedule anchor correction after Tiptap has attached/positioned the shell.
       */
      const scheduleReposition = (): void => {
        requestAnimationFrame(() => repositionToAnchor());
      };

      /**
       * Find the nearest top-level paragraph position for a document position.
       * @param state - Current editor state.
       * @param pos - Document position to inspect.
       * @returns The paragraph node position, when one can be resolved.
       */
      const findParagraphPos = (
        state: EditorState,
        pos: number
      ): number | undefined => {
        try {
          const $pos = state.doc.resolve(pos);
          return $pos.depth > 0 ? $pos.before(1) : undefined;
        } catch (_error) {
          return undefined;
        }
      };

      /**
       * Resolve items, mount the host renderer, and open the managed shell.
       * @param view - Current editor view.
       * @param paragraphPos - Paragraph node position associated with the menu.
       * @param anchor - Hamburger element used as the visual anchor.
       * @param point - Viewport point used when no hamburger anchor exists.
       */
      const openMenu = (
        view: EditorView,
        paragraphPos?: number,
        anchor?: HTMLElement,
        point?: { x: number; y: number }
      ): void => {
        closeMenu();
        const serial = openSerial;
        menuOpening = true;
        resolveConfiguredMenuItems(view)
          .then((resolvedItems) => {
            if (serial !== openSerial || currentView !== view) {
              return;
            }
            const visibleItems = filterReadonlyItems(resolvedItems);
            if (!visibleItems.length) {
              menuOpening = false;
              return;
            }

            const context: FloatingMenuContext = {
              editorState: view.state,
              paragraphPos,
              view,
              close: () => closeMenu(),
            };
            const wrappedItems = wrapItems(visibleItems, context);
            if (!mountMenu(wrappedItems, context, view)) {
              menuOpening = false;
              console.error(
                'Floating menu did not open: no renderMenu callback or UI host mountFloatingMenu implementation is registered.'
              );
              return;
            }

            currentPoint = point ?? null;
            setAnchor(anchor ?? null);
            menuOpen = true;
            menuOpening = false;

            const tr = view.state.tr.setMeta(menuPluginKey, 'show');
            if (paragraphPos !== undefined) {
              try {
                tr.setSelection(
                  Selection.near(view.state.doc.resolve(paragraphPos), 1)
                );
              } catch (_error) {
                // Keep the existing selection when the captured position is stale.
              }
            }
            view.dispatch(tr);
            scheduleReposition();
          })
          .catch((error: unknown) => {
            menuOpening = false;
            console.error('Failed to open floating menu:', error);
          });
      };

      const triggerPlugin = new Plugin({
        key: triggerPluginKey,
        view: (view) => {
          currentView = view;

          const onPointerDown = (event: MouseEvent): void => {
            const icon = getClosestHTMLElement(event.target, '.float-icon');
            if (!icon) {
              return;
            }
            event.preventDefault();
            event.stopPropagation();
            const pos = Number(icon.dataset.pos);
            openMenu(
              view,
              Number.isFinite(pos) ? pos : undefined,
              icon
            );
          };

          const onContextMenu = (event: MouseEvent): void => {
            if (!event.altKey || event.button !== 2 || !view.editable) {
              return;
            }
            event.preventDefault();
            event.stopPropagation();
            const posAtCoords = view.posAtCoords({
              left: event.clientX,
              top: event.clientY,
            });
            openMenu(
              view,
              posAtCoords ? findParagraphPos(view.state, posAtCoords.pos) : undefined,
              undefined,
              { x: event.clientX, y: event.clientY }
            );
          };

          const onDocumentMouseDown = (event: MouseEvent): void => {
            if ((!menuOpen && !menuOpening) || !(event.target instanceof Node)) {
              return;
            }
            if (element.contains(event.target)) {
              return;
            }
            const target = event.target instanceof Element ? event.target : null;
            if (target?.closest('.float-icon')) {
              return;
            }
            closeMenu();
          };

          const onDocumentKeyDown = (event: KeyboardEvent): void => {
            if (event.key === 'Escape') {
              closeMenu();
            }
          };

          view.dom.addEventListener('pointerdown', onPointerDown);
          view.dom.addEventListener('contextmenu', onContextMenu);
          document.addEventListener('mousedown', onDocumentMouseDown, true);
          document.addEventListener('keydown', onDocumentKeyDown, true);

          return {
            destroy: (): void => {
              view.dom.removeEventListener('pointerdown', onPointerDown);
              view.dom.removeEventListener('contextmenu', onContextMenu);
              document.removeEventListener('mousedown', onDocumentMouseDown, true);
              document.removeEventListener('keydown', onDocumentKeyDown, true);
              if (currentView === view) {
                currentView = null;
              }
              closeMenu(false);
              unmountMenu();
            },
          };
        },
      });

      plugins.push(
        new FloatingMenuDecorationsPlugin({ onViewInit }),
        TiptapFloatingMenuPlugin({
          pluginKey: menuPluginKey,
          editor: this.editor,
          element,
          appendTo: () => document.body,
          shouldShow: () => menuOpen,
          options: {
            strategy: 'fixed',
            placement: 'bottom-start',
            offset: 4,
            flip: {
              fallbackPlacements: ['top-start', 'bottom-end', 'top-end'],
            },
            shift: { padding: 8 },
            onUpdate: repositionToAnchor,
            onHide: handleMenuHidden,
            onDestroy: () => {
              closeMenu(false);
              unmountMenu();
            },
          },
        }),
        triggerPlugin
      );
      return plugins;
    },
  });
