/**
 * @license MIT
 * @copyright Copyright 2025 Modus Operandi Inc. All Rights Reserved.
 */

import { Fragment, Node as PMNode, Schema, Slice } from '@tiptap/pm/model';
import { DecorationSet, EditorView } from '@tiptap/pm/view';

const mockOpenFloatingMenu = vi.fn();
const mockInsertReference = vi.fn();
const mockCreateKeyMapPlugin = vi.fn();
const mockCreateSliceManager = vi.fn();

vi.mock('../../licit/uiHost', () =>
  mockModule(() => ({
    getUiHost: () => ({ openFloatingMenu: mockOpenFloatingMenu }),
  }))
);

vi.mock('../referencing', () =>
  mockModule(() => ({
    insertReference: (...args: unknown[]) =>
      mockInsertReference(...args) as unknown,
  }))
);

vi.mock('./slice', () =>
  mockModule(() => ({
    createSliceManager: (...args: unknown[]) =>
      mockCreateSliceManager(...args) as unknown,
  }))
);

vi.mock('../../core', () =>
  mockModule(() => ({
    createKeyMapPlugin: (...args: unknown[]) =>
      mockCreateKeyMapPlugin(...args) as unknown,
    makeKeyMapWithCommon: (_name: string, key: string) => ({
      common: key,
      description: key,
    }),
  }))
);

import {
  getDefaultMenuItems,
  createFloatingMenuDefaults,
  clipboardHasData,
  clipboardHasProseMirrorData,
  copySelectionRich,
  createCitationHandler,
  createInfoIconHandler,
  createMenuCallbacks,
  createSliceObject,
  changeAttribute,
  createNewSlice,
  pasteAsReference,
  pasteFromClipboard,
  showReferences,
} from './FloatingMenuDefaults';
import {
  FloatingMenuPlugin,
  addAltRightClickHandler,
  closeExistingPopup,
  createOnCloseHandler,
  getClosestHTMLElement,
  openFloatingMenu,
  positionAboveOrBelow,
} from './FloatingMenuPlugin';
import {
  FloatingMenuDecorationsPlugin,
  getDecorations,
} from './FloatingMenuDecorationsPlugin';
import type { FloatRuntime } from './model';

import type { Mock } from 'vitest';
type MockSliceManager = {
  addCitation: Mock;
  addInfoIcon: Mock;
  addSliceToList: Mock;
  createSliceViaDialog: Mock;
  getDocumentSlices: Mock;
  getDocSlices: Mock;
  insertReference: Mock;
  isReadonly: boolean;
  setSliceAttrs: Mock;
  setSlices: Mock;
};

const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 0));

function createFloatingSchema(): Schema {
  return new Schema({
    nodes: {
      doc: { content: 'paragraph+' },
      paragraph: {
        content: 'text*',
        group: 'block',
        attrs: {
          objectId: { default: null },
          isDeco: { default: null },
        },
        toDOM: () => ['p', 0],
      },
      text: { group: 'inline' },
    },
    marks: {},
  });
}

function createMockSliceManager(): MockSliceManager {
  return {
    addCitation: vi.fn(),
    addInfoIcon: vi.fn(),
    addSliceToList: vi.fn(),
    createSliceViaDialog: vi.fn(),
    getDocumentSlices: vi.fn(),
    getDocSlices: vi.fn(),
    insertReference: vi.fn(),
    isReadonly: false,
    setSliceAttrs: vi.fn(),
    setSlices: vi.fn(),
  };
}

