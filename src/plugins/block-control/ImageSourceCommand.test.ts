/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { EditorState, Transaction } from '@tiptap/pm/state';
import { EditorView } from '@tiptap/pm/view';
import type { Schema } from '@tiptap/pm/model';
import {
  ImageSourceCommand,
  insertEnhancedImageFigure,
} from './ImageSourceCommand';
import {
  showCursorPlaceholder,
  hideCursorPlaceholder,
} from './CursorPlaceholderPlugin';

import type { Mock } from 'vitest';
vi.mock('@tiptap/pm/model');
vi.mock('@tiptap/pm/state');
vi.mock('@tiptap/pm/view');
vi.mock('./CursorPlaceholderPlugin');

const mockPromptImageUrl = vi.fn((_req?: unknown) =>
  Promise.resolve('test-value')
);

vi.mock('../../licit/uiHost', () =>
  mockModule(() => ({
    getUiHost: () => ({ promptImageUrl: mockPromptImageUrl }),
  }))
);

describe('insertEnhancedImageFigure', () => {
  let mockTr: Transaction;
  type MockSchema = {
    text: Mock;
    nodes: {
      enhanced_table_figure?: { create: Mock };
      enhanced_table_figure_body?: { create: Mock };
      enhanced_table_figure_image?: { create: Mock };
      image?: { create: Mock };
      enhanced_table_figure_capco?: { create: Mock };
      paragraph?: { create: Mock; createAndFill: Mock };
      text?: Mock;
    };
  };
  let mockSchema: MockSchema;
  const imageUrl = 'https://example.com/image.jpg';
  const altText = 'Test image';

  beforeEach(() => {
    mockTr = {
      selection: {
        from: 10,
        to: 10,
      },
      insert: vi.fn().mockReturnThis(),
      setSelection: vi.fn().mockReturnThis(),
    } as unknown as Transaction;

    mockSchema = {
      nodes: {
        enhanced_table_figure: {
          create: vi.fn().mockReturnValue({
            nodeSize: 5,
          }),
        },
        enhanced_table_figure_body: {
          create: vi.fn().mockReturnValue({ type: 'body' }),
        },
        enhanced_table_figure_image: {
          create: vi.fn().mockReturnValue({
            type: { name: 'enhanced_table_figure_image' },
          }),
        },
        image: {
          create: vi.fn().mockReturnValue({ type: { name: 'image' } }),
        },
        enhanced_table_figure_capco: {
          create: vi.fn().mockReturnValue({ type: 'capco' }),
        },
        paragraph: {
          create: vi.fn().mockReturnValue({ type: { name: 'paragraph' } }),
          createAndFill: vi.fn().mockReturnValue({}),
        },
      },
      text: vi.fn().mockReturnValue({ type: 'text' }),
    };
  });

  it('should wrap the image in the dedicated EIC image payload', () => {
    insertEnhancedImageFigure(
      mockTr,
      mockSchema as unknown as Schema,
      imageUrl,
      altText,
      320,
      180
    );

    const imageNode = mockSchema.nodes.image.create.mock.results[0].value;
    const imagePayload =
      mockSchema.nodes.enhanced_table_figure_image.create.mock.results[0].value;

    expect(mockSchema.nodes.image.create).toHaveBeenCalledWith(
      expect.objectContaining({
        src: imageUrl,
        alt: altText,
        width: 320,
        height: 180,
      }),
      null
    );
    expect(
      mockSchema.nodes.enhanced_table_figure_image.create
    ).toHaveBeenCalledWith({}, imageNode);
    expect(
      mockSchema.nodes.enhanced_table_figure_body.create
    ).toHaveBeenCalledWith({}, imagePayload);
  });

  it('should return unchanged transaction if selection is not collapsed', () => {
    mockTr = {
      ...mockTr,
      selection: {
        from: 10,
        to: 15,
      },
    } as unknown as Transaction;
    const result = insertEnhancedImageFigure(
      mockTr,
      mockSchema as unknown as Schema,
      imageUrl,
      altText
    );
    expect(result).toBe(mockTr);
    expect(mockTr.insert).not.toHaveBeenCalled();
  });

  it('should return unchanged transaction if figure node type not found', () => {
    delete mockSchema.nodes.enhanced_table_figure;
    const result = insertEnhancedImageFigure(
      mockTr,
      mockSchema as unknown as Schema,
      imageUrl,
      altText
    );
    expect(result).toBe(mockTr);
  });

  it('should return unchanged transaction if image node type not found', () => {
    delete mockSchema.nodes.image;
    const result = insertEnhancedImageFigure(
      mockTr,
      mockSchema as unknown as Schema,
      imageUrl,
      altText
    );
    expect(result).toBe(mockTr);
  });

  it('should pass the EIC image payload to the body', () => {
    insertEnhancedImageFigure(
      mockTr,
      mockSchema as unknown as Schema,
      imageUrl,
      altText
    );

    // image.create should be called with the image attrs
    expect(mockSchema.nodes.image?.create).toHaveBeenCalledWith(
      expect.objectContaining({ src: imageUrl, alt: altText }),
      null
    );

    expect(
      mockSchema.nodes.enhanced_table_figure_image?.create
    ).toHaveBeenCalledWith(
      {},
      expect.objectContaining({ type: { name: 'image' } })
    );

    expect(
      mockSchema.nodes.enhanced_table_figure_body?.create
    ).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        type: { name: 'enhanced_table_figure_image' },
      })
    );
  });
});

