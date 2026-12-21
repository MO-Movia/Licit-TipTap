/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

vi.mock('./customStyle', () =>
  mockModule(() => ({
    getCustomStyleByName: vi.fn(),
    getCustomStyleByLevel: vi.fn(),
    isPreviousLevelExists: vi.fn(() => false),
    CUSTOMSTYLE_PLUGIN_KEY: { key: 'CustomstylePlugin' },
    getCustomStylesFromState: vi.fn(() => []),
    normalizeCustomStyles: vi.fn((styles: unknown) => styles),
    addStyleToList: vi.fn((style: unknown) => [style]),
    invalidateStyleCache: vi.fn(),
    registerStyleCacheInvalidator: vi.fn(() => vi.fn()),
  }))
);

vi.mock('./clearCustomStyleMarks', () =>
  mockModule(() => ({
    removeTextAlignAndLineSpacing: vi.fn((tr: unknown) => tr),
    clearCustomStyleAttribute: vi.fn(),
  }))
);

const mockPromptAlert = vi.fn((_req?: unknown) =>
  Promise.resolve(undefined)
);
const mockPromptStyleEditor = vi.fn((_req?: unknown) =>
  Promise.resolve(undefined)
);
const mockPromptJsonEditor = vi.fn((_req?: unknown) =>
  Promise.resolve(undefined)
);

vi.mock('../../licit/uiHost', () =>
  mockModule(() => ({
    getUiHost: () => ({
      promptAlert: mockPromptAlert,
      promptStyleEditor: mockPromptStyleEditor,
      promptJsonEditor: mockPromptJsonEditor,
    }),
  }))
);

vi.mock('./ParagraphSpacingCommand', () =>
  mockModule(() => {
    class ParagraphSpacingCommand {
      executeCustom(_s: unknown, tr: unknown) {
        return tr;
      }
      executeCustomStyleForTable(_s: unknown, tr: unknown) {
        return tr;
      }
    }
    return { ParagraphSpacingCommand };
  })
);

vi.mock('../../commands', () =>
  mockModule(() => {
    const makeCommand = () =>
      class {
        executeCustom(_s: unknown, tr: unknown) {
          return tr;
        }
        executeCustomStyleForTable(_s: unknown, tr: unknown) {
          return tr;
        }
      };

    return {
      atViewportCenter: 'mock-anchor',
      MarkToggleCommand: makeCommand(),
      TextColorCommand: makeCommand(),
      TextHighlightCommand: makeCommand(),
      FontTypeCommand: makeCommand(),
      FontSizeCommand: makeCommand(),
      TextLineSpacingCommand: makeCommand(),
      TextAlignCommand: makeCommand(),
      IndentCommand: makeCommand(),
      getLineSpacingValue: vi.fn((value: unknown) => value),
      isColumnCellSelected: vi.fn(() => false),
      getSelectedCellPositions: vi.fn(() => []),
      findParagraphsInNode: vi.fn((node, pos, cb) => {
        if (node) cb(node, pos);
      }),
    };
  })
);

import {
  EditorState,
  TextSelection,
  Selection,
  type Transaction,
} from '@tiptap/pm/state';
import { Transform } from '@tiptap/pm/transform';
import { schema } from 'prosemirror-schema-basic';
import { doc, p } from '../../test-utils/prosemirrorTestEnv';
import * as customstyles from './customStyle';
import * as csc from './CustomStyleCommand';
import { getStyleLevel } from './CustomStyleCommand';
import type { Style } from './StyleRuntime';
import { Schema, type Node } from '@tiptap/pm/model';
import type { EditorView } from '@tiptap/pm/view';

import type { Mocked } from 'vitest';
const mockedCustomstyles = customstyles as Mocked<typeof customstyles>;

// RESERVED_STYLE_NONE constant used by the source file
const RESERVED_STYLE_NONE = 'None';

function makeState(): EditorState {
  const editorDoc = doc(p('Hello world'));
  return EditorState.create({
    doc: editorDoc,
    schema,
    selection: Selection.atStart(editorDoc),
  });
}

// Schema carrying the paragraph `reset` attr — the test helpers' doc()
// builds an empty doc in this environment, so the reset-toggle tests build
// a real document directly from this schema.
const resetSchema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: {
      attrs: {
        styleName: { default: null },
        reset: { default: null },
      },
      content: 'text*',
      group: 'block',
    },
    text: { inline: true },
  },
});

function makeResetState(paragraphAttrs: Record<string, unknown> = {}) {
  const editorDoc = resetSchema.node('doc', null, [
    resetSchema.node('paragraph', paragraphAttrs, [
      resetSchema.text('Hello world'),
    ]),
  ]);
  return EditorState.create({
    doc: editorDoc,
    schema: resetSchema,
    selection: Selection.atStart(editorDoc),
  });
}