function createMockView(overrides: Record<string, unknown> = {}): EditorView {
  const schema = createFloatingSchema();
  const doc =
    overrides.doc ??
    schema.node('doc', null, [
      schema.node('paragraph', { objectId: 'p1' }, [schema.text('Hello')]),
    ]);
  const state = {
    doc,
    schema,
    selection: {
      empty: false,
      from: 1,
      to: 2,
      $from: { start: () => 1, depth: 1, before: () => 1 },
      $to: { end: () => (doc as PMNode).content.size, depth: 1 },
      content: () => ({
        content: {
          toJSON: () => ({}),
        },
        openStart: 0,
        openEnd: 0,
      }),
    },
    tr: {
      insertText: vi.fn().mockReturnThis(),
      replaceSelection: vi.fn().mockReturnThis(),
      setNodeMarkup: vi.fn().mockReturnThis(),
      setMeta: vi.fn().mockReturnThis(),
      scrollIntoView: vi.fn().mockReturnThis(),
    },
    ...((overrides.state as object) ?? {}),
  };
  const dom = document.createElement('div');
  return {
    state,
    dom,
    editable: true,
    hasFocus: vi.fn(() => false),
    focus: vi.fn(),
    dispatch: vi.fn(),
    posAtCoords: vi.fn(() => ({ pos: 5 })),
    docView: { node: { attrs: { objectMetaData: { name: 'Document Name' } } } },
    domObserver: undefined,
    ...overrides,
  } as unknown as EditorView;
}

describe('FloatingMenuDefaults', () => {
  it('should return default menu items', () => {
    const handlers = {
      enableCopy: () => true,
      enablePaste: () => true,
      enablePasteAsReference: () => false,
      enableCitationAndComment: () => true,
      enableTagAndInfoicon: () => true,
      copyRich: () => undefined,
      copyPlain: () => undefined,
      paste: () => undefined,
      pastePlain: () => undefined,
      pasteAsReference: () => undefined,
      createCitation: () => undefined,
      createInfoIcon: () => undefined,
      createSlice: () => undefined,
      showReferences: () => undefined,
      addComment: () => undefined,
      addTag: () => undefined,
    };

    const items = getDefaultMenuItems(handlers);
    expect(items.length).toBeGreaterThan(0);
    expect(items.map((item) => item.id)).toContain('copy');
    expect(items.map((item) => item.id)).toContain('paste');
    // read-only-visible items carry the flag
    expect(items.find((i) => i.id === 'comment')?.showInReadOnly).toBe(true);
    expect(items.find((i) => i.id === 'slice')?.showInReadOnly).toBe(true);
    expect(
      items.find((i) => i.id === 'citation')?.showInReadOnly
    ).toBeUndefined();
  });
});

