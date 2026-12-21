/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Schema } from '@tiptap/pm/model';
import { EditorState, TextSelection, Transaction } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import { StylesMenuModel } from './stylesMenuModel';
import type { CustomStyleCommand } from './CustomStyleCommand';
import type { Style } from './StyleRuntime';
import { getUiHost } from '../../licit/uiHost';
import {
  addStyleToList,
  getCustomStylesFromState,
  removeCustomStyleFromList,
} from './customStyle';
import { RESERVED_STYLE_NONE } from './CustomStyleNodeSpec';

vi.mock('../../licit/uiHost', () => ({
  getUiHost: vi.fn(),
}));

vi.mock('./customStyle', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./customStyle')>();
  return {
    ...actual,
    addStyleToList: vi.fn(),
    getCustomStylesFromState: vi.fn(),
    removeCustomStyleFromList: vi.fn(),
  };
});

function fakeCommand(
  name: string,
  style?: Style,
  overrides: Record<string, unknown> = {}
): CustomStyleCommand {
  return {
    _customStyle: style,
    _customStyleName: name,
    execute: vi.fn(() => true),
    jsonEditor: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  } as unknown as CustomStyleCommand;
}

function createSchema() {
  return new Schema({
    nodes: {
      doc: { content: 'block+' },
      paragraph: {
        content: 'text*',
        group: 'block',
        attrs: {
          styleName: { default: null },
          align: { default: null },
          lineSpacing: { default: null },
          paragraphSpacingAfter: { default: null },
          paragraphSpacingBefore: { default: null },
        },
        parseDOM: [{ tag: 'p' }],
        toDOM: () => ['p', 0],
      },
      ordered_list: {
        content: 'paragraph+',
        group: 'block',
        attrs: { styleName: { default: null } },
        parseDOM: [{ tag: 'ol' }],
        toDOM: () => ['ol', 0],
      },
      enhanced_table_figure_notes: {
        content: 'paragraph+',
        group: 'block',
        attrs: { styleName: { default: null } },
        parseDOM: [{ tag: 'notes' }],
        toDOM: () => ['notes', 0],
      },
      text: { group: 'inline' },
    },
  });
}

function createState(styleName?: string) {
  const schema = createSchema();
  const paragraph = schema.nodes.paragraph.create(
    { styleName },
    schema.text('content')
  );
  const doc = schema.nodes.doc.create(null, paragraph);
  return EditorState.create({
    schema,
    doc,
    selection: TextSelection.create(doc, 1, 4),
  });
}

function createModel(overrides: Record<string, unknown> = {}) {
  const editorState = createState('Applied');
  const editorView = {
    dispatch: vi.fn(),
    focus: vi.fn(),
    disabled: false,
  } as unknown as EditorView;
  const props = {
    dispatch: vi.fn(),
    editorState,
    editorView,
    ...overrides,
  };
  return {
    model: new StylesMenuModel(props),
    props,
    editorState,
    editorView,
  };
}

