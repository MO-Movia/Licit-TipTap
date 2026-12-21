/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Editor } from '@tiptap/core';
import { StarterKit } from '@tiptap/starter-kit';
import ParagraphNodeSpec from '../../licit/specs/paragraphNodeSpec';
import { FloatingMenuExtension } from './FloatingMenuExtension';
import type { FloatingMenuExtensionOptions } from './FloatingMenuExtension';
import type { FloatingMenuRenderRequest } from './model';

const flushPromises = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, 0));

describe('FloatingMenuExtension', () => {
  let editor: Editor | undefined;

  afterEach(() => {
    editor?.destroy();
    editor = undefined;
    document.body.innerHTML = '';
  });

  /**
   * Create an editor with the orchestrating floating-menu extension.
   * @param options - Floating-menu extension options.
   * @returns The created editor.
   */
  function createEditor(options: FloatingMenuExtensionOptions): Editor {
    const host = document.createElement('div');
    document.body.appendChild(host);
    editor = new Editor({
      element: host,
      extensions: [
        StarterKit.configure({ paragraph: false }),
        ParagraphNodeSpec,
        FloatingMenuExtension.configure(options),
      ],
      content: '<p>Hello</p>',
    });
    return editor;
  }

  /**
   * Open the menu through the rendered paragraph hamburger.
   */
  async function openFromHamburger(): Promise<void> {
    const icon = document.querySelector('.float-icon');
    expect(icon).toBeInstanceOf(HTMLElement);
    icon?.dispatchEvent(
      new MouseEvent('pointerdown', { bubbles: true, cancelable: true })
    );
    await flushPromises();
  }

  it('opens the managed shell through the hamburger and renders supplied items', async () => {
    const onClick = vi.fn();
    const requests: FloatingMenuRenderRequest[] = [];
    createEditor({
      menuItems: [{ id: 'one', label: 'One', onClick }],
      renderMenu: (request) => {
        requests.push(request);
        const button = document.createElement('button');
        button.textContent = request.items[0]?.label ?? '';
        request.element.appendChild(button);
      },
    });

    await openFromHamburger();

    const shell = document.querySelector('.licit-floating-menu');
    expect(shell).toBeInstanceOf(HTMLElement);
    expect(shell?.parentElement).toBe(document.body);
    expect(shell?.textContent).toContain('One');
    expect(requests.length).toBe(1);
    expect(requests[0].context.paragraphPos).toBe(0);
  });

  it('closes before invoking a leaf item callback', async () => {
    const onClick = vi.fn();
    const requests: FloatingMenuRenderRequest[] = [];
    createEditor({
      menuItems: [{ id: 'one', label: 'One', onClick }],
      renderMenu: (request) => {
        requests.push(request);
      },
    });

    await openFromHamburger();
    requests[0].items[0].onClick?.(requests[0].context);
    await flushPromises();

    expect(onClick).toHaveBeenCalledWith(requests[0].context);
    expect(document.querySelector('.licit-floating-menu')).toBeNull();
  });

  it('preserves nested submenu items and wraps nested leaf callbacks recursively', async () => {
    const childClick = vi.fn();
    const requests: FloatingMenuRenderRequest[] = [];
    createEditor({
      menuItems: [
        {
          id: 'parent',
          label: 'Parent',
          items: [
            { id: 'child', label: 'Child', onClick: childClick },
          ],
        },
      ],
      renderMenu: (request) => {
        requests.push(request);
      },
    });

    await openFromHamburger();

    const parent = requests[0].items[0];
    expect(parent.onClick).toBeUndefined();
    expect(parent.items?.map((item) => item.label)).toEqual(['Child']);

    parent.items?.[0].onClick?.(requests[0].context);
    await flushPromises();

    expect(childClick).toHaveBeenCalledWith(requests[0].context);
    expect(document.querySelector('.licit-floating-menu')).toBeNull();
  });

  it('filters read-only-hidden items recursively', async () => {
    const requests: FloatingMenuRenderRequest[] = [];
    createEditor({
      isReadonly: true,
      menuItems: [
        { id: 'hidden', label: 'Hidden', onClick: vi.fn() },
        {
          id: 'parent',
          label: 'Parent',
          showInReadOnly: true,
          items: [
            { id: 'hidden-child', label: 'Hidden child', onClick: vi.fn() },
            {
              id: 'visible-child',
              label: 'Visible child',
              showInReadOnly: true,
              onClick: vi.fn(),
            },
          ],
        },
      ],
      renderMenu: (request) => {
        requests.push(request);
      },
    });

    await openFromHamburger();

    expect(requests[0].isReadonly).toBe(true);
    expect(requests[0].items.map((item) => item.label)).toEqual(['Parent']);
    expect(requests[0].items[0].items?.map((item) => item.label)).toEqual([
      'Visible child',
    ]);
  });

  it('closes on Escape and on outside pointer interaction', async () => {
    createEditor({
      menuItems: [{ id: 'one', label: 'One', onClick: vi.fn() }],
      renderMenu: () => undefined,
    });

    await openFromHamburger();
    expect(document.querySelector('.licit-floating-menu')).not.toBeNull();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await flushPromises();
    expect(document.querySelector('.licit-floating-menu')).toBeNull();

    await openFromHamburger();
    expect(document.querySelector('.licit-floating-menu')).not.toBeNull();

    document.body.dispatchEvent(
      new MouseEvent('mousedown', { bubbles: true, cancelable: true })
    );
    await flushPromises();
    expect(document.querySelector('.licit-floating-menu')).toBeNull();
  });

  it('resolves provider-based menu items for each open', async () => {
    const provider = vi.fn(() => [
      { id: 'provided', label: 'Provided', onClick: vi.fn() },
    ]);
    const requests: FloatingMenuRenderRequest[] = [];
    createEditor({
      menuItems: provider,
      renderMenu: (request) => {
        requests.push(request);
      },
    });

    await openFromHamburger();

    expect(provider).toHaveBeenCalledWith(editor.view);
    expect(requests[0].items[0].label).toBe('Provided');
  });

  it('uses slice-runtime defaults when they are configured', () => {
    const sliceRuntime = {
      createSlice: vi.fn(),
      retrieveSlices: vi.fn().mockResolvedValue([]),
      insertInfoIconFloat: vi.fn(),
      insertCitationFloat: vi.fn(),
      insertReference: vi.fn(),
      isReadonly: true,
    };

    createEditor({
      sliceRuntime,
      menuItems: [
        {
          id: 'visible-readonly',
          label: 'Visible readonly',
          showInReadOnly: true,
          onClick: vi.fn(),
        },
      ],
      onViewInit: vi.fn(),
      renderMenu: () => undefined,
    });

    expect(editor).toBeDefined();
  });

  it('does not mount when read-only filtering removes every item', async () => {
    const renderMenu = vi.fn();
    createEditor({
      isReadonly: true,
      menuItems: [{ id: 'hidden', label: 'Hidden', onClick: vi.fn() }],
      renderMenu,
    });

    await openFromHamburger();

    expect(renderMenu).not.toHaveBeenCalled();
    expect(document.querySelector('.licit-floating-menu')).toBeNull();
  });

  it('reports an error when neither a renderer nor a UI host is available', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    createEditor({
      menuItems: [{ id: 'one', label: 'One', onClick: vi.fn() }],
    });

    await openFromHamburger();

    expect(error).toHaveBeenCalledWith(
      'Floating menu did not open: no renderMenu callback or UI host mountFloatingMenu implementation is registered.'
    );
    expect(document.querySelector('.licit-floating-menu')).toBeNull();
  });

  it('logs provider failures without opening the shell', async () => {
    const failure = new Error('provider failed');
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    createEditor({
      menuItems: () => Promise.reject(failure),
      renderMenu: () => undefined,
    });

    await openFromHamburger();

    expect(error).toHaveBeenCalledWith('Failed to open floating menu:', failure);
    expect(document.querySelector('.licit-floating-menu')).toBeNull();
  });

  it('ignores pointerdown events outside hamburger icons and accepts invalid positions', async () => {
    const requests: FloatingMenuRenderRequest[] = [];
    createEditor({
      menuItems: [{ id: 'one', label: 'One', onClick: vi.fn() }],
      renderMenu: (request) => {
        requests.push(request);
      },
    });

    editor.view.dom.dispatchEvent(
      new MouseEvent('pointerdown', { bubbles: true, cancelable: true })
    );
    await flushPromises();
    expect(requests).toHaveLength(0);

    const icon = document.querySelector('.float-icon');
    icon.dataset.pos = 'not-a-number';
    icon.dispatchEvent(
      new MouseEvent('pointerdown', { bubbles: true, cancelable: true })
    );
    await flushPromises();

    expect(requests).toHaveLength(1);
    expect(requests[0].context.paragraphPos).toBeUndefined();
  });

  it('handles stale paragraph positions without preventing menu opening', async () => {
    const requests: FloatingMenuRenderRequest[] = [];
    createEditor({
      menuItems: [{ id: 'one', label: 'One', onClick: vi.fn() }],
      renderMenu: (request) => {
        requests.push(request);
      },
    });
    const icon = document.querySelector('.float-icon');
    icon.dataset.pos = '99999';

    icon.dispatchEvent(
      new MouseEvent('pointerdown', { bubbles: true, cancelable: true })
    );
    await flushPromises();

    expect(requests).toHaveLength(1);
    expect(document.querySelector('.licit-floating-menu')).not.toBeNull();
  });

  it('handles context-menu guards and opens from viewport coordinates', async () => {
    const requests: FloatingMenuRenderRequest[] = [];
    createEditor({
      menuItems: [{ id: 'one', label: 'One', onClick: vi.fn() }],
      renderMenu: (request) => {
        requests.push(request);
      },
    });

    const guarded = new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      button: 2,
    });
    editor.view.dom.dispatchEvent(guarded);
    await flushPromises();
    expect(requests).toHaveLength(0);

    editor.view.posAtCoords = vi.fn().mockReturnValue({ pos: 1, inside: 1 });
    editor.view.dom.dispatchEvent(
      new MouseEvent('contextmenu', {
        altKey: true,
        bubbles: true,
        button: 2,
        cancelable: true,
        clientX: 30,
        clientY: 40,
      })
    );
    await flushPromises();

    expect(requests).toHaveLength(1);
    expect(document.querySelector('.licit-floating-menu')).not.toBeNull();
  });

  it('keeps the menu open for shell and hamburger mouse events but not other nodes', async () => {
    createEditor({
      menuItems: [{ id: 'one', label: 'One', onClick: vi.fn() }],
      renderMenu: (request) => {
        const content = document.createElement('button');
        content.textContent = 'inside';
        request.element.appendChild(content);
      },
    });

    await openFromHamburger();
    const shell = document.querySelector('.licit-floating-menu');
    shell.dispatchEvent(
      new MouseEvent('mousedown', { bubbles: true, cancelable: true })
    );
    expect(document.querySelector('.licit-floating-menu')).not.toBeNull();

    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
    );
    expect(document.querySelector('.licit-floating-menu')).not.toBeNull();

    document.elementFromPoint = vi.fn().mockReturnValue(null);
    const icon = document.querySelector('.float-icon');
    icon.dispatchEvent(
      new MouseEvent('mousedown', { bubbles: true, cancelable: true })
    );
    expect(document.querySelector('.licit-floating-menu')).not.toBeNull();

    document.body.dispatchEvent(
      new MouseEvent('mousedown', { bubbles: true, cancelable: true })
    );
    await flushPromises();
    expect(document.querySelector('.licit-floating-menu')).toBeNull();
  });

  it('uses renderer cleanup when the shell closes', async () => {
    const cleanup = vi.fn();
    createEditor({
      menuItems: [{ id: 'one', label: 'One', onClick: vi.fn() }],
      renderMenu: () => cleanup,
    });

    await openFromHamburger();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

    expect(cleanup).toHaveBeenCalledTimes(1);
  });
});