describe('FloatingMenuPlugin helpers', () => {
  let mockSliceManager: MockSliceManager;
  let clipboardWriteText: Mock;
  let clipboardReadText: Mock;
  let deps: {
    sliceManager: never;
    urlConfig: { instanceUrl: string; referenceUrl: string };
  };

  beforeEach(() => {
    mockSliceManager = createMockSliceManager();
    mockCreateSliceManager.mockReturnValue(mockSliceManager);
    mockCreateKeyMapPlugin.mockImplementation((maps: unknown) => maps);
    mockOpenFloatingMenu.mockReset();
    mockInsertReference.mockReset();
    clipboardWriteText = vi.fn().mockResolvedValue(undefined);
    clipboardReadText = vi.fn().mockResolvedValue('plain clipboard text');
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        readText: clipboardReadText,
        writeText: clipboardWriteText,
      },
    });
    deps = {
      sliceManager: mockSliceManager as never,
      urlConfig: {
        instanceUrl: 'https://instance/',
        referenceUrl: 'https://ref/',
      },
    };
    vi.restoreAllMocks();
  });

  it('builds the default wiring: keymap, item provider and slice loader', () => {
    const defaults = createFloatingMenuDefaults({
      sliceRuntime: { isReadonly: false } as FloatRuntime,
      urlConfig: deps.urlConfig,
    });

    expect(defaults.keymap).toHaveLength(1);
    expect(typeof defaults.items).toBe('function');
    expect(typeof defaults.loadSlices).toBe('function');
  });

  it('runs the paste reference key command', async () => {
    mockSliceManager.createSliceViaDialog.mockResolvedValue(null);
    clipboardReadText.mockResolvedValue(
      JSON.stringify({ sliceModel: { id: 'slice-model-id' } })
    );
    const defaults = createFloatingMenuDefaults({
      sliceRuntime: { isReadonly: false } as FloatRuntime,
    });
    const [keyPlugin] = defaults.keymap as unknown as Array<{
      map: Record<string, unknown>;
    }>;
    const command = keyPlugin.map['Mod-Alt-v'] as (
      state: unknown,
      dispatch: unknown,
      view: EditorView
    ) => Promise<void> | boolean;

    await command(null, null, createMockView());
    await flushPromises();

    expect(mockSliceManager.createSliceViaDialog).toHaveBeenCalledWith({
      id: 'slice-model-id',
    });
  });

  it('copies rich text and closes the popup', async () => {
    const view = createMockView();
    const close = vi.fn();

    copySelectionRich(view, { close });
    await flushPromises();

    expect(clipboardWriteText).toHaveBeenCalled();
    expect(close).toHaveBeenCalled();
  });

  it('handles rich copy while focused and logs clipboard write failures', async () => {
    const view = createMockView({
      hasFocus: vi.fn(() => true),
    });
    clipboardWriteText.mockRejectedValue(new Error('write failed'));
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    copySelectionRich(view, { close: vi.fn() });
    await flushPromises();

    expect(view.hasFocus).toHaveBeenCalled();
    expect(view.focus).toHaveBeenCalledTimes(1);
    expect(consoleSpy).toHaveBeenCalledWith(
      'Clipboard write failed',
      expect.any(Error)
    );
  });

  it('skips rich copy when the selection is empty', () => {
    const view = createMockView({
      state: {
        selection: {
          empty: true,
        },
      },
    });
    const close = vi.fn();

    expect(copySelectionRich(view, { close })).toBeUndefined();
    expect(clipboardWriteText).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
  });

  it('creates a slice object from paragraph metadata and falls back to untitled', () => {
    const schema = createFloatingSchema();
    const doc = schema.node('doc', null, [
      schema.node('paragraph', { objectId: 'one' }, [
        schema.text('First text'),
      ]),
      schema.node('paragraph', { objectId: 'two' }, []),
    ]);
    const view = createMockView({ doc });

    const result = createSliceObject(view, {
      instanceUrl: 'https://instance/',
      referenceUrl: 'https://ref/',
    });

    expect(result.ids).toEqual(['one', 'two']);
    expect(result.from).toBe('one');
    expect(result.to).toBe('two');
    expect(result.source).toBeUndefined();
    expect(result.referenceType).toBe('https://ref/');
    expect(result.id).toContain('https://instance/');
    expect(result.name).toContain('First text');
  });

  it('pastes parsed slice JSON from the clipboard', async () => {
    const close = vi.fn();
    clipboardReadText.mockResolvedValue('{"content":[]}');
    const slice = new Slice(Fragment.empty, 0, 0);
    const fromJSONSpy = vi.spyOn(Slice, 'fromJSON').mockReturnValue(slice);
    const view = createMockView();

    await pasteFromClipboard(view, { close });

    expect(fromJSONSpy).toHaveBeenCalled();
    expect(view.state.tr.replaceSelection).toHaveBeenCalledWith(slice);
    expect(view.dispatch).toHaveBeenCalled();
    expect(close).toHaveBeenCalled();
  });

  it('pastes plain text from the clipboard', async () => {
    const close = vi.fn();
    clipboardReadText.mockResolvedValue('hello world');
    const view = createMockView();

    await pasteFromClipboard(view, { close });

    expect(view.state.tr.insertText).toHaveBeenCalledWith(
      'hello world',
      view.state.selection.from,
      view.state.selection.to
    );
    expect(view.dispatch).toHaveBeenCalled();
    expect(close).toHaveBeenCalled();
  });

  it('handles clipboard paste errors and still closes the popup', async () => {
    const close = vi.fn();
    clipboardReadText.mockRejectedValue(new Error('clipboard failed'));
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await pasteFromClipboard(createMockView(), { close });

    expect(consoleSpy).toHaveBeenCalled();
    expect(close).toHaveBeenCalled();
  });

  it('pastes as reference when slice creation succeeds', async () => {
    const close = vi.fn();
    mockSliceManager.createSliceViaDialog.mockResolvedValue({
      id: 'slice-id',
      source: 'slice-source',
      from: 'slice-from',
    });
    clipboardReadText.mockResolvedValue(
      JSON.stringify({ sliceModel: { id: 'slice-model-id' } })
    );
    const view = createMockView();

    await pasteAsReference(view, deps, { close });

    expect(mockSliceManager.createSliceViaDialog).toHaveBeenCalledWith({
      id: 'slice-model-id',
    });
    expect(mockInsertReference).toHaveBeenCalledWith(
      view,
      'slice-id',
      'slice-source',
      'Document Name',
      'slice-from'
    );
    expect(close).toHaveBeenCalled();
  });

  it('returns early when slice creation dialog is cancelled', async () => {
    const close = vi.fn();
    mockSliceManager.createSliceViaDialog.mockResolvedValue(null);
    clipboardReadText.mockResolvedValue(
      JSON.stringify({ sliceModel: { id: 'slice-model-id' } })
    );

    await pasteAsReference(createMockView(), deps, { close });

    expect(mockInsertReference).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalled();
  });

  it('handles missing slice dialog support in pasteAsReference', async () => {
    const close = vi.fn();
    clipboardReadText.mockResolvedValue(
      JSON.stringify({ sliceModel: { id: 'slice-model-id' } })
    );
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await pasteAsReference(
      createMockView(),
      { sliceManager: {} as never },
      { close }
    );

    expect(consoleSpy).toHaveBeenCalled();
    expect(close).toHaveBeenCalled();
  });

  it('reports whether the clipboard has any data or ProseMirror data', async () => {
    clipboardReadText.mockResolvedValue('content');
    await expect(clipboardHasData()).resolves.toBe(true);

    clipboardReadText.mockRejectedValue(new Error('no clipboard'));
    await expect(clipboardHasData()).resolves.toBe(false);

    clipboardReadText.mockResolvedValue('{"content":[]}');
    await expect(clipboardHasProseMirrorData()).resolves.toBe(true);

    clipboardReadText.mockResolvedValue('plain text');
    await expect(clipboardHasProseMirrorData()).resolves.toBe(false);

    clipboardReadText.mockResolvedValue('');
    await expect(clipboardHasProseMirrorData()).resolves.toBe(false);
  });

  it('builds paragraph decorations and side markers', () => {
    const schema = createFloatingSchema();
    const doc = schema.node('doc', null, [
      schema.node(
        'paragraph',
        {
          objectId: 'one',
          isDeco: { isSlice: true, isTag: true, isComment: true },
        },
        [schema.text('Decorated')]
      ),
    ]);
    const state = {
      doc,
    } as never;

    const decorations = getDecorations(doc, state);

    expect(decorations.find()).toHaveLength(2);
  });

  it('skips non-paragraph nodes and undecorated paragraphs', () => {
    const schema = createFloatingSchema();
    const doc = schema.node('doc', null, [
      schema.node('paragraph', { objectId: 'one' }, [schema.text('Plain')]),
    ]);

    const decorations = getDecorations(doc, { doc } as never);

    expect(decorations.find()).toHaveLength(1);
  });

  it('returns only paragraph decorations when non-paragraph nodes are present', () => {
    const schema = new Schema({
      nodes: {
        doc: { content: 'block+' },
        heading: {
          content: 'text*',
          group: 'block',
          toDOM: () => ['h1', 0],
        },
        paragraph: {
          content: 'text*',
          group: 'block',
          attrs: { isDeco: { default: null }, objectId: { default: null } },
          toDOM: () => ['p', 0],
        },
        text: { group: 'inline' },
      },
      marks: {},
    });
    const doc = schema.node('doc', null, [
      schema.node('heading', null, [schema.text('Heading')]),
      schema.node('paragraph', { objectId: 'one' }, [schema.text('Para')]),
    ]);

    const decorations = getDecorations(doc, { doc } as never);

    expect(decorations.find()).toHaveLength(1);
  });

  it('positions the popup using defaults and viewport clamping', () => {
    expect(positionAboveOrBelow()).toEqual({ x: 4, y: 4, w: 0, h: 0 });

    Object.defineProperty(globalThis, 'innerWidth', {
      configurable: true,
      value: 200,
    });
    Object.defineProperty(globalThis, 'innerHeight', {
      configurable: true,
      value: 180,
    });

    const anchored = positionAboveOrBelow(
      { x: 190, y: 170, w: 20, h: 20 },
      { x: 0, y: 0, w: 180, h: 220 }
    );

    expect(anchored.x).toBeGreaterThanOrEqual(6);
    expect(anchored.y).toBeGreaterThanOrEqual(6);
  });

  it('positions the popup above the anchor when there is not enough space below', () => {
    Object.defineProperty(globalThis, 'innerWidth', {
      configurable: true,
      value: 600,
    });
    Object.defineProperty(globalThis, 'innerHeight', {
      configurable: true,
      value: 500,
    });

    const anchored = positionAboveOrBelow(
      { x: 20, y: 300, w: 20, h: 20 },
      { x: 0, y: 0, w: 100, h: 250 }
    );

    expect(anchored.y).toBeLessThan(300);
  });

  it('uses default body size estimates when popup dimensions are missing', () => {
    Object.defineProperty(globalThis, 'innerWidth', {
      configurable: true,
      value: 220,
    });
    Object.defineProperty(globalThis, 'innerHeight', {
      configurable: true,
      value: 200,
    });

    const anchored = positionAboveOrBelow(
      { x: 0, y: 0, w: 10, h: 10 },
      { x: 0, y: 0, w: 0, h: 0 }
    );

    expect(anchored.x).toBe(6);
    expect(anchored.y).toBe(6);
  });

  it('creates menu callbacks with the expected enablement', () => {
    const view = createMockView();
    const callbacks = createMenuCallbacks(view, deps, false, true);

    expect(callbacks.enableCopy()).toBe(true);
    expect(callbacks.enablePaste()).toBe(false);
    expect(callbacks.enablePasteAsReference()).toBe(true);
    expect(callbacks.enableCitationAndComment()).toBe(true);
    expect(callbacks.enableTagAndInfoicon()).toBe(true);
  });

  it('wires menu action callbacks to their handlers', async () => {
    mockSliceManager.createSliceViaDialog.mockResolvedValue(null);
    mockSliceManager.insertReference.mockResolvedValue({
      id: 'ref-id',
      source: 'ref-source',
      from: 'ref-from',
    });
    clipboardReadText
      .mockResolvedValueOnce('plain callback text')
      .mockResolvedValueOnce(
        JSON.stringify({ sliceModel: { id: 'slice-model-id' } })
      );
    const view = createMockView();

    const callbacks = createMenuCallbacks(view, deps);

    callbacks.copyRich();
    await callbacks.paste();
    await callbacks.pasteAsReference();
    callbacks.createCitation();
    callbacks.createInfoIcon();
    callbacks.createSlice();
    await callbacks.showReferences();
    callbacks.addComment();
    callbacks.addTag();
    await flushPromises();

    expect(view.dispatch).toHaveBeenCalled();
    expect(mockSliceManager.addCitation).toHaveBeenCalled();
    expect(mockSliceManager.addInfoIcon).toHaveBeenCalled();
    expect(mockSliceManager.createSliceViaDialog).toHaveBeenCalled();
    expect(mockSliceManager.insertReference).toHaveBeenCalled();
  });

  it('closes an existing popup and clears popup-open on close', () => {
    const wrapper = document.createElement('div');
    wrapper.className = 'pm-hamburger-wrapper popup-open';
    const anchor = document.createElement('span');
    wrapper.appendChild(anchor);
    document.body.appendChild(wrapper);

    const plugin = new FloatingMenuPlugin({ isReadonly: false });
    plugin._popUpHandle = { close: vi.fn() };

    closeExistingPopup(plugin);
    expect(plugin._popUpHandle?.close).toHaveBeenCalledWith(null);

    const onClose = createOnCloseHandler(plugin, anchor);
    onClose();

    expect(plugin._popUpHandle).toBeNull();
    expect(wrapper.classList.contains('popup-open')).toBe(false);
  });

  it('opens a floating menu using supplied menu items', async () => {
    const plugin = new FloatingMenuPlugin({
      isReadonly: false,
      menuItems: [{ id: 'custom', label: 'Custom', onClick: vi.fn() }],
    });
    mockOpenFloatingMenu.mockReturnValue({ close: vi.fn() });

    openFloatingMenu(plugin, createMockView(), 9, undefined, { x: 1, y: 2 });
    await flushPromises();

    expect(mockOpenFloatingMenu).toHaveBeenCalledWith(
      expect.objectContaining({
        context: expect.objectContaining({ paragraphPos: 9 }),
        items: [
          { id: 'custom', label: 'Custom', onClick: expect.any(Function) },
        ],
        isReadonly: false,
        contextPos: { x: 1, y: 2 },
      })
    );
  });

  it('resolves items from an async provider', async () => {
    const provider = vi
      .fn()
      .mockResolvedValue([{ label: 'Provided', onClick: vi.fn() }]);
    const plugin = new FloatingMenuPlugin({
      menuItems: provider,
      isReadonly: true,
    });
    mockOpenFloatingMenu.mockReturnValue({ close: vi.fn() });
    const view = createMockView();

    openFloatingMenu(plugin, view);
    await flushPromises();

    expect(provider).toHaveBeenCalledWith(view);
    expect(mockOpenFloatingMenu).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [{ label: 'Provided', onClick: expect.any(Function) }],
        isReadonly: true,
      })
    );
  });

  it('handles errors while opening a floating menu', async () => {
    const plugin = new FloatingMenuPlugin({
      menuItems: () => Promise.reject(new Error('items failed')),
    });
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    openFloatingMenu(plugin, createMockView());
    await flushPromises();

    expect(consoleSpy).toHaveBeenCalled();
  });

  it('exposes a close callback on the menu context', async () => {
    const plugin = new FloatingMenuPlugin({
      menuItems: [{ label: 'X', onClick: vi.fn() }],
    });
    const handle = { close: vi.fn() };
    mockOpenFloatingMenu.mockReturnValue(handle);
    const view = createMockView();

    openFloatingMenu(plugin, view);
    await flushPromises();

    plugin._popUpHandle = handle;
    const ctx = mockOpenFloatingMenu.mock.calls[0][0].context;
    ctx.close();

    expect(handle.close).toHaveBeenCalledWith(null);
    expect(plugin._popUpHandle).toBeNull();
  });

  it('loads document slices and stores them', async () => {
    mockSliceManager.getDocumentSlices.mockResolvedValue(['slice-a']);
    const defaults = createFloatingMenuDefaults({
      sliceRuntime: { isReadonly: false } as FloatRuntime,
    });
    const view = createMockView();

    await defaults.loadSlices(view);

    expect(mockSliceManager.setSlices).toHaveBeenCalledWith(
      ['slice-a'],
      view.state
    );
    expect(mockSliceManager.setSliceAttrs).toHaveBeenCalledWith(view);
  });

  it('handles document slice loading failures', async () => {
    mockSliceManager.getDocumentSlices.mockRejectedValue(
      new Error('load failed')
    );
    const defaults = createFloatingMenuDefaults({
      sliceRuntime: { isReadonly: false } as FloatRuntime,
    });
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await defaults.loadSlices(createMockView());

    expect(consoleSpy).toHaveBeenCalled();
  });

  it('changes paragraph decoration attributes when a target node exists', () => {
    const view = createMockView({
      state: {
        doc: {
          nodeAt: vi.fn(() => ({
            attrs: {
              isDeco: { isSlice: false },
            },
          })),
        },
        selection: {
          $from: {
            before: () => 1,
          },
        },
        tr: {
          setNodeMarkup: vi.fn().mockReturnThis(),
        },
      },
    });

    changeAttribute(view);

    expect(view.state.tr.setNodeMarkup).toHaveBeenCalledWith(
      1,
      undefined,
      expect.objectContaining({
        isDeco: expect.objectContaining({ isSlice: true }),
      })
    );
    expect(view.dispatch).toHaveBeenCalled();
  });

  it('returns early when changeAttribute cannot find a node', () => {
    const view = createMockView({
      state: {
        doc: {
          nodeAt: vi.fn(() => null),
        },
        selection: {
          $from: {
            before: () => 1,
          },
        },
        tr: {
          setNodeMarkup: vi.fn(),
        },
      },
    });

    expect(changeAttribute(view)).toBeUndefined();
    expect(view.dispatch).not.toHaveBeenCalled();
  });

  it('creates a new slice, inserts references, and handles plugin shortcuts', async () => {
    mockSliceManager.createSliceViaDialog.mockResolvedValue({
      id: 'slice-id',
      source: 'slice-source',
      from: 'slice-from',
    });
    mockSliceManager.insertReference.mockResolvedValue({
      id: 'ref-id',
      source: 'ref-source',
      from: 'ref-from',
    });
    const baseView = createMockView();
    const view = createMockView({
      state: {
        ...baseView.state,
        doc: Object.assign(baseView.state.doc, {
          nodeAt: vi.fn(() => ({
            attrs: { isDeco: { isSlice: false } },
          })),
        }),
        tr: {
          ...baseView.state.tr,
          setNodeMarkup: vi.fn().mockReturnThis(),
        },
      },
    });

    createNewSlice(view, deps);
    await flushPromises();
    await showReferences(view, deps);
    await flushPromises();
    createInfoIconHandler(mockSliceManager);
    createCitationHandler(mockSliceManager);

    expect(mockSliceManager.addSliceToList).toHaveBeenCalled();
    expect(mockInsertReference).toHaveBeenCalledWith(
      view,
      'ref-id',
      'ref-source',
      'Document Name',
      'ref-from'
    );
    expect(mockSliceManager.addInfoIcon).toHaveBeenCalled();
    expect(mockSliceManager.addCitation).toHaveBeenCalled();
  });

  it('handles rejected slice actions gracefully', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const view = createMockView();

    mockSliceManager.createSliceViaDialog.mockRejectedValue(
      new Error('slice failed')
    );
    mockSliceManager.insertReference.mockRejectedValue(
      new Error('reference failed')
    );

    createNewSlice(view, deps);
    await flushPromises();
    await showReferences(view, deps);
    await flushPromises();

    expect(consoleSpy).toHaveBeenCalled();
  });

  it('finds the closest HTMLElement only for matching DOM targets', () => {
    const wrapper = document.createElement('div');
    wrapper.className = 'target';
    const child = document.createElement('span');
    wrapper.appendChild(child);

    expect(getClosestHTMLElement(null, '.target')).toBeNull();
    expect(getClosestHTMLElement({} as EventTarget, '.target')).toBeNull();
    expect(getClosestHTMLElement(child, '.target')).toBe(wrapper);
  });

  it('adds an alt-right-click handler that opens only when a position is found', async () => {
    const plugin = new FloatingMenuPlugin({
      menuItems: [{ label: 'X', onClick: vi.fn() }],
    });
    const view = createMockView({
      posAtCoords: vi
        .fn()
        .mockReturnValueOnce(undefined)
        .mockReturnValueOnce({ pos: 11 }),
    });
    mockOpenFloatingMenu.mockReturnValue({ close: vi.fn() });

    addAltRightClickHandler(view, plugin);
    view.dom.dispatchEvent(
      new MouseEvent('contextmenu', {
        altKey: true,
        bubbles: true,
        button: 2,
        clientX: 1,
        clientY: 2,
      })
    );
    view.dom.dispatchEvent(
      new MouseEvent('contextmenu', {
        altKey: true,
        bubbles: true,
        button: 2,
        clientX: 3,
        clientY: 4,
      })
    );
    await flushPromises();

    expect(mockOpenFloatingMenu).toHaveBeenCalledTimes(1);
  });
});