function flushPromiseChain(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe('StylesMenuModel behavior', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getCustomStylesFromState).mockReturnValue([]);
    vi.mocked(removeCustomStyleFromList).mockImplementation((styles, name) =>
      styles.filter((style) => style.styleName !== name)
    );
    vi.mocked(addStyleToList).mockImplementation((style) => (style ? [style] : []));
  });

  it('returns null when opening without a host and closes any existing menu', () => {
    vi.mocked(getUiHost).mockReturnValue(undefined);
    const { model } = createModel();

    expect(model.openMenu(document.createElement('button'))).toBeNull();
    expect(() => model.close()).not.toThrow();

    const firstHandle = { close: vi.fn() };
    const secondHandle = { close: vi.fn() };
    const openStylesMenu = vi
      .fn()
      .mockReturnValueOnce(firstHandle)
      .mockReturnValueOnce(secondHandle);
    vi.mocked(getUiHost).mockReturnValue({ openStylesMenu });

    expect(model.openMenu()).toBe(firstHandle);
    expect(model.openMenu(document.createElement('button'))).toBe(secondHandle);
    expect(firstHandle.close).toHaveBeenCalledTimes(1);
    model.close();
    expect(secondHandle.close).toHaveBeenCalledTimes(1);
    expect(model._menuHandle).toBeNull();

    const onClose = openStylesMenu.mock.calls[1][0].onClose;
    onClose();
    expect(model._menuHandle).toBeNull();
  });

  it('builds static and style rows and executes their commands', () => {
    const onCommand = vi.fn();
    const pinned = fakeCommand(null);
    const trailing = fakeCommand(undefined);
    const style: Style = { styleName: 'Body', styles: { fontSize: '12.5' } };
    const styleCommand = fakeCommand('Body', style);
    const { model, props, editorState, editorView } = createModel({
      onCommand,
      staticCommand: [
        { clearstyle: pinned, editall: trailing },
      ],
      commandGroups: [{ Body: styleCommand }],
    });
    (props.editorView as { disabled: boolean }).disabled = true;

    const items = model.buildMenuItems();

    expect(items.map((item) => item.id)).toEqual(['clearstyle', 'Body', 'editall']);
    expect(items[0]).toMatchObject({
      label: 'clearstyle',
      disabled: true,
      pinned: true,
      filterable: false,
    });
    expect(items[1].separatorBefore).toBe(true);
    expect(items[1].previewText).toBe('AaBbCc');
    expect(items[1].previewStyle).toMatchObject({
      'font-family': 'Tahoma',
      'font-size': '12.5pt',
      'font-weight': 'normal',
    });
    expect(items[2].separatorBefore).toBe(true);

    items[0].onClick();
    expect(pinned.execute).toHaveBeenCalledWith(
      editorState,
      props.dispatch,
      editorView,
      undefined
    );
    expect(onCommand).toHaveBeenCalledTimes(1);

    items[2].onSecondaryAction();
    expect(trailing.jsonEditor).toHaveBeenCalledWith(editorView);
  });

  it('covers numbering and bullet preview variants', () => {
    const cases = [
      ['decimal-period', '1.1 ', true],
      ['decimal', '1.1 ', true],
      ['decimal-parenthesis', '1).1) ', false],
      ['decimal-bracket', '(1).(1) ', false],
      ['upper-alpha-period', 'A.A ', true],
      ['upper-alpha-parenthesis', 'A).A) ', false],
      ['upper-alpha-bracket', '(A).(A) ', false],
      ['lower-alpha-parenthesis', 'a).a) ', false],
      ['lower-alpha-bracket', '(a).(a) ', false],
      ['lower-alpha', 'a.a ', true],
      ['lower-roman', 'i.i ', true],
      ['unknown', '1.1 ', true],
    ] as const;
    const commandGroups = cases.map(([numberingStyle], index) => {
      const name = `Level${index}`;
      return {
        [name]: fakeCommand(name, {
          styleName: name,
          styles: {
            hasNumbering: true,
            numberingStyle,
            prefixValue: 'P',
            styleLevel: 2,
          },
        }),
      };
    });
    commandGroups.push({
      Bullet: fakeCommand('Bullet', {
        styleName: 'Bullet',
        styles: {
          bulletLevel: 'missing-bullet',
          hasBullet: true,
          hideNumbering: false,
          styleLevel: 1,
        },
      }),
      Hidden: fakeCommand('Hidden', {
        styleName: 'Hidden',
        styles: { hideNumbering: true, hasNumbering: true, styleLevel: 1 },
      }),
      Plain: fakeCommand('Plain', { styleName: 'Plain' }),
      NoPayload: fakeCommand('NoPayload'),
      StringPayload: fakeCommand(
        'StringPayload',
        'not-a-style' as unknown as Style
      ),
    });
    const { model } = createModel({ commandGroups });

    const items = model.buildMenuItems();

    cases.forEach(([, expected], index) => {
      expect(items[index].previewText).toBe(`P${expected}AaBbCc`);
    });
    expect(items.at(-5).previewText).toBe('● AaBbCc');
    expect(items.at(-4).previewText).toBe('AaBbCc');
    expect(items.at(-3).previewText).toBe('AaBbCc');
    expect(items.at(-2).previewText).toBeUndefined();
    expect(items.at(-1).previewText).toBeUndefined();
  });

  it('builds all inline preview style branches', () => {
    const full: Style = {
      styleName: 'Full',
      styles: {
        color: '#111',
        em: true,
        fontName: 'Georgia',
        fontSize: '1rem',
        strike: true,
        strong: true,
        sub: true,
        textHighlight: '#eee',
        underline: true,
      },
    };
    const superscript: Style = {
      styleName: 'Super',
      styles: { fontSize: 'bad size', super: true },
    };
    const { model } = createModel({
      commandGroups: [
        {
          Full: fakeCommand('Full', full),
          Super: fakeCommand('Super', superscript),
        },
      ],
    });

    const [fullItem, superItem] = model.buildMenuItems();

    expect(fullItem.previewStyle).toEqual({
      'background-color': '#eee',
      color: '#111',
      'font-family': 'Georgia',
      'font-size': '1rem',
      'font-style': 'italic',
      'font-weight': 'bold',
      'text-decoration': 'underline line-through',
      'vertical-align': 'sub',
    });
    expect(superItem.previewStyle['vertical-align']).toBe('super');
    expect(superItem.previewStyle['font-size']).toBe('bad size');
  });

  it('opens a style submenu and wires edit, rename, and remove actions', () => {
    const handle = { close: vi.fn() };
    const openStylesMenu = vi.fn().mockReturnValue(handle);
    vi.mocked(getUiHost).mockReturnValue({ openStylesMenu });
    const { model } = createModel();
    const command = fakeCommand('Body', { styleName: 'Body' });
    const showStyleWindow = vi
      .spyOn(model, 'showStyleWindow')
      .mockImplementation(() => undefined);
    const removeCustomStyle = vi
      .spyOn(model, 'removeCustomStyle')
      .mockImplementation(() => undefined);

    expect(model.showStyleSubMenu(command, null)).toBe(handle);
    const request = openStylesMenu.mock.calls[0][0];
    expect(request.anchor).toBeNull();
    const submenuItems = request.items as Array<{ id: string }>;
    expect(submenuItems.map((item) => item.id)).toEqual([
      'edit',
      'rename',
      'remove',
    ]);
    request.items[0].onClick();
    request.items[1].onClick();
    request.items[2].onClick();
    expect(showStyleWindow).toHaveBeenCalledWith(command, 1);
    expect(showStyleWindow).toHaveBeenCalledWith(command, 2);
    expect(removeCustomStyle).toHaveBeenCalledWith(command);

    model._subMenuHandle = handle;
    model.showStyleSubMenu(command, document.createElement('button'));
    expect(handle.close).toHaveBeenCalled();
    request.onClose();
  });

  it('does not open a submenu without a host or style payload', () => {
    vi.mocked(getUiHost).mockReturnValue({});
    const { model } = createModel();

    expect(model.showStyleSubMenu(fakeCommand('Body'))).toBeNull();
    vi.mocked(getUiHost).mockReturnValue({ openStylesMenu: vi.fn() });
    expect(model.showStyleSubMenu(fakeCommand('Body'))).toBeNull();
  });

  it('opens the style editor and applies edit-mode results', async () => {
    const saved = { styleName: 'Body', editorView: {} };
    const promptStyleEditor = vi.fn().mockResolvedValue(saved);
    vi.mocked(getUiHost).mockReturnValue({ promptStyleEditor });
    const { model, editorView } = createModel();
    const command = fakeCommand('Body', { styleName: 'Body' });
    const editSave = vi
      .spyOn(model, 'handleEditModeSave')
      .mockImplementation(() => undefined);
    const renameSave = vi
      .spyOn(model, 'handleRenameModeSave')
      .mockImplementation(() => undefined);

    model.showStyleWindow(command, 1);
    await flushPromiseChain();

    expect(promptStyleEditor).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: 'edit',
        styleName: 'Body',
        editorView,
      })
    );
    expect(editSave).toHaveBeenCalledWith(saved);
    expect(renameSave).not.toHaveBeenCalled();
    expect(editorView.focus).toHaveBeenCalled();
  });

  it('opens the style editor in rename mode and ignores undefined results', async () => {
    const saved = { styleName: 'Renamed' };
    const promptStyleEditor = vi
      .fn()
      .mockResolvedValueOnce(saved)
      .mockResolvedValueOnce(undefined);
    vi.mocked(getUiHost).mockReturnValue({ promptStyleEditor });
    const { model } = createModel();
    const command = fakeCommand('Body', { styleName: 'Body' });
    const renameSave = vi
      .spyOn(model, 'handleRenameModeSave')
      .mockImplementation(() => undefined);

    model.showStyleWindow(command, 2);
    await flushPromiseChain();
    expect(renameSave).toHaveBeenCalledWith(saved);

    renameSave.mockClear();
    model.showStyleWindow(command, 2);
    await flushPromiseChain();
    expect(renameSave).not.toHaveBeenCalled();
  });

  it('returns immediately when the style editor prompt is unavailable', () => {
    vi.mocked(getUiHost).mockReturnValue({});
    const { model } = createModel();
    const command = fakeCommand('Body', { styleName: 'Body' });

    expect(() => model.showStyleWindow(command, 1)).not.toThrow();
    expect(model._styleName).toBeNull();
  });

  it('normalizes saved style results and applies matching transforms', () => {
    const { model, props, editorView } = createModel();
    const style = { styleName: 'Body' };
    const tr = { docChanged: true } as unknown as Transaction;
    vi.mocked(addStyleToList).mockReturnValue([style]);

    expect(model.normalizeSavedStyles([style])).toEqual([style]);
    expect(model.normalizeSavedStyles(style)).toEqual([style]);

    model.applySavedStyleResult({ styleName: 'Body' }, null, () => tr);
    expect(editorView.focus).toHaveBeenCalled();
    expect(props.dispatch).not.toHaveBeenCalled();

    const transform = vi.fn(() => tr);
    model.applySavedStyleResult({ styleName: 'Body' }, [style], transform);
    expect(props.dispatch).toHaveBeenCalled();
    expect(transform).toHaveBeenCalledWith(style);
    expect(editorView.dispatch).toHaveBeenCalledWith(tr);

    const noMatchTransform = vi.fn(() => tr);
    model.applySavedStyleResult({ styleName: 'Missing' }, [style], noMatchTransform);
    expect(noMatchTransform).not.toHaveBeenCalled();

    const noTrTransform = vi.fn(() => null);
    model.applySavedStyleResult({ styleName: 'Body' }, [style], noTrTransform);
  });

  it('removes a style from the list and resets matching nodes', () => {
    const initial = [{ styleName: 'Applied' }, { styleName: 'Other' }];
    vi.mocked(getCustomStylesFromState).mockReturnValue(initial);
    const { model, props, editorState, editorView } = createModel();
    const command = fakeCommand('Applied', { styleName: 'Applied' });

    model.removeCustomStyle(command);

    expect(removeCustomStyleFromList).toHaveBeenCalledWith(initial, 'Applied');
    expect(props.dispatch).toHaveBeenCalled();
    expect(editorView.dispatch).toHaveBeenCalled();
    const tr = editorView.dispatch.mock.calls[0][0] as Transaction;
    expect(tr.doc.firstChild.attrs.styleName).toBe(RESERVED_STYLE_NONE);
    expect(editorState.schema).toBeDefined();
  });

  it('renames matching style nodes and dispatches only document changes', () => {
    const { model, editorState, editorView } = createModel();
    const tr = model.renameStyleInDocument(
      editorState,
      editorState.tr,
      'Applied',
      'Renamed'
    ) as Transaction;

    expect(tr.docChanged).toBe(true);
    expect(tr.doc.firstChild.attrs.styleName).toBe('Renamed');

    model.handleRenameModeSave({ styleName: 'Renamed' });
    expect(editorView.focus).toHaveBeenCalled();
  });

  it('detects selectable custom styles only on allowed node types', () => {
    const schema = createSchema();
    const paragraph = schema.nodes.paragraph.create(
      { styleName: 'ParagraphStyle' },
      schema.text('x')
    );
    const list = schema.nodes.ordered_list.create(
      { styleName: 'ListStyle' },
      schema.nodes.paragraph.create(null, schema.text('x'))
    );
    const notes = schema.nodes.enhanced_table_figure_notes.create(
      { styleName: 'NotesStyle' },
      schema.nodes.paragraph.create(null, schema.text('x'))
    );
    const { model } = createModel();

    expect(model.isAllowedNode(paragraph)).toBe(true);
    expect(model.isAllowedNode(list)).toBe(true);
    expect(model.isAllowedNode(notes)).toBe(true);
    expect(model.isAllowedNode(schema.text('x'))).toBe(false);

    const state = createState('SelectedStyle');
    expect(model.getTheSelectedCustomStyle(state)).toBe('SelectedStyle');
    expect(model.getTheSelectedCustomStyle(createState())).toBe(
      RESERVED_STYLE_NONE
    );
  });

  it('builds command groups from configured styles', () => {
    const normal = { styleName: RESERVED_STYLE_NONE };
    const body = { styleName: 'Body' };
    vi.mocked(getCustomStylesFromState).mockReturnValue([normal, body]);
    const { model } = createModel();

    const groups = model.getCommandGroups();

    expect(groups).toHaveLength(1);
    expect(Object.keys(groups[0])).toEqual([RESERVED_STYLE_NONE, 'Body']);
  });

  it('returns provided command groups unchanged', () => {
    const commandGroups = [{ Body: fakeCommand('Body') }];
    const { model } = createModel({ commandGroups });

    expect(model.getCommandGroups()).toBe(commandGroups);
  });
});
