/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Schema } from '@tiptap/pm/model';
import {
  EditorState,
  Plugin,
  TextSelection,
  Transaction,
} from '@tiptap/pm/state';
import { EditorView } from '@tiptap/pm/view';
import { CapcoMenuModel } from './capcoMenuModel';
import { CAPCO_PLUGIN_KEY, PARAGRAPH, TABLE, TABLE_FIGURE_CAPCO } from './constants';
import type { CapcoService, CapcoState } from './types';

function capcoState(portionMarking = 'U//TEST'): CapcoState {
  return {
    portionMarking,
    ism: {
      system: 'US',
      classification: { key: 'U', value: 'U' },
    },
  };
}

function createSchema() {
  return new Schema({
    nodes: {
      doc: { content: 'paragraph+' },
      paragraph: {
        content: 'text*',
        group: 'block',
        attrs: {
          capco: { default: null },
          objectMetaData: { default: null },
          isValidate: { default: true },
        },
        parseDOM: [{ tag: 'p' }],
        toDOM: () => ['p', 0],
      },
      text: { group: 'inline' },
    },
  });
}

function runtimePlugin(runtime: unknown) {
  return new Plugin({
    key: CAPCO_PLUGIN_KEY,
    state: {
      init: () => ({ runtime }),
      apply: (_tr, value) => value,
    },
  });
}

function createEditor(options: {
  runtime?: unknown;
  multiSelection?: boolean;
  close?: () => void;
  pos?: number;
  isCitation?: boolean;
  customCapcoListItems?: CapcoState[];
}) {
  const schema = createSchema();
  const paragraph = (text: string) =>
    schema.nodes.paragraph.create(null, schema.text(text));
  const doc = schema.nodes.doc.create(null, [
    paragraph('one'),
    paragraph('two'),
  ]);
  const selection = options.multiSelection
    ? TextSelection.create(doc, 1, 5)
    : TextSelection.create(doc, 1);
  const plugins = options.runtime === undefined ? [] : [runtimePlugin(options.runtime)];
  const state = EditorState.create({ schema, doc, selection, plugins });
  const dom = document.createElement('div');
  document.body.appendChild(dom);
  const view = new EditorView({ mount: dom }, { state });
  const model = new CapcoMenuModel({
    editorView: view,
    pos: options.pos ?? 1,
    close: options.close,
    isCitation: options.isCitation,
    customCapcoListItems: options.customCapcoListItems,
  });
  return { model, view, state, schema, dom };
}