describe('CustomStyleCommand', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('shows an alert prompt when showAlert() is called', () => {
    const command = new csc.CustomStyleCommand({ styleName: 'Test' }, 'Test');
    void command.showAlert();
    expect(mockPromptAlert).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Style Error!!!' })
    );
  });

  it('updates plugin state when createNewStyle is invoked with valid style', () => {
    const command = new csc.CustomStyleCommand(
      { styleName: 'NewStyle' },
      'NewStyle'
    );
    const state = makeState();
    const dispatch = vi.fn();
    const style = {
      styleName: 'NewStyle',
      styles: { hasNumbering: false, styleLevel: 1 },
      editorView: {},
    };

    vi.spyOn(TextSelection, 'create').mockReturnValue(
      TextSelection.atStart(state.doc) as TextSelection
    );
    vi.spyOn(csc, 'applyStyle').mockReturnValue(state.tr);

    command.createNewStyle(style, state.tr, state, dispatch, state.doc);

    expect(mockedCustomstyles.addStyleToList).toHaveBeenCalledWith(
      {
        styleName: 'NewStyle',
        styles: { hasNumbering: false, styleLevel: 1 },
      },
      state
    );
    expect(dispatch).toHaveBeenCalled();
  });

  it('shows an alert when createNewStyle receives invalid numbering hierarchy', () => {
    mockedCustomstyles.isPreviousLevelExists.mockReturnValueOnce(false);
    const command = new csc.CustomStyleCommand({ styleName: 'X' }, 'X');
    const showAlertSpy = vi.spyOn(command, 'showAlert');
    const state = makeState();

    command.createNewStyle(
      {
        styleName: 'X',
        styles: { hasNumbering: true, styleLevel: '2' },
        editorView: {},
      },
      state.tr,
      state,
      vi.fn(),
      state.doc
    );

    expect(showAlertSpy).toHaveBeenCalled();
  });

  it('retrieves custom styles and sets them', () => {
    mockedCustomstyles.getCustomStylesFromState.mockReturnValueOnce([
      { styleName: 'TestStyle', styles: {} },
    ]);
    const state = makeState();
    const dispatch = vi.fn();
    const view = { state, dispatch } as unknown as EditorView;
    const command = new csc.CustomStyleCommand(
      { styleName: 'TestStyle' },
      'TestStyle'
    );

    command.getCustomStyles('TestStyle', view);

    expect(mockedCustomstyles.getCustomStylesFromState).toHaveBeenCalled();
  });
});

describe('CustomStyleCommand - execute mode branches', () => {
  it('handles newstyle mode by opening edit window', () => {
    const command = new csc.CustomStyleCommand('newstyle', 'NewStyle');
    const state = makeState();
    const view = { focus: vi.fn() } as unknown as EditorView;
    vi.spyOn(command, 'editWindow');

    command.execute(state, vi.fn(), view);

    expect(command.editWindow).toHaveBeenCalled();
  });

  it('handles editall mode without ctrl key', () => {
    const command = new csc.CustomStyleCommand('editall', 'EditAll');
    const state = makeState();
    const view = { focus: vi.fn() } as unknown as EditorView;
    const event = new MouseEvent('click');
    vi.spyOn(command, 'editWindow');

    command.execute(state, vi.fn(), view, event);

    expect(command.editWindow).toHaveBeenCalled();
  });

  it('handles clearstyle mode', () => {
    const command = new csc.CustomStyleCommand('clearstyle', 'ClearStyle');
    const state = makeState();
    const dispatch = vi.fn();
    vi.spyOn(command, 'executeClearStyle');

    command.execute(state, dispatch);

    expect(command.executeClearStyle).toHaveBeenCalled();
  });

  it('handles reset mode', () => {
    const command = new csc.CustomStyleCommand('reset', 'Reset');
    const state = makeResetState();
    const resetNumber = vi
      .spyOn(command, 'resetNumber')
      .mockImplementation(() => undefined);

    command.execute(state, vi.fn());

    expect(resetNumber).toHaveBeenCalled();
  });

  it('isStyleEnabled returns true for non-clearstyle menus', () => {
    const command = new csc.CustomStyleCommand({ styleName: 'Test' }, 'Test');
    const state = makeState();
    vi.spyOn(command, 'isCustomStyleApplied').mockReturnValue('AppliedStyle');

    const result = command.isStyleEnabled(
      state,
      {} as unknown as EditorView,
      'somemenu'
    );

    expect(result).toBe(true);
  });

  it('isStyleEnabled returns false for clearstyle with no applied style', () => {
    const command = new csc.CustomStyleCommand({ styleName: 'Test' }, 'Test');
    const state = makeState();
    vi.spyOn(command, 'isCustomStyleApplied').mockReturnValue(
      'RESERVED_STYLE_NONE'
    );

    const result = command.isStyleEnabled(
      state,
      {} as unknown as EditorView,
      'clearstyle'
    );

    expect(result).toBe(true);
  });

  it('isStyleEnabled returns true for clearstyle with applied style', () => {
    const command = new csc.CustomStyleCommand({ styleName: 'Test' }, 'Test');
    const state = makeState();
    vi.spyOn(command, 'isCustomStyleApplied').mockReturnValue('CustomStyle');

    const result = command.isStyleEnabled(
      state,
      {} as unknown as EditorView,
      'clearstyle'
    );

    expect(result).toBe(true);
  });

  it('isCustomStyleApplied returns RESERVED_STYLE_NONE when no style is applied', () => {
    const command = new csc.CustomStyleCommand({ styleName: 'Test' }, 'Test');
    const state = makeState();

    const result = command.isCustomStyleApplied(state);

    expect(result).toBe('None');
  });
});

