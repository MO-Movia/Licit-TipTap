/**
 * @license MIT
 * @copyright Copyright 2025 Modus Operandi Inc. All Rights Reserved.
 */

import { EditorState, TextSelection } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import LinkSetURLCommand from './linkSetURLCommand';
import { Transform } from '@tiptap/pm/transform';
import { Schema } from '@tiptap/pm/model';
import { EditorViewEx } from '../constants';
import { getEditorRuntime } from '../../commands/runtimePlugin';
import { CustomstylePlugin } from '../../plugins/custom-styles';

import type { Mock } from 'vitest';
vi.mock('../../commands', () =>
  mockModule(async () => {
    const actual = await vi.importActual('../../commands');
    return {
      ...actual,
      findNodesWithSameMark: vi.fn().mockReturnValue({
        mark: { attrs: { href: 'https://google.com' } },
      }),
    };
  })
);

vi.mock('../../commands/runtimePlugin', () =>
  mockModule(() => ({
    getEditorRuntime: vi.fn(),
    createRuntimePlugin: vi.fn(() => ({})),
    RUNTIME_PLUGIN_KEY: {},
  }))
);

vi.mock('../plugins/selectionPlaceholderPlugin', () =>
  mockModule(async () => {
    const actual = await vi.importActual(
      '../plugins/selectionPlaceholderPlugin'
    );

    return {
      ...actual,
      hideSelectionPlaceholder: vi.fn().mockReturnValue({
        setSelection: vi.fn().mockReturnThis(),
      }),
    };
  })
);