function flushPromiseChain(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe('CapcoMenuModel', () => {
  afterEach(() => {
    document.body.textContent = '';
    vi.restoreAllMocks();
  });

  it('uses an empty custom list by default and keeps a supplied list', () => {
    const withoutList = createEditor({}).model;
    const custom = [capcoState()];
    const withList = createEditor({ customCapcoListItems: custom }).model;

    expect(withoutList._customCapcoListItems).toEqual([]);
    expect(withList._customCapcoListItems).toBe(custom);
  });

  it('builds default, system, and custom sections with separators', async () => {
    const custom = capcoState('U//CUSTOM');
    const service: CapcoService = {
      getCapco: vi.fn().mockResolvedValue([custom]),
      saveCapco: vi.fn(),
      openManagementDialog: vi.fn(),
    };
    const { model } = createEditor({ runtime: { capcoService: service } });

    const items = await model.buildMenuItems();

    expect(service.getCapco).toHaveBeenCalledTimes(1);
    expect(items).toHaveLength(9);
    expect(items.slice(0, 2).map((item) => item.label)).toEqual([
      'Edit...',
      'Clear',
    ]);
    expect(items[2]).toMatchObject({
      label: 'TBD - To be Determined',
      separatorBefore: true,
    });
    expect(items[8]).toMatchObject({
      label: 'U//CUSTOM',
      separatorBefore: true,
    });
    expect(model._customCapcoListItems).toEqual([custom]);
  });

  it('builds the menu without a runtime service', async () => {
    const { model } = createEditor({});

    const items = await model.buildMenuItems();

    expect(items).toHaveLength(8);
    expect(items[2].separatorBefore).toBe(true);
    expect(items.some((item) => item.id === undefined && item.separatorBefore)).toBe(
      false
    );
  });

  it('keeps the existing custom list and logs when fetching it fails', async () => {
    const error = new Error('service unavailable');
    const service: CapcoService = {
      getCapco: vi.fn().mockRejectedValue(error),
      saveCapco: vi.fn(),
      openManagementDialog: vi.fn(),
    };
    const existing = [capcoState('U//EXISTING')];
    const { model } = createEditor({
      runtime: { capcoService: service },
      customCapcoListItems: existing,
    });
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);

    const items = await model.buildMenuItems();

    expect(consoleError).toHaveBeenCalledWith('Error fetching data:', error);
    expect(model._customCapcoListItems).toBe(existing);
    expect(items.at(-1)).toMatchObject({
      label: 'U//EXISTING',
      separatorBefore: true,
    });
  });

  it('wires default menu actions', () => {
    const { model } = createEditor({});
    const onMenu = vi.spyOn(model, 'onCapcoMenuClicked').mockImplementation(() => undefined);
    const clear = vi.spyOn(model, 'clearCapcoMark').mockImplementation(() => undefined);
    const items = model.createDefaultMenu();

    items[0].onClick();
    items[1].onClick();

    expect(onMenu).toHaveBeenCalledWith('Edit...');
    expect(clear).toHaveBeenCalledTimes(1);
  });

  it('creates custom menu entries and wires primary/secondary actions', () => {
    const withMarking = capcoState('U//CUSTOM');
    const withoutMarking = { ...capcoState(), portionMarking: undefined };
    const { model } = createEditor({});
    const wrap = vi.spyOn(model, 'wrapItemWithCapco').mockImplementation(() => undefined);
    const remove = vi.spyOn(model, 'remoCapcoFromList').mockImplementation(() => undefined);

    expect(model.createCustomCapcoMenu()).toEqual([]);
    const items = model.createCustomCapcoMenu([
      null,
      withMarking,
      withoutMarking,
    ]);

    expect(items).toHaveLength(2);
    expect(items[0].label).toBe('U//CUSTOM');
    expect(items[1].label).toBe('');
    items[0].onClick();
    items[0].onSecondaryAction();
    items[1].onSecondaryAction();
    expect(wrap).toHaveBeenCalledWith(JSON.stringify(withMarking));
    expect(remove).toHaveBeenCalledWith('U//CUSTOM');
    expect(remove).toHaveBeenCalledWith('');
  });

  it('resolves the runtime service through the CAPCO plugin state', () => {
    const service: CapcoService = {
      getCapco: vi.fn(),
      saveCapco: vi.fn(),
      openManagementDialog: vi.fn(),
    };

    expect(createEditor({}).model.getcapcoRunTime()).toBeUndefined();
    expect(createEditor({ runtime: undefined }).model.getcapcoRunTime()).toBeUndefined();
    expect(createEditor({ runtime: {} }).model.getcapcoRunTime()).toBeUndefined();
    expect(
      createEditor({ runtime: { capcoService: service } }).model.getcapcoRunTime()
    ).toBe(service);
  });

  it('returns undefined from getCustomCapco when no service is available', async () => {
    await expect(createEditor({}).model.getCustomCapco()).resolves.toBeUndefined();
  });

  it('removes custom CAPCO entries for all list and runtime combinations', () => {
    const service: CapcoService = {
      getCapco: vi.fn(),
      saveCapco: vi.fn().mockResolvedValue(true),
      openManagementDialog: vi.fn(),
    };
    const items = [capcoState('U//ONE'), capcoState('U//TWO')];
    const { model } = createEditor({
      runtime: { capcoService: service },
      customCapcoListItems: items,
    });

    expect(model.removeCustomCapco('', items)).toBe(false);
    expect(service.saveCapco).not.toHaveBeenCalled();
    expect(model.removeCustomCapco('missing', items)).toBe(false);
    expect(items).toHaveLength(2);
    expect(model.removeCustomCapco('U//ONE', items)).toBe(false);
    expect(items.map((item) => item.portionMarking)).toEqual(['U//TWO']);
    expect(service.saveCapco).toHaveBeenCalledWith(items);

    const noRuntime = createEditor({ customCapcoListItems: items }).model;
    expect(noRuntime.removeCustomCapco('U//TWO', items)).toBe(false);
  });

  it('serializes system classifications with CUI/FOUO as dissemination controls', () => {
    const { model } = createEditor({});

    const cases = [
      ['U', []],
      ['CUI', ['CUI']],
      ['FOUO', ['FOUO']],
    ] as const;

    for (const [value, disseminationControls] of cases) {
      const parsed = JSON.parse(model.createJSON(value));
      expect(parsed.portionMarking).toBe(value);
      expect(parsed.ism.classification).toBe('U');
      expect(parsed.ism.disseminationControls).toEqual(disseminationControls);
    }
  });

  it('wires every fixed system menu entry to a CAPCO payload', () => {
    const { model } = createEditor({});
    const wrap = vi.spyOn(model, 'wrapItemWithCapco').mockImplementation(() => undefined);

    const items = model.createSystemCapcoMenu();
    expect(items.map((item) => item.id)).toEqual([
      'capco-tbd',
      'capco-u',
      'capco-c',
      'capco-s',
      'capco-ts',
      'capco-cui',
    ]);
    for (const item of items) {
      item.onClick();
    }

    expect(wrap).toHaveBeenCalledTimes(6);
    expect(wrap.mock.calls[5][0]).toContain('"portionMarking":"CUI"');
  });

  it('does nothing for citations when setting CAPCO', () => {
    const { model, view } = createEditor({ isCitation: true });
    const dispatch = vi.spyOn(view, 'dispatch');

    model.setCapco(null);

    expect(dispatch).not.toHaveBeenCalled();
  });

  it('sets CAPCO on a paragraph and closes/focuses after dispatch', async () => {
    const close = vi.fn();
    const { model, view, dom } = createEditor({ close });
    const dispatch = vi.spyOn(view, 'dispatch');
    const focus = vi.spyOn(view, 'focus').mockImplementation(() => undefined);
    const domDispatch = vi.spyOn(dom, 'dispatchEvent');

    model.setCapco(JSON.stringify(capcoState('U//NEW')));
    await flushPromiseChain();

    expect(domDispatch).toHaveBeenCalled();
    expect(dispatch).toHaveBeenCalledTimes(1);
    const tr = dispatch.mock.calls[0][0];
    expect(tr.getMeta('capcoChangedPos')).toEqual([0]);
    expect(tr.doc.firstChild.attrs.capco).toContain('U//NEW');
    expect(tr.doc.firstChild.attrs.isValidate).toBe(false);
    expect(close).toHaveBeenCalledTimes(1);
    expect(focus).toHaveBeenCalledTimes(1);
  });

  it('sets CAPCO on every selected paragraph in a multi-paragraph selection', () => {
    const { model, view } = createEditor({ multiSelection: true });
    const dispatch = vi.spyOn(view, 'dispatch');

    model.setCapco(null);

    const tr = dispatch.mock.calls[0][0];
    const positions = tr.getMeta('capcoChangedPos');
    expect(positions.length).toBeGreaterThan(0);
    for (const pos of positions) {
      expect(tr.doc.nodeAt(pos).type.name).toBe(PARAGRAPH);
      expect(tr.doc.nodeAt(pos).attrs.capco).toBeNull();
    }
  });

  it('does not focus a destroyed editor after dispatch', async () => {
    const { model, view } = createEditor({});
    vi.spyOn(view, 'dispatch');
    const focus = vi.spyOn(view, 'focus').mockImplementation(() => undefined);

    model.setCapco(null);
    view.destroy();
    await flushPromiseChain();

    expect(focus).not.toHaveBeenCalled();
  });

  it('corrects table and enhanced-capco click targets', () => {
    const { model, state } = createEditor({});
    type CorrectingModel = {
      correctNodeTarget: (
        node: unknown,
        pos: number
      ) => { node: unknown; pos: number };
    };
    const correcting = model as unknown as CorrectingModel;
    const tableNode = {
      type: { name: TABLE },
      nodeSize: 8,
    };
    const paragraphNode = { type: { name: PARAGRAPH }, nodeSize: 4 };
    const resolution = {
      index: () => 2,
      node: () => ({ child: () => tableNode }),
    };
    const mockedState = {
      selection: {
        $from: {
          depth: 1,
          before: () => 20,
        },
      },
      doc: {
        resolve: () => resolution,
      },
    };
    const originalView = model.props.editorView;
    model.props.editorView = {
      ...originalView,
      state: mockedState,
    } as unknown as EditorView;

    expect(correcting.correctNodeTarget(null, 5)).toEqual({
      node: tableNode,
      pos: 12,
    });

    resolution.node = () => ({ child: () => paragraphNode });
    expect(correcting.correctNodeTarget(null, 5)).toEqual({ node: null, pos: 5 });
    resolution.index = () => 1;
    expect(correcting.correctNodeTarget(null, 5)).toEqual({ node: null, pos: 5 });

    model.props.editorView = originalView;
    const capcoNode = { type: { name: TABLE_FIGURE_CAPCO } };
    expect(correcting.correctNodeTarget(capcoNode, 3).pos).toBe(3);
    expect(correcting.correctNodeTarget(paragraphNode, 3)).toEqual({
      node: paragraphNode,
      pos: 3,
    });
    expect(state.schema).toBeDefined();
  });

  it('returns the transaction unchanged when no clean enhanced figure parent exists', () => {
    const { model, state } = createEditor({});
    type DirtyModel = {
      markEnhancedTableFigureDirty: (
        tr: Transaction,
        state: EditorState,
        pos: number,
        type: unknown
      ) => Transaction;
      getParentByPosition: () => unknown;
    };
    const dirtyModel = model as unknown as DirtyModel;
    const tr = state.tr;

    vi.spyOn(dirtyModel, 'getParentByPosition').mockReturnValue(null);
    expect(dirtyModel.markEnhancedTableFigureDirty(tr, state, 0, null)).toBe(tr);

    vi.spyOn(dirtyModel, 'getParentByPosition').mockReturnValue({
      node: { attrs: { dirty: true } },
      pos: 0,
    });
    expect(dirtyModel.markEnhancedTableFigureDirty(tr, state, 0, null)).toBe(tr);
  });

  it('marks a clean enhanced figure parent dirty and can fall back to state.tr', () => {
    const { model, state } = createEditor({});
    type DirtyModel = {
      markEnhancedTableFigureDirty: (
        tr: Transaction,
        state: EditorState,
        pos: number,
        type: unknown
      ) => Transaction;
      getParentByPosition: () => unknown;
    };
    const dirtyModel = model as unknown as DirtyModel;
    const markedTr = { mark: true };
    const tr = {
      setNodeMarkup: vi.fn(() => markedTr),
    } as unknown as Transaction;
    vi.spyOn(dirtyModel, 'getParentByPosition').mockReturnValue({
      node: { attrs: { dirty: false, other: 1 } },
      pos: 4,
    });

    expect(dirtyModel.markEnhancedTableFigureDirty(tr, state, 0, null)).toBe(
      markedTr
    );
    expect(tr.setNodeMarkup).toHaveBeenCalledWith(4, null, {
      dirty: true,
      other: 1,
    });

    const fallbackTr = {
      setNodeMarkup: vi.fn(() => markedTr),
    } as unknown as Transaction;
    const fallbackState = { ...state, tr: fallbackTr } as EditorState;
    expect(
      dirtyModel.markEnhancedTableFigureDirty(
        null,
        fallbackState,
        0,
        null
      )
    ).toBe(markedTr);
    expect(fallbackTr.setNodeMarkup).toHaveBeenCalled();
  });

  it('closes the popup only when a close callback exists', () => {
    const close = vi.fn();
    createEditor({ close }).model.closePopUP();
    createEditor({}).model.closePopUP();

    expect(close).toHaveBeenCalledTimes(1);
  });

  it('clears CAPCO through the Clear menu action', () => {
    const { model } = createEditor({});
    const clear = vi.spyOn(model, 'clearCapcoMark').mockImplementation(() => undefined);

    model.onCapcoMenuClicked('Clear');

    expect(clear).toHaveBeenCalledTimes(1);
  });

  it('opens the management dialog without saving a cancelled result', async () => {
    const service: CapcoService = {
      getCapco: vi.fn(),
      saveCapco: vi.fn(),
      openManagementDialog: vi.fn().mockResolvedValue(null),
    };
    const close = vi.fn();
    const { model } = createEditor({ runtime: { capcoService: service }, close });
    const save = vi.spyOn(model, 'saveCapco');

    model.onCapcoMenuClicked('Edit...');
    await flushPromiseChain();

    expect(service.openManagementDialog).toHaveBeenCalledWith(null);
    expect(save).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('saves a custom CAPCO returned by the management dialog', async () => {
    const custom = capcoState('U//CUSTOM');
    const service: CapcoService = {
      getCapco: vi.fn(),
      saveCapco: vi.fn(),
      openManagementDialog: vi.fn().mockResolvedValue(custom),
    };
    const { model } = createEditor({ runtime: { capcoService: service } });
    const save = vi.spyOn(model, 'saveCapco').mockResolvedValue(true);

    model.onCapcoMenuClicked('Edit...');
    await flushPromiseChain();

    expect(save).toHaveBeenCalledWith(JSON.stringify(custom), []);
  });

  it('logs errors raised by the management dialog chain', async () => {
    const error = new Error('dialog failed');
    const service: CapcoService = {
      getCapco: vi.fn(),
      saveCapco: vi.fn(),
      openManagementDialog: vi.fn().mockRejectedValue(error),
    };
    const { model } = createEditor({ runtime: { capcoService: service } });
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);

    model.onCapcoMenuClicked('Edit...');
    await flushPromiseChain();

    expect(consoleError).toHaveBeenCalledWith(error);
  });

  it('dedupes, saves, and applies a custom CAPCO when saving succeeds', async () => {
    const incoming = capcoState('U//NEW');
    const existing = [capcoState('U//NEW'), capcoState('U//OTHER')];
    const service: CapcoService = {
      getCapco: vi.fn(),
      saveCapco: vi.fn().mockResolvedValue(true),
      openManagementDialog: vi.fn(),
    };
    const { model } = createEditor({ runtime: { capcoService: service } });
    const setCapco = vi.spyOn(model, 'setCapco').mockImplementation(() => undefined);
    const serialized = JSON.stringify(incoming);

    await expect(model.saveCapco(serialized, existing)).resolves.toBe(true);

    const savedList = service.saveCapco.mock.calls[0][0] as CapcoState[];
    expect(savedList.map((item) => item.portionMarking)).toEqual([
      'U//OTHER',
      'U//NEW',
    ]);
    expect(setCapco).toHaveBeenCalledWith(serialized);
  });

  it('does not apply CAPCO when saving fails or no runtime exists', async () => {
    const service: CapcoService = {
      getCapco: vi.fn(),
      saveCapco: vi.fn().mockResolvedValue(false),
      openManagementDialog: vi.fn(),
    };
    const { model } = createEditor({ runtime: { capcoService: service } });
    const setCapco = vi.spyOn(model, 'setCapco').mockImplementation(() => undefined);

    await expect(
      model.saveCapco(JSON.stringify(capcoState()), null)
    ).resolves.toBe(false);
    expect(setCapco).not.toHaveBeenCalled();

    const noRuntime = createEditor({}).model;
    expect(noRuntime.saveCapco(JSON.stringify(capcoState()), undefined)).toBeUndefined();
  });
});