describe('FloatingMenuDecorationsPlugin', () => {
  it('covers decoration state transitions', () => {
    const schema = createFloatingSchema();
    const doc = schema.node('doc', null, [
      schema.node('paragraph', { objectId: 'one' }, [schema.text('A')]),
    ]);
    const plugin = new FloatingMenuDecorationsPlugin();
    const pluginState = plugin.spec.state.init({}, {
      doc,
    } as never) as { decorations: DecorationSet };
    vi.spyOn(DecorationSet.prototype, 'map').mockImplementation(
      function mapped() {
        return this as DecorationSet;
      }
    );

    const unchanged = plugin.spec.state.apply(
      {
        docChanged: false,
        mapping: {},
        doc,
      } as never,
      pluginState,
      null,
      { doc } as never
    ) as { decorations: DecorationSet };
    expect(unchanged.decorations).toBeDefined();

    const unchangedWithoutDecos = plugin.spec.state.apply(
      {
        docChanged: false,
        mapping: {},
        doc,
      } as never,
      { decorations: undefined },
      null,
      { doc } as never
    ) as { decorations: DecorationSet | undefined };
    expect(unchangedWithoutDecos.decorations).toBeUndefined();

    const rescanned = plugin.spec.state.apply(
      {
        doc,
        docChanged: true,
        getMeta: () => ({ forceRescan: true }),
        mapping: {},
        steps: [],
      } as never,
      pluginState,
      null,
      { doc } as never
    ) as { decorations: DecorationSet };
    expect(rescanned.decorations).toBeDefined();

    const rescannedByStep = plugin.spec.state.apply(
      {
        doc,
        docChanged: true,
        getMeta: () => undefined,
        mapping: {},
        steps: [{ toJSON: () => ({ stepType: 'replace' }) }],
      } as never,
      pluginState,
      null,
      { doc } as never
    ) as { decorations: DecorationSet };
    expect(rescannedByStep.decorations).toBeDefined();
    vi.spyOn(plugin, 'getState').mockReturnValue(pluginState);
    expect(plugin.spec.props.decorations.call(plugin, { doc })).toBe(
      pluginState.decorations
    );
  });
});

