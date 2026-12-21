/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Schema } from '@tiptap/pm/model';
import { EditorState } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import { openTableStylePicker } from './tableStylePicker';
import { getUiHost } from '../uiHost';
import {
  canEditCustomStyles,
  getCustomStyle,
  getCustomStyleByName,
  getCustomStylesFromState,
  isDefaultStyleName,
} from '../../plugins/custom-styles/customStyle';
import { getDetailsBullet } from '../../plugins/custom-styles/CustomStyleNodeSpec';
import { applyTableStyle } from '../extensions/tableEx/tableStyle';

vi.mock('../uiHost', () => ({
  getUiHost: vi.fn(),
}));

vi.mock('../../plugins/custom-styles/customStyle', () => ({
  canEditCustomStyles: vi.fn(),
  getCustomStylesFromState: vi.fn(),
  getDefaultStyleName: vi.fn(() => 'None'),
  isDefaultStyleName: vi.fn(),
  getCustomStyleByName: vi.fn(),
  getCustomStyle: vi.fn(),
}));

vi.mock('../../plugins/custom-styles/CustomStyleNodeSpec', () => ({
  getDetailsBullet: vi.fn(),
}));

vi.mock('../extensions/tableEx/tableStyle', () => ({
  applyTableStyle: vi.fn(),
  TABLE_STYLE_NAME_ATTRIBUTE: 'tableStyleName',
}));

function createSchema() {
  return new Schema({
    nodes: {
      doc: { content: 'block+' },
      table: {
        content: 'inline*',
        group: 'block',
        tableRole: 'table',
        attrs: { tableStyleName: { default: null } },
        toDOM: () => ['table', 0],
        parseDOM: [{ tag: 'table' }],
      },
      paragraph: {
        content: 'inline*',
        group: 'block',
        toDOM: () => ['p', 0],
        parseDOM: [{ tag: 'p' }],
      },
      text: { group: 'inline' },
    },
  });
}

function createView(withTable = true) {
  const schema = createSchema();
  const child = withTable
    ? schema.nodes.table.create({ tableStyleName: 'Configured' }, schema.text('x'))
    : schema.nodes.paragraph.create(null, schema.text('x'));
  const state = EditorState.create({
    schema,
    doc: schema.nodes.doc.create(null, child),
  });
  return {
    state,
    dispatch: vi.fn(),
  } as unknown as EditorView;
}