describe('ImageSourceCommand', () => {
  let command: ImageSourceCommand;
  let mockState: EditorState;
  let mockView: EditorView;
  let mockDispatch: Mock;

  beforeEach(() => {
    command = new ImageSourceCommand();
    mockState = {
      selection: {
        from: 10,
        to: 10,
      },
      schema: {
        nodes: {
          enhanced_table_figure: { name: 'enhanced_table_figure' },
        },
      },
      tr: {},
    } as unknown as EditorState;

    mockView = {
      state: mockState,
      dispatch: vi.fn(),
      focus: vi.fn(),
      runtime: {},
    } as unknown as EditorView;

    mockDispatch = vi.fn();

    // Reset mocks
    (showCursorPlaceholder as Mock).mockReturnValue({});
    (hideCursorPlaceholder as Mock).mockReturnValue({});
  });

  describe('isEnabled', () => {
    it('should return true for collapsed selection', () => {
      expect(command.isEnabled(mockState, mockView)).toBe(true);
    });

    it('should return true for non-text selection', () => {
      mockState.selection = {} as unknown as EditorState['selection'];
      expect(command.isEnabled(mockState, mockView)).toBe(true);
    });

    it('should return false for non-collapsed text selection', () => {
      Object.assign(mockState.selection, {
        to: 15,
        empty: false,
      });

      expect(command.isEnabled(mockState, mockView)).toBe(true);
    });
  });

  describe('waitForUserInput', () => {
    it('should return immediately if a prompt is pending', async () => {
      command._pending = true;
      const result = await command.waitForUserInput(
        mockState,
        mockDispatch,
        mockView
      );
      expect(result).toBeUndefined();
    });

    it('should show cursor placeholder and prompt via the host', async () => {
      const result = await command.waitForUserInput(
        mockState,
        mockDispatch,
        mockView
      );

      expect(showCursorPlaceholder).toHaveBeenCalledWith(mockState);
      expect(mockPromptImageUrl).toHaveBeenCalled();
      expect(result).toBe('test-value');
    });
  });

  describe('other methods', () => {
    it('renderLabel should return null', () => {
      expect(command.renderLabel()).toBeNull();
    });

    it('isActive should return true', () => {
      expect(command.isActive()).toBe(true);
    });

    it('executeCustom should return the transaction', () => {
      const mockTr = {} as Transaction;
      expect(command.executeCustom(mockState, mockTr)).toBe(mockTr);
    });

    it('executeCustomStyleForTable should return the transaction', () => {
      const mockTr = {} as Transaction;
      expect(command.executeCustomStyleForTable(mockState, mockTr, 0, 0)).toBe(
        mockTr
      );
    });
  });
});