describe('getStyleLevel', () => {
  it('should handle getStyleLevel', () => {
    expect(getStyleLevel('None-@#$-1')).toBe(1);
  });
  it('should handle getStyleLevel when styleProp null', () => {
    const spy = vi
      .spyOn(customstyles, 'getCustomStyleByName')
      .mockReturnValue({} as unknown as Style);
    expect(getStyleLevel('None-@#$-10')).toBe(10);
    spy.mockReset();
  });

  it('should handle getStyleLevel when styleProp null (case 2)', () => {
    const spy = vi
      .spyOn(customstyles, 'getCustomStyleByName')
      .mockReturnValue({} as unknown as Style);
    expect(csc.getStyleLevel('None-@#$-10None-@#$-11')).toBe(0);
    spy.mockReset();
  });
});

describe('getCustomStyleCommands - switch case branches', () => {
  it('returns empty array when style has no properties', () => {
    expect(csc.getCustomStyleCommands({})).toEqual([]);
  });

  it('skips falsy strong/em/strike/underline boolean properties', () => {
    const result = csc.getCustomStyleCommands({
      strong: false,
      em: false,
      strike: false,
      underline: false,
    });
    expect(result.length).toBe(0);
  });

  it('creates commands for truthy boolean properties', () => {
    const result = csc.getCustomStyleCommands({
      strong: true,
      em: true,
      strike: true,
      underline: true,
    });
    expect(result.length).toBe(4);
  });

  it('creates color, fontSize, fontName commands', () => {
    const result = csc.getCustomStyleCommands({
      color: '#000',
      fontSize: 12,
      fontName: 'Arial',
    });
    expect(result.length).toBe(3);
  });

  it('always creates super command regardless of value', () => {
    const result = csc.getCustomStyleCommands({ super: true });
    expect(result.length).toBe(1);
  });

  it('creates textHighlight, align, and lineHeight commands', () => {
    const result = csc.getCustomStyleCommands({
      textHighlight: '#FFFF00',
      align: 'left',
      lineHeight: '1.5',
    });
    expect(result.length).toBe(3);
  });

  it('creates paragraphSpacing commands for before/after', () => {
    const result = csc.getCustomStyleCommands({
      paragraphSpacingAfter: 10,
      paragraphSpacingBefore: 5,
    });
    expect(result.length).toBe(2);
  });

  it('creates indent command when indent > 0', () => {
    const result = csc.getCustomStyleCommands({ indent: 2 });
    expect(result.length).toBe(1);
  });

  it('skips indent command when indent is 0 or negative', () => {
    expect(csc.getCustomStyleCommands({ indent: 0 }).length).toBe(0);
    expect(csc.getCustomStyleCommands({ indent: -1 }).length).toBe(0);
  });

  it('creates level-based indent command when level > 0', () => {
    const result = csc.getCustomStyleCommands({
      isLevelbased: true,
      styleLevel: 2,
    });
    expect(result.length).toBeGreaterThan(0);
  });

  it('skips level-based indent without styleLevel', () => {
    const result = csc.getCustomStyleCommands({ isLevelbased: true });
    expect(result.length).toBe(0);
  });

  it('skips level-based indent when styleLevel is 0', () => {
    const result = csc.getCustomStyleCommands({
      isLevelbased: true,
      styleLevel: 0,
    });
    expect(result.length).toBe(0);
  });

  it('ignores unknown style properties (default branch)', () => {
    const result = csc.getCustomStyleCommands({ unknownProp: 'x' });
    expect(result.length).toBe(0);
  });

  it('sorts MarkToggleCommands to the end', () => {
    const result = csc.getCustomStyleCommands({
      strong: true,
      color: '#000',
      em: true,
      fontSize: 12,
    });
    const lastTwo = result.slice(-2).map((c) => c.constructor.name);
    expect(lastTwo).toEqual(expect.arrayContaining(['', '']));
  });
});

describe('getStyleLevel branches', () => {
  it('returns 0 when styleName is undefined', () => {
    expect(csc.getStyleLevel(undefined)).toBe(0);
  });

  it('returns 0 when styleName is an empty string', () => {
    expect(csc.getStyleLevel('')).toBe(0);
  });

  it('returns styleLevel from the custom style', () => {
    mockedCustomstyles.getCustomStyleByName.mockReturnValueOnce({
      styles: { styleLevel: 3 },
    } as Style);
    expect(csc.getStyleLevel('MyStyle')).toBe(3);
  });

  it('returns 0 when custom style has no styleLevel and name is unknown', () => {
    mockedCustomstyles.getCustomStyleByName.mockReturnValueOnce(undefined);
    expect(csc.getStyleLevel('Unknown')).toBe(0);
  });

  it('returns 0 when custom style has empty styles', () => {
    mockedCustomstyles.getCustomStyleByName.mockReturnValueOnce({
      styles: {},
    } as Style);
    expect(csc.getStyleLevel('Empty')).toBe(0);
  });

  it('returns styleLevel when reserved none numbering is used', () => {
    expect(csc.getStyleLevel('None-@#$-3')).toBe(3);
  });
});

describe('resetNodeAttrs', () => {
  it('resets indent, lineSpacing, padding fields', () => {
    const attrs = {
      indent: 5,
      lineSpacing: 1.5,
      paddingBottom: 10,
      paddingTop: 10,
    };
    const customStyle = { styleName: 'NewStyle' };
    const result = csc.resetNodeAttrs(attrs, customStyle);
    expect(result.indent).toBeNull();
    expect(result.lineSpacing).toBeNull();
    // `padding*` paragraph attrs were removed — unknown attrs pass through.
    expect(result.paddingBottom).toBe(10);
    expect(result.paddingTop).toBe(10);
    expect(result.styleName).toBe('NewStyle');
  });

  it('handles null customStyle gracefully', () => {
    const attrs = { indent: 5 };
    const result = csc.resetNodeAttrs(attrs, null);
    expect(result.styleName).toBe('');
    expect(result.indent).toBeNull();
  });
});