function flushPromiseChain(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe('openTableStylePicker', () => {
  const anchor = document.createElement('button');

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(isDefaultStyleName).mockImplementation(
      (name) => !name || name === 'None' || name === 'default'
    );
    vi.mocked(getCustomStylesFromState).mockReturnValue([]);
    vi.mocked(canEditCustomStyles).mockReturnValue(true);
    vi.mocked(getCustomStyleByName).mockReturnValue({ styleName: 'None' });
    vi.mocked(getCustomStyle).mockReturnValue({ fontWeight: 'bold' });
    vi.mocked(getDetailsBullet).mockReturnValue({
      symbol: '•',
      color: '#f00',
    });
    vi.mocked(applyTableStyle).mockReturnValue({ transaction: true });
  });

  it('returns null when there is no table at the reported position', () => {
    const view = createView(false);

    expect(
      openTableStylePicker({ anchor, getTablePos: () => null, view })
    ).toBeNull();
    expect(
      openTableStylePicker({ anchor, getTablePos: () => 0, view })
    ).toBeNull();
  });

  it('returns null when no host table-style prompt is registered', () => {
    vi.mocked(getUiHost).mockReturnValue(undefined);
    expect(
      openTableStylePicker({ anchor, getTablePos: () => 0, view: createView() })
    ).toBeNull();

    vi.mocked(getUiHost).mockReturnValue({});
    expect(
      openTableStylePicker({ anchor, getTablePos: () => 0, view: createView() })
    ).toBeNull();
  });

  it('sends normalized styles and rich preview metadata to the host', () => {
    const promptTableStyle = vi.fn().mockResolvedValue(undefined);
    vi.mocked(getUiHost).mockReturnValue({ promptTableStyle });
    const style = (styleName, styles = {}) => ({ styleName, styles });
    vi.mocked(getCustomStylesFromState).mockReturnValue([
      null,
      { styleName: '' },
      style('z-last'),
      style('None'),
      style('invalid-level', { hasNumbering: true, styleLevel: '0' }),
      style('decimal-one', {
        hasNumbering: true,
        styleLevel: '1',
        numberingStyle: 'decimal',
      }),
      style('decimal-two', {
        hasNumbering: true,
        styleLevel: '2',
        numberingStyle: 'decimal-period',
        prefixValue: 'P',
      }),
      style('decimal-parenthesis', {
        hasNumbering: true,
        styleLevel: '2',
        numberingStyle: 'decimal-parenthesis',
      }),
      style('decimal-bracket', {
        hasNumbering: true,
        styleLevel: '1',
        numberingStyle: 'decimal-bracket',
      }),
      style('upper-alpha-period', {
        hasNumbering: true,
        styleLevel: '1',
        numberingStyle: 'upper-alpha-period',
      }),
      style('upper-alpha-parenthesis', {
        hasNumbering: true,
        styleLevel: '1',
        numberingStyle: 'upper-alpha-parenthesis',
      }),
      style('upper-alpha-bracket', {
        hasNumbering: true,
        styleLevel: '1',
        numberingStyle: 'upper-alpha-bracket',
      }),
      style('lower-alpha-parenthesis', {
        hasNumbering: true,
        styleLevel: '1',
        numberingStyle: 'lower-alpha-parenthesis',
      }),
      style('lower-alpha-bracket', {
        hasNumbering: true,
        styleLevel: '1',
        numberingStyle: 'lower-alpha-bracket',
      }),
      style('lower-alpha', {
        hasNumbering: true,
        styleLevel: '2',
        numberingStyle: 'lower-alpha',
        prefixValue: 'L',
      }),
      style('lower-roman', {
        hasNumbering: true,
        styleLevel: '1',
        numberingStyle: 'lower-roman',
      }),
      style('decimal-default', {
        isList: true,
        styleLevel: '1',
        numberingStyle: 'unknown',
      }),
      style('bullet', {
        hasBullet: true,
        bulletLevel: 'bullet-level',
        boldNumbering: true,
        boldPartial: true,
        boldSentence: true,
      }),
      style('bullet-no-details', {
        hasBullet: true,
        bulletLevel: 'missing-level',
      }),
      style('with-preview'),
    ]);
    vi.mocked(getDetailsBullet).mockImplementation((level) =>
      level === 'bullet-level' ? { symbol: '◦', color: '#00f' } : null
    );
    vi.mocked(getCustomStyleByName).mockImplementation((styleName) =>
      styleName === 'with-preview'
        ? { styleName, styles: { fontName: 'Georgia' } }
        : { styleName }
    );

    const view = createView();
    const handle = openTableStylePicker({
      anchor,
      getTablePos: () => 0,
      view,
    });

    expect(handle).not.toBeNull();
    expect(promptTableStyle).toHaveBeenCalledTimes(1);
    const request = promptTableStyle.mock.calls[0][0] as {
      anchor: unknown;
      selectedStyleName: string;
      canEditStyle: boolean;
      styles: Array<{ styleName: string; level: string }>;
    };
    expect(request.anchor).toBe(anchor);
    expect(request.selectedStyleName).toBe('Configured');
    expect(request.canEditStyle).toBe(true);
    expect(request.styles[0].styleName).toBe('None');
    expect(request.styles[1].styleName).toBe('z-last');
    expect(request.styles.at(-1).styleName).toBe('with-preview');

    const levels = Object.fromEntries(
      request.styles.map((entry) => [entry.styleName, entry.level])
    );
    expect(levels['invalid-level']).toBe('');
    expect(levels['decimal-one']).toBe('1.');
    expect(levels['decimal-two']).toBe('P1.1');
    expect(levels['decimal-parenthesis']).toBe('1).1)');
    expect(levels['decimal-bracket']).toBe('(1)');
    expect(levels['upper-alpha-period']).toBe('A.');
    expect(levels['upper-alpha-parenthesis']).toBe('A)');
    expect(levels['upper-alpha-bracket']).toBe('(A)');
    expect(levels['lower-alpha-parenthesis']).toBe('a)');
    expect(levels['lower-alpha-bracket']).toBe('(a)');
    expect(levels['lower-alpha']).toBe('La.a');
    expect(levels['lower-roman']).toBe('i.');
    expect(levels['decimal-default']).toBe('1.');
    expect(levels.bullet).toBe('');

    const bullet = request.styles.find((entry) => entry.styleName === 'bullet');
    expect(bullet).toMatchObject({
      bulletSymbol: '◦',
      bulletColor: '#00f',
      boldNumbering: true,
      boldPartial: true,
      boldSentence: true,
    });
    const missingBullet = request.styles.find(
      (entry) => entry.styleName === 'bullet-no-details'
    );
    expect(missingBullet.bulletSymbol).toBe('');
    expect(missingBullet.bulletColor).toBe('');
    expect(
      request.styles.find((entry) => entry.styleName === 'with-preview')
        .previewStyle
    ).toEqual({ fontWeight: 'bold' });
  });

  it('applies a selected style and invokes close/select callbacks', async () => {
    const promptTableStyle = vi.fn().mockResolvedValue('Chosen');
    vi.mocked(getUiHost).mockReturnValue({ promptTableStyle });
    const view = createView();
    const onClose = vi.fn();
    const onSelect = vi.fn();

    openTableStylePicker({
      anchor,
      getTablePos: () => 0,
      onClose,
      onSelect,
      view,
    });
    await flushPromiseChain();

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(applyTableStyle).toHaveBeenCalledWith(
      view.state,
      expect.objectContaining({ steps: [] }),
      0,
      'Chosen'
    );
    expect(view.dispatch).toHaveBeenCalledWith({ transaction: true });
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('does not apply a selection after the handle is closed', async () => {
    const promptTableStyle = vi.fn().mockResolvedValue('Chosen');
    vi.mocked(getUiHost).mockReturnValue({ promptTableStyle });
    const view = createView();
    const handle = openTableStylePicker({
      anchor,
      getTablePos: () => 0,
      view,
    });

    handle.close();
    await flushPromiseChain();

    expect(view.dispatch).not.toHaveBeenCalled();
  });

  it.each([undefined, null, 1])(
    'ignores a non-string prompt result: %p',
    async (selected) => {
      const promptTableStyle = vi.fn().mockResolvedValue(selected);
      vi.mocked(getUiHost).mockReturnValue({ promptTableStyle });
      const view = createView();

      openTableStylePicker({ anchor, getTablePos: () => 0, view });
      await flushPromiseChain();

      expect(view.dispatch).not.toHaveBeenCalled();
    }
  );

  it('ignores the selection when the table position disappears', async () => {
    const promptTableStyle = vi.fn().mockResolvedValue('Chosen');
    vi.mocked(getUiHost).mockReturnValue({ promptTableStyle });
    const view = createView();
    let calls = 0;
    const getTablePos = vi.fn(() => (calls++ === 0 ? 0 : null));

    openTableStylePicker({ anchor, getTablePos, view });
    await flushPromiseChain();

    expect(view.dispatch).not.toHaveBeenCalled();
  });

  it('ignores the selection when the current position no longer resolves to a table', async () => {
    const promptTableStyle = vi.fn().mockResolvedValue('Chosen');
    vi.mocked(getUiHost).mockReturnValue({ promptTableStyle });
    const view = createView();
    const originalTable = view.state.doc.nodeAt(0);
    const nodeAt = vi
      .spyOn(view.state.doc, 'nodeAt')
      .mockReturnValueOnce(originalTable)
      .mockReturnValue(null);

    openTableStylePicker({ anchor, getTablePos: () => 0, view });
    await flushPromiseChain();

    expect(nodeAt).toHaveBeenCalledTimes(2);
    expect(view.dispatch).not.toHaveBeenCalled();
    nodeAt.mockRestore();
  });

  it('warns and closes when the host prompt rejects', async () => {
    const error = new Error('cancelled');
    const promptTableStyle = vi.fn().mockRejectedValue(error);
    vi.mocked(getUiHost).mockReturnValue({ promptTableStyle });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const onClose = vi.fn();

    openTableStylePicker({
      anchor,
      getTablePos: () => 0,
      onClose,
      view: createView(),
    });
    await flushPromiseChain();

    expect(warn).toHaveBeenCalledWith(error);
    expect(onClose).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});