describe('LinkSetURLCommand', () => {
  afterEach(() => {
    vi.clearAllMocks(); // Clear mocks after each test
    (getEditorRuntime as Mock).mockReset();
  });

  const lsc = new LinkSetURLCommand();
  // Mock state and selection
  const mySchema = new Schema({
    nodes: {
      doc: {
        attrs: { lineSpacing: { default: 'test' } },
        content: 'block+',
      },
      paragraph: {
        attrs: {
          lineSpacing: { default: 'test' },
          styleName: { default: null },
          objectId: { default: null },
          selectionId: { default: null },
          capco: { default: null },
          reset: { default: null },
        },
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

  const state = {
    doc: dummyDoc,
    selection: {
      from: 0,
      to: 0,
      $head: {
        depth: 1,
        node: vi.fn(() => ({ type: { spec: { tableRole: '' } } })),
      },
    },
  };

  it('should be defined', () => {
    expect(lsc).toBeDefined();
  });
  it('should handle isEnabled with TextSelection.create', () => {
    expect(
      lsc.isEnabled({
        schema: { marks: { link: {} } },
        selection: TextSelection.create(state.doc, 0, 1),
      } as unknown as EditorState)
    ).toBeDefined();
  });
  it('should handle return false if markType is null', () => {
    const result = lsc.isEnabled({
      schema: { marks: {} },
      selection: TextSelection.create(state.doc, 0, 1),
    } as unknown as EditorState);

    expect(result).toBeFalsy();
  });
  it('should handle isEnabled', () => {
    expect(
      lsc.isEnabled({
        schema: { marks: { link: {} } },
        selection: { from: 0, to: 1 } as unknown as TextSelection,
      } as unknown as EditorState)
    ).toBeDefined();
  });
  it('should handle waitForUserInput', () => {
    expect(
      lsc.waitForUserInput(
        {
          doc: { nodeAt: () => {} },
          schema: { marks: { link: {} } },
          selection: { from: 0, to: 1 },
        } as unknown as EditorState,
        () => {}
      )
    ).toBeDefined();
  });
  it('waitForUserInput should return undefined if markType is empty', async () => {
    const result = await lsc.waitForUserInput({
      doc: { nodeAt: () => {} },
      schema: { marks: { link: null } },
      selection: TextSelection.create(state.doc, 0, 1),
    } as unknown as EditorState);

    expect(result).toBeFalsy();
  });

  it('should handle waitForUserInput with popup', () => {
    lsc._popUp = {};
    expect(
      lsc.waitForUserInput(
        {
          doc: { nodeAt: () => {} },
          schema: { marks: { link: {} } },
          selection: { from: 0, to: 1 },
        } as unknown as EditorState,
        () => {}
      )
    ).toBeDefined();
  });
  it('should handle executeWithUserInput with href null', () => {
    expect(
      lsc.executeWithUserInput(
        {
          doc: { nodeAt: () => {} },
          schema: { marks: { link: null } },
          selection: { from: 0, to: 1 },
        } as unknown as EditorState,
        () => {}
      )
    ).toBeDefined();
  });
  it('should handle executeWithUserInput with valid href', () => {
    const result = lsc.executeWithUserInput(
      {
        doc: { nodeAt: () => {} },
        schema: { marks: { link: {} } },
        selection: { from: 0, to: 1 },
      } as unknown as EditorState,
      () => {},
      { focus: vi.fn() } as unknown as EditorViewEx,
      'https://google.com'
    );

    expect(result).toBeTruthy();
  });
  it('should handle cancel', () => {
    expect(lsc.cancel()).toBe(null);
  });
  it('should handle executeCustom', () => {
    expect(
      lsc.executeCustom(
        {} as unknown as EditorState,
        {} as unknown as Transform,
        0,
        1
      )
    ).toBeDefined();
  });

  it('should include generated table numbering and capco in inner link labels', () => {
    const linkDoc = mySchema.node('doc', null, [
      mySchema.node(
        'paragraph',
        { styleName: 'Chapter', objectId: 'chapter-1' },
        [mySchema.text('CHAPTER 1')]
      ),
      mySchema.node(
        'paragraph',
        { styleName: 'Table Caption', objectId: 'table-1', capco: 'TBD' },
        [mySchema.text('TABLE123')]
      ),
    ]);

    const result = lsc.fetchInnerLinkSelectionIds(
      { state: { doc: linkDoc } } as unknown as EditorViewEx,
      [{ name: 'Chapter', level: 1 }],
      [],
      [{ name: 'Table Caption', level: 2, prefix: 'TABLE A', tot: true }]
    );

    expect(result.tables[0]).toEqual({
      id: '#chapter-1',
      label: '1 CHAPTER 1',
      children: [
        {
          id: '#table-1',
          label: 'TABLE A1.1 (TBD) TABLE123',
        },
      ],
    });
  });

  it('groups targets before the first TOC item under a default preface item', () => {
    const linkDoc = mySchema.node('doc', null, [
      mySchema.node(
        'paragraph',
        { styleName: 'Figure Caption', objectId: 'preface-figure' },
        [mySchema.text('Preface figure')]
      ),
      mySchema.node(
        'paragraph',
        { styleName: 'Chapter', objectId: 'chapter-1' },
        [mySchema.text('CHAPTER 1')]
      ),
      mySchema.node(
        'paragraph',
        { styleName: 'Figure Caption', objectId: 'chapter-figure' },
        [mySchema.text('Chapter figure')]
      ),
    ]);

    const result = lsc.fetchInnerLinkSelectionIds(
      { state: { doc: linkDoc } } as unknown as EditorViewEx,
      [{ name: 'Chapter', level: 1 }],
      [{ name: 'Figure Caption', level: 2, prefix: 'FIGURE ', tof: true }],
      []
    );

    expect(result.figures).toEqual([
      expect.objectContaining({
        id: '#preface',
        label: 'PREFACE',
        children: [
          expect.objectContaining({
            id: '#preface-figure',
          }),
        ],
      }),
      expect.objectContaining({
        id: '#chapter-1',
        children: [
          expect.objectContaining({
            id: '#chapter-figure',
          }),
        ],
      }),
    ]);
  });

  it('loads styled inner-link sections from custom-style plugin state', async () => {
    const command = new LinkSetURLCommand();
    const linkDoc = mySchema.node('doc', null, [
      mySchema.node(
        'paragraph',
        { styleName: 'Normal', objectId: 'paragraph-1' },
        [mySchema.text('Regular paragraph')]
      ),
    ]);
    const customStyles = [
      {
        styleName: 'Chapter',
        styles: { toc: true, styleLevel: 1 },
      },
      {
        styleName: 'Figure Caption',
        styles: { tof: true, styleLevel: 2, prefixValue: 'FIGURE ' },
      },
      {
        styleName: 'Table Caption',
        styles: { tot: true, styleLevel: 2, prefixValue: 'TABLE ' },
      },
    ];
    const fetchInnerLinkSelectionIds = vi.fn().mockResolvedValue([
      {
        type: 'paragraph',
        attrs: { styleName: 'Chapter', objectId: 'chapter-1' },
        content: [{ type: 'text', text: 'Chapter title' }],
      },
      {
        type: 'paragraph',
        attrs: { styleName: 'Figure Caption', objectId: 'figure-1' },
        content: [{ type: 'text', text: 'Figure caption' }],
      },
      {
        type: 'paragraph',
        attrs: { styleName: 'Table Caption', objectId: 'table-1' },
        content: [{ type: 'text', text: 'Table caption' }],
      },
      {
        type: 'paragraph',
        attrs: { styleName: 'Normal', objectId: 'runtime-paragraph-1' },
        content: [{ type: 'text', text: 'Runtime paragraph' }],
      },
    ]);

    (getEditorRuntime as Mock).mockReturnValue({
      fetchInnerLinkSelectionIds,
    });

    const state = EditorState.create({
      schema: mySchema,
      doc: linkDoc,
      plugins: [new CustomstylePlugin({ styles: customStyles })],
    });
    const result = await command.showTocList({
      state,
    } as unknown as EditorViewEx);

    expect(fetchInnerLinkSelectionIds).toHaveBeenCalledWith([
      'Chapter',
      'Figure Caption',
      'Table Caption',
    ]);
    expect(result.toc).toEqual([
      expect.objectContaining({
        id: '#chapter-1',
        label: '1 Chapter title',
      }),
    ]);
    expect(result.figures).toEqual([
      expect.objectContaining({
        id: '#chapter-1',
        children: [
          expect.objectContaining({
            id: '#figure-1',
            label: 'FIGURE 1.1 Figure caption',
          }),
        ],
      }),
    ]);
    expect(result.tables).toEqual([
      expect.objectContaining({
        id: '#chapter-1',
        children: [
          expect.objectContaining({
            id: '#table-1',
            label: 'TABLE 1.1 Table caption',
          }),
        ],
      }),
    ]);
    expect(result.paragraphs).toEqual([
      expect.objectContaining({
        id: '#chapter-1',
        children: [
          expect.objectContaining({
            id: '#runtime-paragraph-1',
            label: 'Runtime paragraph',
          }),
        ],
      }),
    ]);
  });

  it('_popup should contain close once it created', async () => {
    lsc._popUp = null;
    (getEditorRuntime as Mock).mockReturnValue({
      openLinkDialog: vi.fn(),
    });
    const response = lsc.waitForUserInput(
      {
        doc: { nodeAt: () => {} },
        schema: { marks: { link: {} } },
        selection: { from: 0, to: 1 },
      } as unknown as EditorState,
      () => {},
      { state: {} } as unknown as EditorView
    );
    const onCloseCallback = lsc._popUp?.close;
    if (onCloseCallback) {
      onCloseCallback('mocked value');
    }

    // Assert that the resolve function was called with the expected value
    await expect(response).resolves.toEqual({
      href: 'mocked value',
      linkDisplayText: 'mocked value',
    });
  });

  it('opens the link dialog from editor view runtime when RuntimeService is empty', async () => {
    const command = new LinkSetURLCommand();
    const linkItems = {
      toc: [],
      figures: [],
      tables: [],
      paragraphs: [],
    };
    vi.spyOn(command, 'showTocList').mockResolvedValue(linkItems);
    const openLinkDialog = vi.fn((_href, _text, applyLink) => {
      applyLink?.('https://view-runtime.com', 'view runtime');
    });
    (getEditorRuntime as Mock).mockReturnValue({ openLinkDialog });

    const response = command.waitForUserInput(
      {
        doc: {
          textBetween: vi.fn().mockReturnValue('selected text'),
        },
        schema: { marks: { link: {} } },
        selection: { from: 0, to: 1 },
      } as unknown as EditorState,
      () => {},
      { state: {} } as unknown as EditorViewEx
    );

    await expect(response).resolves.toEqual({
      href: 'https://view-runtime.com',
      linkDisplayText: 'view runtime',
    });
    expect(openLinkDialog).toHaveBeenCalledWith(
      'https://google.com',
      'selected text',
      expect.any(Function),
      expect.any(Function),
      linkItems
    );
  });

  describe('Marktype null', () => {
    it('should resolve immediately if no valid markType exists', async () => {
      const mockData = {
        doc: { nodeAt: () => {} },
        schema: { marks: { link: null } },
        selection: { from: 0, to: 1 },
        test: 'New',
      } as unknown as EditorState;

      lsc._popUp = null;

      const result = await lsc.waitForUserInput(mockData, () => {});

      expect(result).toBeUndefined(); // Resolves immediately when no valid mark type is found
    });
  });
});