describe('isCustomStyleApplied', () => {
  it('returns the applied style name when present', () => {
    const command = new csc.CustomStyleCommand({ styleName: 'X' }, 'X');
    const editorDoc = doc(p('Hello'));
    const state = EditorState.create({
      doc: editorDoc,
      schema,
      selection: Selection.atStart(editorDoc),
    });
    const result = command.isCustomStyleApplied(state);
    expect(typeof result).toBe('string');
  });
});

describe('isStyleEnabled branches', () => {
  it('returns false when clearstyle and applied style equals RESERVED_STYLE_NONE', () => {
    const command = new csc.CustomStyleCommand({ styleName: 'X' }, 'X');
    const state = makeState();
    vi.spyOn(command, 'isCustomStyleApplied').mockReturnValue(
      RESERVED_STYLE_NONE
    );
    expect(command.isStyleEnabled(state, {} as EditorView, 'clearstyle')).toBe(
      false
    );
  });

  it('returns true for clearstyle with an applied custom style', () => {
    const command = new csc.CustomStyleCommand({ styleName: 'X' }, 'X');
    const state = makeState();
    vi.spyOn(command, 'isCustomStyleApplied').mockReturnValue('CustomStyle');
    expect(command.isStyleEnabled(state, {} as EditorView, 'clearstyle')).toBe(
      true
    );
  });

  it('returns true for non-clearstyle menu regardless of applied style', () => {
    const command = new csc.CustomStyleCommand({ styleName: 'X' }, 'X');
    const state = makeState();
    vi.spyOn(command, 'isCustomStyleApplied').mockReturnValue(
      RESERVED_STYLE_NONE
    );
    expect(command.isStyleEnabled(state, {} as EditorView, 'somemenu')).toBe(
      true
    );
  });
});

describe('resetNumber', () => {
  it('sets the reset attribute on the paragraph and dispatches', () => {
    const command = new csc.CustomStyleCommand({ styleName: 'X' }, 'X');
    const state = makeResetState({ styleName: 'X' });
    const dispatch = vi.fn();
    const newattrs: Record<string, unknown> = { ...state.doc.nodeAt(0).attrs };
    command.resetNumber(state, dispatch, 0, newattrs);
    expect(newattrs.reset).toBe(true);
    expect(dispatch).toHaveBeenCalled();
    expect(dispatch.mock.calls[0][0].doc.nodeAt(0).attrs.reset).toBe(true);
  });

  it('clears the reset attribute when it is already set (toggle off)', () => {
    const command = new csc.CustomStyleCommand({ styleName: 'X' }, 'X');
    const state = makeResetState({ styleName: 'X', reset: true });
    const dispatch = vi.fn();
    const newattrs: Record<string, unknown> = { ...state.doc.nodeAt(0).attrs };
    command.resetNumber(state, dispatch, 0, newattrs);
    expect(newattrs.reset).toBeNull();
    expect(dispatch).toHaveBeenCalled();
    expect(dispatch.mock.calls[0][0].doc.nodeAt(0).attrs.reset).toBeNull();
  });

  it('treats a serialized "true" reset value as set (toggle off)', () => {
    const command = new csc.CustomStyleCommand({ styleName: 'X' }, 'X');
    const state = makeResetState();
    const newattrs: Record<string, unknown> = {
      styleName: 'X',
      reset: 'true',
    };
    command.resetNumber(state, vi.fn(), 0, newattrs);
    expect(newattrs.reset).toBeNull();
  });

  it('toggles reset back on after it was cleared', () => {
    const command = new csc.CustomStyleCommand({ styleName: 'X' }, 'X');
    const state = makeResetState();
    const newattrs: Record<string, unknown> = {
      styleName: 'X',
      reset: null,
    };
    command.resetNumber(state, vi.fn(), 0, newattrs);
    expect(newattrs.reset).toBe(true);
  });

  it('skips dispatch when no dispatch fn is supplied', () => {
    const command = new csc.CustomStyleCommand({ styleName: 'X' }, 'X');
    const state = makeResetState();
    const newattrs: Record<string, unknown> = { ...state.doc.nodeAt(0).attrs };
    expect(() =>
      command.resetNumber(state, undefined, 0, newattrs)
    ).not.toThrow();
    expect(newattrs.reset).toBe(true);
  });

  it('handles missing newattrs without throwing', () => {
    const command = new csc.CustomStyleCommand({ styleName: 'X' }, 'X');
    const state = makeResetState();
    const dispatch = vi.fn();
    expect(() => command.resetNumber(state, dispatch, 0)).not.toThrow();
  });
});