describe('FloatingMenuPlugin view handlers', () => {
  it('covers view event handlers', async () => {
    const schema = createFloatingSchema();
    const doc = schema.node('doc', null, [
      schema.node('paragraph', { objectId: 'one' }, [schema.text('A')]),
    ]);
    const plugin = new FloatingMenuPlugin({
      menuItems: [{ label: 'X', onClick: vi.fn() }],
    });

    const view = createMockView({ state: { doc } });
    mockOpenFloatingMenu.mockReturnValue({ close: vi.fn() });
    plugin.spec.view(view);

    const wrapper = document.createElement('span');
    wrapper.className = 'pm-hamburger-wrapper';
    const icon = document.createElement('span');
    icon.className = 'float-icon';
    icon.dataset.pos = '4';
    wrapper.appendChild(icon);
    view.dom.appendChild(wrapper);

    icon.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    view.dom.dispatchEvent(
      new MouseEvent('contextmenu', {
        altKey: true,
        bubbles: true,
        button: 2,
        clientX: 10,
        clientY: 20,
      })
    );
    await flushPromises();

    plugin._popUpHandle = { close: vi.fn() };
    const outside = document.createElement('div');
    document.body.appendChild(outside);
    outside.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    view.dom.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    view.editable = false;
    view.dom.dispatchEvent(
      new MouseEvent('contextmenu', {
        altKey: true,
        bubbles: true,
        button: 2,
        clientX: 10,
        clientY: 20,
      })
    );

    expect(mockOpenFloatingMenu).toHaveBeenCalled();
  });
});
