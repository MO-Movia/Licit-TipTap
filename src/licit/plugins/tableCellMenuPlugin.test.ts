/**
 * @license MIT
 * @copyright Copyright 2025 Modus Operandi Inc. All Rights Reserved.
 */

import { EditorState } from '@tiptap/pm/state';
import { EditorView } from '@tiptap/pm/view';
import { Schema } from '@tiptap/pm/model';

import TableCellMenuPlugin from './tableCellMenuPlugin';
import findActionableCell from '../findActionableCell';
import { getUiHost } from '../uiHost';
import isElementFullyVisible from '../isElementFullyVisible';

import type { Mock } from 'vitest';
// Mock dependencies
vi.mock('../findActionableCell', () => mockModule(() => vi.fn()));
vi.mock('../uiHost', () => mockModule(() => ({ getUiHost: vi.fn() })));
vi.mock('../isElementFullyVisible', () => mockModule(() => vi.fn()));

const openTableCellMenu = (): Mock =>
  (getUiHost as Mock).mock.results.at(-1)?.value?.openTableCellMenu as Mock;

describe('TableCellMenuPlugin', () => {
  let plugin: TableCellMenuPlugin;
  let editorView: EditorView;
  let state: EditorState;

  beforeEach(() => {
    plugin = new TableCellMenuPlugin();

    // Mock state and selection
    const mySchema = new Schema({
      nodes: {
        doc: {
          attrs: { lineSpacing: { default: 'test' } },
          content: 'block+',
        },
        paragraph: {
          attrs: { lineSpacing: { default: 'test' } },
          content: 'text*',
          group: 'block',
        },
        heading: {
          attrs: { lineSpacing: { default: 'test' } },
          content: 'text*',
          group: 'block',
          defining: true,
        },
        bullet_list: {
          content: 'list_item+',
          group: 'block',
        },
        list_item: {
          attrs: { lineSpacing: { default: 'test' } },
          content: 'paragraph',
          defining: true,
        },
        blockquote: {
          attrs: { lineSpacing: { default: 'test' } },
          content: 'block+',
          group: 'block',
        },
        text: {
          inline: true,
        },
      },
    });
    const dummyDoc = mySchema.node('doc', null, [
      mySchema.node('heading', { marks: [] }, [mySchema.text('Heading 1')]),
      mySchema.node('paragraph', { marks: [] }, [
        mySchema.text('This is a paragraph'),
      ]),
      mySchema.node('bullet_list', { marks: [] }, [
        mySchema.node('list_item', { marks: [] }, [
          mySchema.node('paragraph', { marks: [] }, [
            mySchema.text('List item 1'),
          ]),
        ]),
        mySchema.node('list_item', { marks: [] }, [
          mySchema.node('paragraph', { marks: [] }, [
            mySchema.text('List item 2'),
          ]),
        ]),
      ]),
      mySchema.node('blockquote', { marks: [] }, [
        mySchema.node('paragraph', { marks: [] }, [
          mySchema.text('This is a blockquote'),
        ]),
      ]),
    ]);

    // Mock ProseMirror editor state
    state = {
      doc: dummyDoc,
      schema: mySchema,
      selection: {},
      tr: {
        setSelection: vi.fn().mockReturnThis(),
      },
    } as unknown as EditorState;
    editorView = {
      state,
      readOnly: false,
      disabled: false,
      dispatch: vi.fn(),
      domAtPos: vi.fn().mockReturnValue({ node: document.createElement('td') }),
    } as unknown as EditorView;
  });

  it('should create a new plugin instance', () => {
    expect(plugin).toBeInstanceOf(TableCellMenuPlugin);
  });

  it('should not create popup when no actionable cell is found', () => {
    (findActionableCell as Mock).mockReturnValue(null);

    const tooltipView = plugin.spec.view(editorView);
    tooltipView.update(editorView, state);

    expect(findActionableCell).toHaveBeenCalledWith(state);
    expect(openTableCellMenu()).toBeUndefined();
  });

  it('should call destroy if domFound  is null', () => {
    (findActionableCell as Mock).mockReturnValue({ pos: 10 });
    const mockPopup = { close: vi.fn() };

    const tooltipView = plugin.spec.view(editorView);
    editorView.domAtPos = vi.fn().mockReturnValue(null);
    (tooltipView as unknown as { _popUp: { close: Mock } })._popUp = mockPopup;
    tooltipView.update(editorView, state);
    expect(findActionableCell).toHaveBeenCalledWith(state);
    expect(mockPopup.close).toHaveBeenCalled();
  });

  it('should open the host cell menu when actionable cell is found and visible', () => {
    (findActionableCell as Mock).mockReturnValue({ pos: 10 });
    (isElementFullyVisible as Mock).mockReturnValue(true);
    const openTableCellMenuSpy = vi.fn().mockReturnValue({
      close: vi.fn(),
      update: vi.fn(),
    });
    (getUiHost as Mock).mockReturnValue({
      openTableCellMenu: openTableCellMenuSpy,
    });

    const tooltipView = plugin.spec.view(editorView);
    tooltipView.update(editorView, state);

    expect(openTableCellMenuSpy).toHaveBeenCalled();
  });

  it('should anchor the cell menu to closest table cell when domAtPos returns a child node', () => {
    const td = document.createElement('td');
    const paragraph = document.createElement('p');
    const text = document.createTextNode('Cell text');
    paragraph.appendChild(text);
    td.appendChild(paragraph);
    document.body.appendChild(td);

    (findActionableCell as Mock).mockReturnValue({ pos: 10 });
    (isElementFullyVisible as Mock).mockReturnValue(true);
    editorView.domAtPos = vi.fn().mockReturnValue({ node: text });
    const openTableCellMenuSpy = vi.fn().mockReturnValue({
      close: vi.fn(),
      update: vi.fn(),
    });
    (getUiHost as Mock).mockReturnValue({
      openTableCellMenu: openTableCellMenuSpy,
    });

    const tooltipView = plugin.spec.view(editorView);
    tooltipView.update(editorView, state);

    expect(isElementFullyVisible).toHaveBeenCalledWith(td);
    expect(openTableCellMenuSpy).toHaveBeenCalledWith(
      expect.objectContaining({ anchor: td })
    );

    document.body.removeChild(td);
  });

  it('should close existing popup if cell is not fully visible', () => {
    (findActionableCell as Mock).mockReturnValue({ pos: 10 });
    (isElementFullyVisible as Mock).mockReturnValue(false);
    const openTableCellMenuSpy = vi.fn();
    (getUiHost as Mock).mockReturnValue({
      openTableCellMenu: openTableCellMenuSpy,
    });

    const tooltipView = plugin.spec.view(editorView);
    tooltipView.update(editorView, state);

    expect(openTableCellMenuSpy).not.toHaveBeenCalled();
  });

  it('should handle _onScroll when popup is null', () => {
    const tooltipView = plugin.spec.view(editorView);

    // Set up state where _popUp is null
    (tooltipView as unknown as { _popUp: null })._popUp = null;
    (tooltipView as unknown as { _cellElement: HTMLElement })._cellElement =
      document.createElement('td');

    // Call _onScroll directly
    const onScroll = (tooltipView as unknown as { _onScroll: () => void })
      ._onScroll;

    // Should return early without errors
    expect(() => onScroll()).not.toThrow();
  });

  it('should handle _onScroll when cellElement is null', () => {
    const tooltipView = plugin.spec.view(editorView);

    const mockPopup = { close: vi.fn(), update: vi.fn() };
    (tooltipView as unknown as { _popUp: typeof mockPopup })._popUp = mockPopup;
    (tooltipView as unknown as { _cellElement: null })._cellElement = null;

    // Call _onScroll directly
    const onScroll = (tooltipView as unknown as { _onScroll: () => void })
      ._onScroll;

    // Should return early without errors
    expect(() => onScroll()).not.toThrow();
  });

  it('should handle _onClose when scrollHandle is null', () => {
    const tooltipView = plugin.spec.view(editorView);

    const mockPopup = { close: vi.fn(), update: vi.fn() };
    (tooltipView as unknown as { _popUp: typeof mockPopup })._popUp = mockPopup;
    (tooltipView as unknown as { _scrollHandle: null })._scrollHandle = null;

    // Call _onClose directly
    const onClose = (tooltipView as unknown as { _onClose: () => void })
      ._onClose;

    // Should not throw when scrollHandle is null
    expect(() => onClose()).not.toThrow();
    expect((tooltipView as unknown as { _popUp: null })._popUp).toBeNull();
  });
});