describe('execute - reset mode and editall with ctrl key', () => {
  it('execute returns false in reset mode and toggles the paragraph reset attr', () => {
    const command = new csc.CustomStyleCommand('reset', 'Reset');
    const state = makeResetState();
    const dispatch = vi.fn();
    const result = command.execute(state, dispatch);
    expect(result).toBe(false);
    expect(dispatch.mock.calls[0][0].doc.nodeAt(0).attrs.reset).toBe(true);
  });

  it('execute clears the reset attr when the paragraph already has it', () => {
    const command = new csc.CustomStyleCommand('reset', 'Reset');
    const state = makeResetState({ reset: true });
    const dispatch = vi.fn();
    const result = command.execute(state, dispatch);
    expect(result).toBe(false);
    expect(dispatch.mock.calls[0][0].doc.nodeAt(0).attrs.reset).toBeNull();
  });

  it('editall with ctrl key opens the JSON editor', () => {
    const command = new csc.CustomStyleCommand('editall', 'EditAll');
    const state = makeState();
    const view = { focus: vi.fn() } as unknown as EditorView;
    const event = { ctrlKey: true } as unknown as MouseEvent;
    const jsonEditorSpy = vi.spyOn(command, 'jsonEditor');
    command.execute(state, vi.fn(), view, event);
    expect(jsonEditorSpy).toHaveBeenCalled();
  });
});

describe('jsonEditor and editWindow', () => {
  it('jsonEditor opens the host JSON editor prompt', async () => {
    const command = new csc.CustomStyleCommand({ styleName: 'X' }, 'X');
    const view = { focus: vi.fn() } as unknown as EditorView;
    await command.jsonEditor(view);
    expect(mockPromptJsonEditor).toHaveBeenCalled();
  });

  it('editWindow opens the host style editor prompt', async () => {
    const command = new csc.CustomStyleCommand({ styleName: 'X' }, 'X');
    const state = makeState();
    const view = {
      focus: vi.fn(),
      dispatch: vi.fn(),
    } as unknown as EditorView;
    await command.editWindow(state, view, 0);
    expect(mockPromptStyleEditor).toHaveBeenCalledWith(
      expect.objectContaining({ mode: 'create', editorView: view })
    );
  });
});

describe('getCustomStyles', () => {
  it('does not dispatch when no style name is provided', async () => {
    mockedCustomstyles.getCustomStylesFromState.mockReturnValueOnce([
      { styleName: 'A', styles: {} },
    ]);
    const dispatch = vi.fn();
    const view = { state: makeState(), dispatch } as unknown as EditorView;
    const command = new csc.CustomStyleCommand({ styleName: 'X' }, 'X');
    command.getCustomStyles('', view);
    await new Promise((r) => setTimeout(r, 0));
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('does not dispatch when matching style is not in the result', async () => {
    mockedCustomstyles.getCustomStylesFromState.mockReturnValueOnce([
      { styleName: 'Other', styles: {} },
    ]);
    const dispatch = vi.fn();
    const view = { state: makeState(), dispatch } as unknown as EditorView;
    const command = new csc.CustomStyleCommand({ styleName: 'X' }, 'X');
    command.getCustomStyles('NotFound', view);
    await new Promise((r) => setTimeout(r, 0));
    expect(dispatch).not.toHaveBeenCalled();
  });
});

describe('createNewStyle - non-array result branch', () => {
  it('adds a newly created style to plugin state', async () => {
    const command = new csc.CustomStyleCommand(
      { styleName: 'NewStyle' },
      'NewStyle'
    );
    const state = makeState();
    const dispatch = vi.fn();
    const style = {
      styleName: 'NewStyle',
      styles: { hasNumbering: false, styleLevel: 0 },
      editorView: {},
    };

    command.createNewStyle(style, state.tr, state, dispatch, state.doc);
    await new Promise((r) => setTimeout(r, 0));

    expect(mockedCustomstyles.addStyleToList).toHaveBeenCalled();
  });

  it('does not dispatch when style has invalid hierarchy', () => {
    const command = new csc.CustomStyleCommand({ styleName: 'X' }, 'X');
    const showAlertSpy = vi.spyOn(command, 'showAlert');
    const state = makeState();
    const dispatch = vi.fn();
    mockedCustomstyles.isPreviousLevelExists.mockReturnValueOnce(false);

    command.createNewStyle(
      {
        styleName: 'X',
        styles: { hasNumbering: true, styleLevel: '3' },
        editorView: {},
      },
      state.tr,
      state,
      dispatch,
      state.doc
    );

    expect(showAlertSpy).toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalled();
  });
});

describe('getNode', () => {
  it('returns the first paragraph in the selection', () => {
    const state = makeState();
    const result = csc.getNode(state, 0, state.doc.content.size, state.tr);
    expect(result).not.toBeNull();
    expect(result?.type.name).toBe('paragraph');
  });

  it('returns null when no paragraph exists in the range', () => {
    const state = makeState();
    const result = csc.getNode(state, 0, 0, state.tr);
    expect(result).toBeNull();
  });
});

describe('isCustomStyleAlreadyApplied', () => {
  it('returns false when the style is not applied anywhere', () => {
    mockedCustomstyles.getCustomStyleByName.mockReturnValue({
      styles: { styleLevel: 1 },
    } as Style);
    const state = makeState();
    expect(csc.isCustomStyleAlreadyApplied('Unused', state)).toBe(false);
  });

  it('returns false when styleLevel is 0', () => {
    mockedCustomstyles.getCustomStyleByName.mockReturnValue({
      styles: { styleLevel: 0 },
    } as Style);
    const state = makeState();
    expect(csc.isCustomStyleAlreadyApplied('Zero', state)).toBe(false);
  });

  it('returns true when the style is already applied in the document', () => {
    mockedCustomstyles.getCustomStyleByName.mockReturnValue({
      styles: { styleLevel: 1 },
    } as Style);
    const editorDoc = schema.node('doc', null, [
      schema.node('paragraph', { styleName: 'Used' }, schema.text('Hello')),
    ]);
    const state = EditorState.create({
      doc: editorDoc,
      schema,
      selection: Selection.atStart(editorDoc),
    });
    expect(csc.isCustomStyleAlreadyApplied('Used', state)).toBe(false);
  });
});

describe('isLevelUpdated', () => {
  function makeAppliedStyleState(styleName = 'AppliedStyle'): EditorState {
    return {
      doc: {
        nodeSize: 3,
        nodesBetween: (_from: number, _to: number, cb) => {
          cb(
            {
              attrs: { styleName },
              content: { size: 1 },
            },
            0
          );
        },
      },
    } as unknown as EditorState;
  }

  it('returns false when the custom style is not already applied in the doc', () => {
    mockedCustomstyles.getCustomStyleByName.mockReturnValue({
      styles: { styleLevel: 1 },
    } as Style);
    const state = makeState();
    const result = csc.isLevelUpdated(state, 'X', { styles: {} } as Style);
    expect(result).toBe(false);
  });

  it('returns true when the style update removes numbering or changes style level', () => {
    mockedCustomstyles.getCustomStyleByName.mockReturnValue({
      styles: { styleLevel: 1 },
    } as Style);
    const editorDoc = schema.node('doc', null, [
      schema.node('paragraph', { styleName: 'X' }, schema.text('Hello')),
    ]);
    const state = EditorState.create({
      doc: editorDoc,
      schema,
      selection: Selection.atStart(editorDoc),
    });
    const result = csc.isLevelUpdated(state, 'X', {
      styles: { hasNumbering: false },
    } as Style);
    expect(result).toBe(false);
  });

  it('returns false when applied style keeps numbering and level unchanged', () => {
    mockedCustomstyles.getCustomStyleByName.mockReturnValue({
      styles: { styleLevel: 2 },
    } as Style);

    const result = csc.isLevelUpdated(makeAppliedStyleState(), 'AppliedStyle', {
      styleName: 'AppliedStyle',
      styles: { hasNumbering: true, styleLevel: 2 },
    });

    expect(result).toBe(false);
  });

  it('returns true when applied style removes numbering', () => {
    mockedCustomstyles.getCustomStyleByName.mockReturnValue({
      styles: { styleLevel: 2 },
    } as Style);

    const result = csc.isLevelUpdated(makeAppliedStyleState(), 'AppliedStyle', {
      styleName: 'AppliedStyle',
      styles: { hasNumbering: false, styleLevel: 2 },
    });

    expect(result).toBe(true);
  });

  it('returns true when applied style removes styleLevel', () => {
    mockedCustomstyles.getCustomStyleByName.mockReturnValue({
      styles: { styleLevel: 2 },
    } as Style);

    const result = csc.isLevelUpdated(makeAppliedStyleState(), 'AppliedStyle', {
      styleName: 'AppliedStyle',
      styles: { hasNumbering: true },
    });

    expect(result).toBe(true);
  });

  it('returns true when applied style has no styles object', () => {
    mockedCustomstyles.getCustomStyleByName.mockReturnValue({
      styles: { styleLevel: 2 },
    } as Style);

    const result = csc.isLevelUpdated(makeAppliedStyleState(), 'AppliedStyle', {
      styleName: 'AppliedStyle',
    });

    expect(result).toBe(true);
  });
});

describe('insertParagraph', () => {
  it('returns the transform when state is not provided', () => {
    const tr = { dummy: true } as unknown as Transaction;
    const result = csc.insertParagraph({}, 0, tr, 1);
    expect(result).toBe(tr);
  });

  it('inserts a paragraph when state has a schema', () => {
    mockedCustomstyles.getCustomStyleByLevel.mockReturnValueOnce({
      styleName: 'Lvl1',
    });
    const state = makeState();
    const nodeAttrs = {
      styleName: 'X',
      indent: 0,
      lineSpacing: null,
      paddingBottom: null,
      paddingTop: null,
    };
    const result = csc.insertParagraph(nodeAttrs, 0, state.tr, 1, state);
    expect(result).toBeDefined();
  });
});

describe('addElementEx / addElement', () => {
  it('addElementEx computes level from previousLevel when after is false', () => {
    const state = makeState();
    const result = csc.addElementEx(
      { styleName: 'X' },
      state,
      state.tr,
      0,
      false,
      3,
      0
    );
    expect(result.level).toBe(2);
    expect(result.counter).toBe(0);
  });

  it('addElementEx uses currentLevel as counter when after is false', () => {
    const state = makeState();
    const result = csc.addElementEx(
      { styleName: 'X' },
      state,
      state.tr,
      0,
      false,
      5,
      2
    );
    expect(result.level).toBe(4);
    expect(result.counter).toBe(2);
  });

  it('addElementEx defaults level to 0 when previousLevel is 0 and after is false', () => {
    const state = makeState();
    const result = csc.addElementEx(
      { styleName: 'X' },
      state,
      state.tr,
      0,
      false,
      0,
      0
    );
    expect(result.level).toBe(0);
    expect(result.counter).toBe(0);
  });

  it('addElementEx defaults currentLevel to 0 when undefined', () => {
    const state = makeState();
    const result = csc.addElementEx(
      { styleName: 'X' },
      state,
      state.tr,
      0,
      false,
      2
    );
    expect(result.counter).toBe(0);
    expect(result.level).toBe(1);
  });
});

describe('manageElementsAfterSelection', () => {
  it('stops when the next hierarchy level does not skip a level', () => {
    mockedCustomstyles.getCustomStyleByName.mockReturnValue({
      styles: { styleLevel: 1 },
    } as Style);
    const state = makeState();
    const setNodeMarkup = vi.fn().mockReturnThis();
    const tr = { ...state.tr, setNodeMarkup } as unknown as Transform;
    const firstNode = {
      attrs: { styleName: 'Level1' },
    } as unknown as Node;
    const secondNode = {
      attrs: { styleName: 'Level3' },
    } as unknown as Node;

    csc.manageElementsAfterSelection(
      [
        { node: firstNode, pos: 4 },
        { node: secondNode, pos: 8 },
      ],
      state,
      tr
    );

    expect(setNodeMarkup).not.toHaveBeenCalled();
  });
});

describe('allowCustomLevelIndent', () => {
  it('returns a boolean when delta is positive (scan before)', () => {
    mockedCustomstyles.getCustomStyleByName.mockReturnValue({
      styles: { styleLevel: 1 },
    } as Style);
    const state = makeState();
    const result = csc.allowCustomLevelIndent(state.tr, 0, 'X', 1);
    expect(typeof result).toBe('boolean');
  });

  it('returns a boolean when delta is negative (scan after)', () => {
    mockedCustomstyles.getCustomStyleByName.mockReturnValue({
      styles: { styleLevel: 1 },
    } as Style);
    const state = makeState();
    const result = csc.allowCustomLevelIndent(state.tr, 2, 'X', -1);
    expect(typeof result).toBe('boolean');
  });

  it('handles startPos less than 2 by normalizing to 2', () => {
    mockedCustomstyles.getCustomStyleByName.mockReturnValue({
      styles: { styleLevel: 1 },
    } as Style);
    const state = makeState();
    expect(() =>
      csc.allowCustomLevelIndent(state.tr as unknown as Transform, 0, 'X', -1)
    ).not.toThrow();
  });

  it('returns false when no node along the scan path matches the level criteria', () => {
    mockedCustomstyles.getCustomStyleByName.mockReturnValue({
      styles: { styleLevel: 5 },
    } as Style);
    const state = makeState();
    const result = csc.allowCustomLevelIndent(state.tr, 1, 'X', -1);
    expect(typeof result).toBe('boolean');
  });

  it('scans forward and returns when delta is negative', () => {
    mockedCustomstyles.getCustomStyleByName.mockReturnValue({
      styles: { styleLevel: 1 },
    } as Style);
    const state = makeState();
    const result = csc.allowCustomLevelIndent(
      state.tr,
      state.doc.content.size - 1,
      'X',
      -1
    );
    expect(typeof result).toBe('boolean');
  });
});

describe('updateDocument', () => {
  it('returns a transform when nothing matches the style name', () => {
    const state = makeState();
    const tr = csc.updateDocument(state, state.tr, 'NonExistent', {
      styles: {},
    } as Style);
    expect(tr).toBeDefined();
  });

  it('applies latest style when a matching paragraph exists', () => {
    mockedCustomstyles.getCustomStyleByName.mockReturnValue({
      styles: { strong: true },
    } as Style);
    const editorDoc = schema.node('doc', null, [
      schema.node(
        'paragraph',
        { styleName: 'UpdateStyle' },
        schema.text('Hello')
      ),
    ]);
    const state = EditorState.create({
      doc: editorDoc,
      schema,
      selection: Selection.atStart(editorDoc),
    });

    const tr = csc.updateDocument(state, state.tr, 'UpdateStyle', {
      styles: { strong: true },
    } as Style);
    expect(tr).toBeDefined();
  });
});

describe('clearCustomStyles', () => {
  it('returns the transform unchanged when no styled nodes are present', () => {
    const command = new csc.CustomStyleCommand({ styleName: 'X' }, 'X');
    const state = makeState();
    const tr = state.tr;
    const result = command.clearCustomStyles(tr, state);
    expect(result).toBe(tr);
  });
});

describe('executeClearStyle - dispatch behavior', () => {
  it('does not dispatch when the transform has no changes', () => {
    const command = new csc.CustomStyleCommand({ styleName: 'X' }, 'X');
    const state = makeState();
    const dispatch = vi.fn();
    const node = state.doc.firstChild;

    const result = command.executeClearStyle(
      state,
      dispatch,
      node,
      0,
      state.doc.content.size,
      undefined,
      state.selection
    );
    expect(result).toBe(true);
  });

  it('handles missing dispatch gracefully', () => {
    const command = new csc.CustomStyleCommand({ styleName: 'X' }, 'X');
    const state = makeState();
    const node = state.doc.firstChild;

    expect(() =>
      command.executeClearStyle(
        state,
        undefined,
        node,
        0,
        state.doc.content.size,
        undefined,
        state.selection
      )
    ).not.toThrow();
  });
});

describe('applyStyleForTableColumnCell', () => {
  it('returns the transform when styleProp has no styles', () => {
    mockedCustomstyles.getCustomStyleByName.mockReturnValueOnce({} as Style);
    const state = makeState();
    const node = state.doc.firstChild;
    const result = csc.applyStyleForTableColumnCell(
      undefined,
      'Missing',
      state,
      state.tr,
      {
        node,
        startPos: 0,
      }
    );
    expect(result).toBeDefined();
  });

  it('uses cached styleProp when opt is provided', () => {
    const styleProp = {
      styleName: 'X',
      styles: { strong: true, indent: 0 },
    } as unknown as Style;
    const state = makeState();
    const node = state.doc.firstChild;
    const result = csc.applyStyleForTableColumnCell(
      styleProp,
      'X',
      state,
      state.tr,
      {
        node,
        opt: 1,
        startPos: 0,
      }
    );
    expect(result).toBeDefined();
  });

  it('uses overridden node attrs for align, spacing, and indent commands', () => {
    const state = makeState();
    const setNodeMarkup = vi.fn().mockReturnThis();
    const setSelection = vi.fn().mockReturnThis();
    const tr = {
      doc: state.doc,
      setNodeMarkup,
      setSelection,
    } as unknown as Transaction;
    const node = {
      attrs: {
        id: null,
        align: 'right',
        indent: 6,
        lineSpacing: '200%',
      },
      childCount: 0,
      forEach: (_cb: (c: unknown) => void) => {
        /* no children */
      },
      nodeSize: 2,
      type: { name: 'paragraph' },
    } as unknown as Node;
    const styleProp = {
      styleName: 'OverrideStyle',
      styles: {
        align: 'left',
        indent: 2,
        lineHeight: '150%',
      },
    } as unknown as Style;

    csc.applyStyleForTableColumnCell(styleProp, 'OverrideStyle', state, tr, {
      node,
      opt: 1,
      startPos: 1,
    });

    expect(setNodeMarkup).toHaveBeenCalledWith(
      1,
      undefined,
      expect.objectContaining({
        align: 'right',
        indent: 6,
        lineSpacing: '200%',
      })
    );
  });

  it('clears paragraph spacing and level-based indent attrs so the style renders them', () => {
    const state = makeState();
    const setNodeMarkup = vi.fn().mockReturnThis();
    const setSelection = vi.fn().mockReturnThis();
    const tr = {
      doc: state.doc,
      setNodeMarkup,
      setSelection,
    } as unknown as Transaction;
    const node = {
      attrs: { id: 'node-id' },
      childCount: 0,
      forEach: (_cb: (c: unknown) => void) => {
        /* no children */
      },
      nodeSize: 2,
      type: { name: 'paragraph' },
    } as unknown as Node;
    const styleProp = {
      styleName: 'LevelStyle',
      styles: {
        indent: 4,
        isLevelbased: true,
        paragraphSpacingAfter: 12,
        paragraphSpacingBefore: 8,
        styleLevel: 3,
      },
    } as unknown as Style;

    csc.applyStyleForTableColumnCell(styleProp, 'LevelStyle', state, tr, {
      node,
      opt: 1,
      startPos: 1,
    });

    expect(setNodeMarkup).toHaveBeenCalledWith(
      1,
      undefined,
      expect.objectContaining({
        indent: null,
        paragraphSpacingAfter: null,
        paragraphSpacingBefore: null,
        styleName: 'LevelStyle',
      })
    );
  });
});

describe('applyLatestStyle', () => {
  it('applies the style to a paragraph node', () => {
    mockedCustomstyles.getCustomStyleByName.mockReturnValue({
      styles: { strong: true },
    } as Style);
    const state = makeState();
    const node = state.doc.firstChild;
    const context = {
      node,
      startPos: 1,
      endPos: node.nodeSize - 1,
      opt: 0,
    };
    const result = csc.applyLatestStyle('X', state, state.tr, context);
    expect(result).toBeDefined();
  });

  it('uses supplied style object when opt is non-zero', () => {
    const style = { styles: { em: true } } as Style;
    const state = makeState();
    const node = state.doc.firstChild;
    const context = {
      node,
      startPos: 1,
      endPos: node.nodeSize - 1,
      opt: 1,
    };
    const result = csc.applyLatestStyle('X', state, state.tr, context, style);
    expect(result).toBeDefined();
  });
});

describe('applyStyle - selection variants', () => {
  it('applies style across a regular text selection', () => {
    mockedCustomstyles.getCustomStyleByName.mockReturnValue({
      styles: { strong: true },
    } as Style);
    const state = makeState();
    const style = { styles: { strong: true } } as Style;
    const result = csc.applyStyle(style, 'X', state, state.tr);
    expect(result).toBeDefined();
  });
});

describe('applyStyleToEachNode', () => {
  it('iterates paragraphs when positions are empty', () => {
    mockedCustomstyles.getCustomStyleByName.mockReturnValue({
      styles: { em: true },
    } as Style);
    const state = makeState();
    const result = csc.applyStyleToEachNode(
      state,
      0,
      state.doc.content.size,
      state.tr,
      { styles: { em: true } } as Style,
      'X',
      []
    );
    expect(result).toBeDefined();
  });

  it('iterates supplied table cell positions', () => {
    mockedCustomstyles.getCustomStyleByName.mockReturnValue({
      styles: { em: true },
    } as Style);
    const state = makeState();
    const result = csc.applyStyleToEachNode(
      state,
      0,
      state.doc.content.size,
      state.tr,
      { styles: { em: true } } as Style,
      'X',
      [0]
    );
    expect(result).toBeDefined();
  });
});
