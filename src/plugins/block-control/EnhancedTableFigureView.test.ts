/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { EnhancedTableFigureView } from './EnhancedTableFigureView';
import { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { TextSelection } from '@tiptap/pm/state';
import { EditorView } from '@tiptap/pm/view';
import * as EnhancedTableCommands from './EnhancedTableCommands';

import type { Mock } from 'vitest';
// Mock dependencies
vi.mock('@tiptap/pm/model');
vi.mock('@tiptap/pm/view');
vi.mock('@tiptap/pm/state');
vi.mock('./EnhancedTableCommands');
vi.mock('../../commands');

const mockOpenMenu = vi.fn((_req?: unknown) => ({ close: vi.fn() }));
const mockPromptImageCrop = vi.fn((_req?: unknown) =>
  Promise.resolve(undefined)
);
const mockPromptImageSizeFit = vi.fn((_req?: unknown) =>
  Promise.resolve(undefined)
);
const mockAttachNodeHandle = vi.fn((_req?: unknown) => ({ close: vi.fn() }));
const mockAttachResizeBox = vi.fn((_req?: unknown) => ({ close: vi.fn() }));

vi.mock('../../licit/uiHost', () =>
  mockModule(() => ({
    getUiHost: () => ({
      openMenu: mockOpenMenu,
      promptImageCrop: mockPromptImageCrop,
      promptImageSizeFit: mockPromptImageSizeFit,
      attachNodeHandle: mockAttachNodeHandle,
      attachResizeBox: mockAttachResizeBox,
    }),
  }))
);

describe('EnhancedTableFigureView', () => {
  let mockNode: ProseMirrorNode;
  let mockView: EditorView;
  let mockGetPos: Mock;
  let view: EnhancedTableFigureView;

  const createNode = (
    typeName: string,
    attrs: Record<string, unknown> = {},
    children: ProseMirrorNode[] = []
  ) =>
    ({
      attrs,
      type: { name: typeName },
      childCount: children.length,
      child: (index: number) => children[index],
      nodeSize:
        children.reduce((size, child) => size + (child.nodeSize || 1), 2) || 2,
      marks: [],
    }) as unknown as ProseMirrorNode;

  const createFigureNode = (
    attrs: Record<string, unknown>,
    children: ProseMirrorNode[] = []
  ) =>
    createNode(
      'enhanced_table_figure',
      {
        id: 'test-id',
        figureType: 'figure',
        orientation: 'portrait',
        ...attrs,
      },
      children
    );

  const getMenuItem = (id: string) =>
    view['getMenuItems']().find((item) => item.id === id);

  beforeEach(() => {
    // Reset all mocks
    vi.clearAllMocks();
    mockPromptImageCrop.mockResolvedValue(undefined);
    mockPromptImageSizeFit.mockResolvedValue(undefined);

    // Setup mock node
    mockNode = {
      attrs: {
        id: 'test-id',
        figureType: 'table',
        orientation: 'portrait',
      },
      type: {
        name: 'enhanced_table_figure',
      },
      forEach: vi.fn(),
    } as unknown as ProseMirrorNode;

    // Setup mock view
    mockView = {
      state: {
        tr: {},
        schema: { nodes: { landscape_section: {} } },
        selection: {},
        doc: {},
      },
      dispatch: vi.fn(),
    } as unknown as EditorView;

    mockGetPos = vi.fn().mockReturnValue(10);

    // Create instance
    view = new EnhancedTableFigureView(mockNode, mockView, mockGetPos);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('constructor', () => {
    it('should initialize with correct DOM structure', () => {
      expect(view.dom).toBeDefined();
      expect(view.dom.tagName).toBe('DIV');
      expect(view.dom.className).toBe('enhanced-table-figure has-hover-handle');
      expect(view.dom.getAttribute('data-type')).toBe('enhanced-table-figure');
      expect(view.dom.getAttribute('data-id')).toBe('test-id');
      expect(view.dom.getAttribute('data-figure-type')).toBe('table');

      expect(view.contentDOM).toBeDefined();
      expect(view.contentScrollDOM.parentElement).toBe(view.dom);
      expect(view.contentDOM.parentElement).toBe(view.contentScrollDOM);
      expect(view.contentDOM.className).toBe('enhanced-table-figure-content');

      expect(view.selectHandle).toBeDefined();
      expect(mockAttachNodeHandle).toHaveBeenCalledWith(
        expect.objectContaining({
          container: view.selectHandle,
          label: 'Enhanced content options',
        })
      );
    });

    it('should leave layout sizing to the figure-type CSS', () => {
      expect(view.dom.style.width).toBe('');
      expect(view.dom.style.maxWidth).toBe('');
      expect(view.contentDOM.style.width).toBe('');
      expect(view.dom.dataset.figureType).toBe('table');
    });

    it('should identify image figures for figure-specific spacing', () => {
      const landscapeNode = {
        ...mockNode,
        attrs: {
          ...mockNode.attrs,
          figureType: 'figure',
          orientation: 'landscape',
        },
      };
      const landscapeView = new EnhancedTableFigureView(
        landscapeNode as unknown as ProseMirrorNode,
        mockView,
        mockGetPos
      );

      expect(landscapeView.dom.style.width).toBe('');
      expect(landscapeView.dom.style.maxWidth).toBe('');
      expect(landscapeView.contentDOM.style.width).toBe('');
      expect(landscapeView.dom.dataset.figureType).toBe('figure');
    });
  });

  describe('update', () => {
    it('should return false for different node type', () => {
      const differentNode = {
        ...mockNode,
        type: {
          name: 'different_type',
        },
      };
      const result = view.update(differentNode as unknown as ProseMirrorNode);
      expect(result).toBe(false);
    });

    it('should update node and return true for same type', () => {
      const updatedNode = {
        ...mockNode,
        attrs: {
          ...mockNode.attrs,
          id: 'new-id',
          figureType: 'figure',
        },
      };
      const result = view.update(updatedNode as unknown as ProseMirrorNode);
      expect(result).toBe(true);
      expect(view.node).toBe(updatedNode);
      expect(view.dom.getAttribute('data-id')).toBe('new-id');
      expect(view.dom.getAttribute('data-figure-type')).toBe('figure');
    });

    it('should update the figure type used by layout CSS', () => {
      const landscapeNode = {
        ...mockNode,
        attrs: {
          ...mockNode.attrs,
          figureType: 'figure',
          orientation: 'landscape',
        },
      };
      view.update(landscapeNode as unknown as ProseMirrorNode);
      expect(view.dom.dataset.figureType).toBe('figure');
      expect(view.contentDOM.style.width).toBe('');
    });

    it('should include maximized and selected classes during update', () => {
      view.selectNode();
      const updatedNode = {
        ...mockNode,
        attrs: {
          ...mockNode.attrs,
          orientation: 'landscape',
          maximized: true,
        },
      };

      view.update(updatedNode as unknown as ProseMirrorNode);

      expect(view.dom.classList.contains('landscape')).toBe(true);
      expect(view.dom.classList.contains('maximized')).toBe(true);
      expect(view.dom.classList.contains('ProseMirror-selectednode')).toBe(
        true
      );
      expect(view.dom.dataset.maximized).toBe('true');
    });
  });

  describe('node actions', () => {
    it('should dispatch resize attrs on resize end', () => {
      const setNodeMarkup = vi.fn().mockReturnValue('resize-tr');
      mockView.state = {
        ...mockView.state,
        tr: { setNodeMarkup },
      } as unknown as EditorView['state'];

      view.onResizeEnd(700, 400);

      expect(setNodeMarkup).toHaveBeenCalledWith(10, undefined, {
        ...mockNode.attrs,
        width: 700,
        height: 400,
      });
      expect(mockView.dispatch).toHaveBeenCalledWith('resize-tr');
    });

    it('should insert paragraphs above and below the figure', () => {
      const paragraph = { type: 'paragraph' };
      const tr = {
        doc: {},
        insert: vi.fn().mockReturnThis(),
        setSelection: vi.fn().mockReturnThis(),
      };
      mockNode = {
        ...mockNode,
        nodeSize: 8,
      } as unknown as ProseMirrorNode;
      view.node = mockNode;
      mockView.state = {
        ...mockView.state,
        tr,
        schema: {
          nodes: {
            paragraph: {
              create: vi.fn().mockReturnValue(paragraph),
            },
          },
        },
      } as unknown as EditorView['state'];
      (TextSelection.create as Mock).mockReturnValue('text-selection');

      getMenuItem('insert-above')?.onClick?.();
      getMenuItem('insert-below')?.onClick?.();

      expect(tr.insert).toHaveBeenNthCalledWith(1, 10, paragraph);
      expect(tr.insert).toHaveBeenNthCalledWith(2, 18, paragraph);
      expect(tr.setSelection).toHaveBeenCalledWith('text-selection');
      expect(mockView.dispatch).toHaveBeenCalledTimes(2);
    });

    it('should dispatch add notes and delete actions', () => {
      const tr = {
        delete: vi.fn().mockReturnValue('delete-tr'),
      };
      mockNode = {
        ...mockNode,
        nodeSize: 6,
      } as unknown as ProseMirrorNode;
      view.node = mockNode;
      mockView.state = {
        ...mockView.state,
        tr,
        schema: { nodes: {} },
      } as unknown as EditorView['state'];
      vi.spyOn(EnhancedTableCommands, 'addNotesCommand').mockReturnValue(
        'notes-tr' as never
      );

      getMenuItem('add-notes')?.onClick?.();
      getMenuItem('delete')?.onClick?.();

      expect(EnhancedTableCommands.addNotesCommand).toHaveBeenCalledWith(
        tr,
        mockView.state.schema,
        10
      );
      expect(tr.delete).toHaveBeenCalledWith(10, 16);
      expect(mockView.dispatch).toHaveBeenCalledWith('notes-tr');
      expect(mockView.dispatch).toHaveBeenCalledWith('delete-tr');
    });

    it('should delete the notes child when notes exist', () => {
      const body = createNode('enhanced_table_figure_body');
      const notes = createNode('enhanced_table_figure_notes');
      const capco = createNode('enhanced_table_figure_capco');
      const tr = {
        delete: vi.fn().mockReturnValue('delete-notes-tr'),
      };
      view.node = createFigureNode({ figureType: 'figure' }, [
        body,
        notes,
        capco,
      ]);
      mockView.state = {
        ...mockView.state,
        tr,
      } as unknown as EditorView['state'];

      getMenuItem('delete-notes')?.onClick?.();

      expect(tr.delete).toHaveBeenCalledWith(13, 15);
      expect(mockView.dispatch).toHaveBeenCalledWith('delete-notes-tr');
    });

    it('should skip deleting notes when no notes child exists', () => {
      const tr = {
        delete: vi.fn().mockReturnValue('delete-notes-tr'),
      };
      view.node = createFigureNode({ figureType: 'figure' }, [
        createNode('enhanced_table_figure_body'),
      ]);
      mockView.state = {
        ...mockView.state,
        tr,
      } as unknown as EditorView['state'];

      getMenuItem('delete-notes')?.onClick?.();

      expect(tr.delete).not.toHaveBeenCalled();
      expect(mockView.dispatch).not.toHaveBeenCalled();
    });
  });

  describe('updateNotesTrigger', () => {
    it('should remain a no-op compatibility shim', () => {
      (mockNode.forEach as Mock).mockImplementation(() => undefined); // Simulate no notes
      expect(view.updateNotesTrigger()).toBeUndefined();
    });
  });

  describe('notes detection', () => {
    it('should detect existing notes child nodes', () => {
      view.node = createFigureNode({}, [
        createNode('paragraph'),
        createNode('enhanced_table_figure_notes'),
      ]);

      expect(view.hasNotes()).toBe(true);
    });

    it('should return false when no notes child exists', () => {
      view.node = createFigureNode({}, [createNode('paragraph')]);

      expect(view.hasNotes()).toBe(false);
    });
  });

  describe('selection handling', () => {
    it('should add selected class on selectNode', () => {
      view.selectNode();
      expect(view.dom.classList.contains('ProseMirror-selectednode')).toBe(
        true
      );
      expect(view.dom.getAttribute('data-active')).toBe('true');
    });

    it('should remove selected class on deselectNode', () => {
      view.selectNode();
      view.deselectNode();
      expect(view.dom.classList.contains('ProseMirror-selectednode')).toBe(
        false
      );
      expect(view.dom.getAttribute('data-active')).toBeDefined();
    });
  });

  describe('destroy', () => {
    it('should close open menu and handle on destroy', () => {
      const menu = { close: vi.fn() };
      view._menu = menu;

      view.destroy();
      expect(menu.close).toHaveBeenCalled();
      expect(view._cropEditorOpen).toBe(false);
      expect(view._sizeEditorOpen).toBe(false);
      expect(view._handleUi).toBeNull();
    });
  });

  describe('stopEvent', () => {
    it('should stop events from the hamburger handle', () => {
      const event = new Event('click');
      Object.defineProperty(event, 'target', {
        value: view.selectHandle,
      });

      expect(view.stopEvent(event)).toBe(true);
    });

    it('should allow non-handle events through', () => {
      const event = new Event('click');
      Object.defineProperty(event, 'target', {
        value: document.createElement('div'),
      });

      expect(view.stopEvent(event)).toBe(false);
    });

    it('should allow events without a DOM node target through', () => {
      const event = new Event('click');
      Object.defineProperty(event, 'target', {
        value: null,
      });

      expect(view.stopEvent(event)).toBe(false);
    });
  });

  describe('menu handling', () => {
    it('should open the block menu and clear it on close', () => {
      const anchor = document.createElement('span');
      view['handleMenuClick'](anchor);

      expect(mockOpenMenu).toHaveBeenCalledWith(
        expect.objectContaining({
          anchor,
          items: expect.any(Array),
        })
      );

      const request = mockOpenMenu.mock.calls[0][0] as {
        onClose: () => void;
      };
      request.onClose();
      expect(view._menu).toBeUndefined();
    });

    it('should close an already open menu when handle is triggered again', () => {
      const close = vi.fn();
      view._menu = { close };

      view['handleMenuClick'](document.createElement('span'));

      expect(close).toHaveBeenCalledWith(undefined);
      expect(view._menu).toBeUndefined();
    });
  });

  describe('menu items', () => {
    it('should expose table actions without image-only actions for table figures', () => {
      const items = view['getMenuItems']();
      const ids = items.map((item) => item.id);

      expect(ids).toEqual([
        'insert-above',
        'insert-below',
        'convert-to-landscape',
        'apply-style',
        'add-notes',
        'delete',
      ]);
    });

    it('should expose image actions for figure nodes with a nested image', () => {
      const image = createNode('image', { src: 'data:image/png;base64,a' });
      const wrapper = createNode('enhanced_table_figure_image', {}, [image]);
      view.node = createFigureNode({ figureType: 'figure' }, [wrapper]);
      mockView.state.doc = {
        nodeAt: vi.fn().mockReturnValue(image),
      } as unknown as EditorView['state']['doc'];
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { read: vi.fn() },
      });

      const items = view['getMenuItems']();

      expect(items.find((item) => item.id === 'crop')).toBeDefined();
      expect(items.find((item) => item.id === 'crop')?.disabled).toBe(false);
      expect(
        items.find((item) => item.id === 'paste-clipboard')?.disabled
      ).toBe(false);
    });

    it('should hide add notes when notes already exist', () => {
      view.node = createFigureNode({ figureType: 'figure' }, [
        createNode('enhanced_table_figure_notes'),
      ]);

      expect(getMenuItem('add-notes')).toBeUndefined();
    });

    it('should show delete notes only when notes exist', () => {
      view.node = createFigureNode({ figureType: 'figure' }, [
        createNode('paragraph'),
      ]);

      expect(getMenuItem('delete-notes')).toBeUndefined();

      view.node = createFigureNode({ figureType: 'figure' }, [
        createNode('enhanced_table_figure_notes'),
      ]);

      expect(getMenuItem('delete-notes')).toBeDefined();
    });

    it('shows one conversion action based on landscape ancestry', () => {
      vi.spyOn(
        EnhancedTableCommands,
        'isEnhancedTableFigureInLandscape'
      ).mockReturnValue(false);
      expect(getMenuItem('convert-to-landscape')?.label).toBe(
        'Convert To Landscape'
      );
      expect(getMenuItem('convert-to-portrait')).toBeUndefined();

      vi.spyOn(
        EnhancedTableCommands,
        'isEnhancedTableFigureInLandscape'
      ).mockReturnValue(true);
      expect(getMenuItem('convert-to-landscape')).toBeUndefined();
      expect(getMenuItem('convert-to-portrait')?.label).toBe(
        'Convert To Portrait'
      );
    });

    it('dispatches landscape and portrait conversion transactions', () => {
      const landscapeTr = { steps: [{}] };
      const portraitTr = { steps: [{}] };
      const ancestry = vi
        .spyOn(EnhancedTableCommands, 'isEnhancedTableFigureInLandscape')
        .mockReturnValue(false);
      vi.spyOn(
        EnhancedTableCommands,
        'convertEnhancedTableFigureToLandscape'
      ).mockReturnValue(landscapeTr as never);
      vi.spyOn(
        EnhancedTableCommands,
        'convertEnhancedTableFigureToPortrait'
      ).mockReturnValue(portraitTr as never);

      getMenuItem('convert-to-landscape')?.onClick?.();
      expect(
        EnhancedTableCommands.convertEnhancedTableFigureToLandscape
      ).toHaveBeenCalledWith(mockView.state.tr, mockView.state.schema, 10);
      expect(mockView.dispatch).toHaveBeenCalledWith(landscapeTr);

      ancestry.mockReturnValue(true);
      getMenuItem('convert-to-portrait')?.onClick?.();
      expect(
        EnhancedTableCommands.convertEnhancedTableFigureToPortrait
      ).toHaveBeenCalledWith(mockView.state.tr, 10);
      expect(mockView.dispatch).toHaveBeenCalledWith(portraitTr);
    });

    it('should disable image actions when figure has no image', () => {
      view.node = createFigureNode({ figureType: 'figure' }, [
        createNode('paragraph'),
      ]);

      expect(getMenuItem('crop')?.disabled).toBe(true);
      expect(getMenuItem('reset-crop')?.disabled).toBe(true);
      expect(getMenuItem('choose-file')?.disabled).toBe(true);
    });

    it('should continue searching after non-image descendants', () => {
      const text = createNode('text', {}, []);
      const paragraph = createNode('paragraph', {}, [text]);
      view.node = createFigureNode({ figureType: 'figure' }, [paragraph]);

      expect(getMenuItem('crop')?.disabled).toBe(true);
    });
  });

  describe('image actions', () => {
    const setupImageFigure = (imageAttrs: Record<string, unknown> = {}) => {
      const image = createNode('image', imageAttrs);
      const wrapper = createNode('enhanced_table_figure_image', {}, [image]);
      view.node = createFigureNode({ figureType: 'figure' }, [wrapper]);
      mockView.state.doc = {
        nodeAt: vi.fn().mockReturnValue(image),
      } as unknown as EditorView['state']['doc'];
      return { image };
    };

    beforeEach(() => {
      mockView.state = {
        ...mockView.state,
        tr: {
          setNodeMarkup: vi.fn().mockReturnValue('image-tr'),
        },
      } as unknown as EditorView['state'];
    });

    it('should prompt for crop and apply confirmed crop data', async () => {
      setupImageFigure({ src: 'data:image/png;base64,a', crop: 'old' });
      mockPromptImageCrop.mockResolvedValue({ left: 1 });
      mockView.state.doc = {
        nodeAt: vi.fn().mockReturnValue({
          attrs: { src: 'data:image/png;base64,a', crop: 'old' },
          type: { name: 'image' },
        }),
      } as unknown as EditorView['state']['doc'];

      getMenuItem('crop')?.onClick?.();
      await Promise.resolve();
      await Promise.resolve();

      expect(mockPromptImageCrop).toHaveBeenCalledWith(
        expect.objectContaining({ src: 'data:image/png;base64,a' })
      );
      expect(mockView.state.tr.setNodeMarkup).toHaveBeenCalledWith(
        12,
        undefined,
        {
          src: 'data:image/png;base64,a',
          crop: 'old',
          cropData: { left: 1 },
        }
      );
      expect(view._cropEditorOpen).toBe(false);
      expect(mockView.dispatch).toHaveBeenCalledWith('image-tr');
    });

    it('should skip crop prompt when image has no src', () => {
      setupImageFigure({});
      mockView.state.doc = {
        nodeAt: vi.fn().mockReturnValue({ attrs: {}, type: { name: 'image' } }),
      } as unknown as EditorView['state']['doc'];

      getMenuItem('crop')?.onClick?.();

      expect(mockPromptImageCrop).not.toHaveBeenCalled();
    });

    it('should skip crop prompt when no image path exists', () => {
      view.node = createFigureNode({ figureType: 'figure' }, [
        createNode('paragraph'),
      ]);

      getMenuItem('crop')?.onClick?.();

      expect(mockPromptImageCrop).not.toHaveBeenCalled();
    });

    it('should reset crop data when an image exists', () => {
      setupImageFigure({
        src: 'data:image/png;base64,a',
        cropData: { left: 1 },
      });
      mockView.state.doc = {
        nodeAt: vi.fn().mockReturnValue({
          attrs: { src: 'data:image/png;base64,a', cropData: { left: 1 } },
          type: { name: 'image' },
        }),
      } as unknown as EditorView['state']['doc'];

      getMenuItem('reset-crop')?.onClick?.();

      expect(mockView.state.tr.setNodeMarkup).toHaveBeenCalledWith(
        12,
        undefined,
        {
          src: 'data:image/png;base64,a',
          cropData: null,
          crop: null,
        }
      );
      expect(mockView.dispatch).toHaveBeenCalledWith('image-tr');
    });

    it('should skip reset crop when no image path exists', () => {
      view.node = createFigureNode({ figureType: 'figure' }, [
        createNode('paragraph'),
      ]);

      getMenuItem('reset-crop')?.onClick?.();

      expect(mockView.state.tr.setNodeMarkup).not.toHaveBeenCalled();
    });

    it('should skip updating image attrs when the image node is missing', () => {
      mockView.state.doc = {
        nodeAt: vi.fn().mockReturnValue(null),
      } as unknown as EditorView['state']['doc'];

      view['updateImageAttrs'](99, { src: 'missing' });

      expect(mockView.state.tr.setNodeMarkup).not.toHaveBeenCalled();
      expect(mockView.dispatch).not.toHaveBeenCalled();
    });

    it('should update image source from a chosen file', () => {
      setupImageFigure({ src: 'old-src' });
      const input = document.createElement('input');
      const file = new Blob(['image'], { type: 'image/png' });
      Object.defineProperty(input, 'files', {
        configurable: true,
        value: [file],
      });
      vi.spyOn(input, 'click').mockImplementation(() => undefined);
      const createElement: typeof document.createElement =
        document.createElement.bind(document);
      vi.spyOn(document, 'createElement').mockImplementation(
        (tagName: string): HTMLElement => {
          if (tagName === 'input') {
            return input;
          }
          return createElement(tagName);
        }
      );
      mockView.state.doc = {
        nodeAt: vi.fn().mockReturnValue({
          attrs: { src: 'old-src' },
          type: { name: 'image' },
        }),
      } as unknown as EditorView['state']['doc'];
      const readAsDataURL = vi.fn(function (this: FileReader) {
        Object.defineProperty(this, 'result', {
          configurable: true,
          value: 'data:image/png;base64,new',
        });
        this.onload?.({} as ProgressEvent<FileReader>);
      });
      vi.spyOn(globalThis, 'FileReader').mockImplementation(function (
        this: FileReader
      ) {
        this.readAsDataURL = readAsDataURL;
      });

      getMenuItem('choose-file')?.onClick?.();
      input.onchange?.({} as Event);

      expect(input.click).toHaveBeenCalled();
      expect(mockView.state.tr.setNodeMarkup).toHaveBeenCalledWith(
        12,
        undefined,
        {
          src: 'data:image/png;base64,new',
          crop: null,
          cropData: null,
        }
      );
    });

    it('should ignore choose file when no file is selected', () => {
      setupImageFigure({ src: 'old-src' });
      const input = document.createElement('input');
      Object.defineProperty(input, 'files', {
        configurable: true,
        value: [],
      });
      vi.spyOn(input, 'click').mockImplementation(() => undefined);
      const createElement: typeof document.createElement =
        document.createElement.bind(document);
      vi.spyOn(document, 'createElement').mockImplementation(
        (tagName: string): HTMLElement => {
          if (tagName === 'input') {
            return input;
          }
          return createElement(tagName);
        }
      );

      getMenuItem('choose-file')?.onClick?.();
      input.onchange?.({} as Event);

      expect(mockView.state.tr.setNodeMarkup).not.toHaveBeenCalled();
    });

    it('should ignore chosen file when FileReader result is not a string', () => {
      setupImageFigure({ src: 'old-src' });
      const input = document.createElement('input');
      const file = new Blob(['image'], { type: 'image/png' });
      Object.defineProperty(input, 'files', {
        configurable: true,
        value: [file],
      });
      vi.spyOn(input, 'click').mockImplementation(() => undefined);
      const createElement: typeof document.createElement =
        document.createElement.bind(document);
      vi.spyOn(document, 'createElement').mockImplementation(
        (tagName: string): HTMLElement => {
          if (tagName === 'input') {
            return input;
          }
          return createElement(tagName);
        }
      );
      const readAsDataURL = vi.fn(function (this: FileReader) {
        Object.defineProperty(this, 'result', {
          configurable: true,
          value: null,
        });
        this.onload?.({} as ProgressEvent<FileReader>);
      });
      vi.spyOn(globalThis, 'FileReader').mockImplementation(function (
        this: FileReader
      ) {
        this.readAsDataURL = readAsDataURL;
      });

      getMenuItem('choose-file')?.onClick?.();
      input.onchange?.({} as Event);

      expect(mockView.state.tr.setNodeMarkup).not.toHaveBeenCalled();
    });

    it('should paste the first image item from the clipboard', async () => {
      setupImageFigure({ src: 'old-src' });
      mockView.state.doc = {
        nodeAt: vi.fn().mockReturnValue({
          attrs: { src: 'old-src' },
          type: { name: 'image' },
        }),
      } as unknown as EditorView['state']['doc'];
      const blob = new Blob(['image'], { type: 'image/png' });
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          read: vi.fn().mockResolvedValue([
            { types: ['text/plain'], getType: vi.fn() },
            { types: ['image/png'], getType: vi.fn().mockResolvedValue(blob) },
          ]),
        },
      });
      const readAsDataURL = vi.fn(function (this: FileReader) {
        Object.defineProperty(this, 'result', {
          configurable: true,
          value: 'data:image/png;base64,pasted',
        });
        this.onload?.({} as ProgressEvent<FileReader>);
      });
      vi.spyOn(globalThis, 'FileReader').mockImplementation(function (
        this: FileReader
      ) {
        this.readAsDataURL = readAsDataURL;
      });

      getMenuItem('paste-clipboard')?.onClick?.();
      await Promise.resolve();
      await Promise.resolve();

      expect(mockView.state.tr.setNodeMarkup).toHaveBeenCalledWith(
        12,
        undefined,
        {
          src: 'data:image/png;base64,pasted',
          crop: null,
          cropData: null,
        }
      );
    });

    it('should ignore clipboard items without image data', async () => {
      setupImageFigure({ src: 'old-src' });
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          read: vi
            .fn()
            .mockResolvedValue([{ types: ['text/plain'], getType: vi.fn() }]),
        },
      });

      getMenuItem('paste-clipboard')?.onClick?.();
      await Promise.resolve();

      expect(mockView.state.tr.setNodeMarkup).not.toHaveBeenCalled();
    });

    it('should ignore pasted image when FileReader result is not a string', async () => {
      setupImageFigure({ src: 'old-src' });
      const blob = new Blob(['image'], { type: 'image/png' });
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          read: vi
            .fn()
            .mockResolvedValue([
              {
                types: ['image/png'],
                getType: vi.fn().mockResolvedValue(blob),
              },
            ]),
        },
      });
      const readAsDataURL = vi.fn(function (this: FileReader) {
        Object.defineProperty(this, 'result', {
          configurable: true,
          value: null,
        });
        this.onload?.({} as ProgressEvent<FileReader>);
      });
      vi.spyOn(globalThis, 'FileReader').mockImplementation(function (
        this: FileReader
      ) {
        this.readAsDataURL = readAsDataURL;
      });

      getMenuItem('paste-clipboard')?.onClick?.();
      await Promise.resolve();
      await Promise.resolve();

      expect(mockView.state.tr.setNodeMarkup).not.toHaveBeenCalled();
    });

    it('should return early when clipboard read is unavailable', () => {
      setupImageFigure({ src: 'old-src' });
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {},
      });

      getMenuItem('paste-clipboard')?.onClick?.();

      expect(mockView.state.tr.setNodeMarkup).not.toHaveBeenCalled();
    });
  });

  describe('image sizing helpers', () => {
    const setupSizingImage = (imageAttrs: Record<string, unknown> = {}) => {
      const image = createNode('image', {
        src: 'sizing-src',
        ...imageAttrs,
      });
      const wrapper = createNode('enhanced_table_figure_image', {}, [image]);
      view.node = createFigureNode({ figureType: 'figure' }, [wrapper]);
      mockView.state.doc = {
        nodeAt: vi.fn().mockReturnValue(image),
      } as unknown as EditorView['state']['doc'];
      return image;
    };

    const appendRenderedImage = (
      src = 'sizing-src',
      dimensions = {
        clientHeight: 120,
        clientWidth: 240,
        naturalHeight: 300,
        naturalWidth: 600,
      }
    ) => {
      const body = document.createElement('span');
      const image = document.createElement('img');
      body.className = 'molm-ltt-image-view-body';
      body.dataset.originalSrc = src;
      image.className = 'molm-ltt-image-view-body-img';
      Object.entries(dimensions).forEach(([key, value]) => {
        Object.defineProperty(image, key, {
          configurable: true,
          value,
        });
      });
      body.appendChild(image);
      view.contentDOM.appendChild(body);
      return { body, image };
    };

    beforeEach(() => {
      mockView.state = {
        ...mockView.state,
        tr: {
          setNodeMarkup: vi.fn().mockReturnValue('size-tr'),
        },
      } as unknown as EditorView['state'];
      (mockView as unknown as { focus: Mock }).focus = vi.fn();
      Object.defineProperty(view.contentDOM, 'clientWidth', {
        configurable: true,
        value: 404,
      });
    });

    it('should resolve original image size from cache, rendered image, or null', () => {
      const image = setupSizingImage();
      appendRenderedImage();

      expect(view['getOriginalImageSize'](image)).toEqual({
        height: 300,
        width: 600,
      });
      expect(view._originalImageSize).toEqual({
        height: 300,
        src: 'sizing-src',
        width: 600,
      });
      expect(view['getOriginalImageSize'](image)).toEqual({
        height: 300,
        width: 600,
      });

      const missing = createNode('image', { src: 'missing-src' });
      expect(view['getOriginalImageSize'](missing)).toBeNull();
    });

    it('should calculate current image sizes from attrs, originals, rendered size, and fit width', () => {
      const widthOnly = setupSizingImage({ height: 0, width: 300 });
      appendRenderedImage();
      expect(view['getCurrentImageSize'](widthOnly)).toEqual({
        height: 150,
        width: 300,
      });

      const heightOnly = setupSizingImage({ height: 150, width: 0 });
      expect(view['getCurrentImageSize'](heightOnly)).toEqual({
        height: 150,
        width: 300,
      });

      const renderedOnly = setupSizingImage({
        height: Number.NaN,
        src: 'rendered-src',
        width: Number.NaN,
      });
      appendRenderedImage('rendered-src', {
        clientHeight: 80,
        clientWidth: 160,
        naturalHeight: 0,
        naturalWidth: 0,
      });
      expect(view['getCurrentImageSize'](renderedOnly)).toEqual({
        height: 80,
        width: 160,
      });

      const fitToParent = setupSizingImage({
        fitToParent: true,
        height: 200,
        src: 'fit-src',
        width: 400,
      });
      expect(view['getCurrentImageSize'](fitToParent)).toEqual({
        height: 200,
        width: 400,
      });
    });

    it('should fall back and clamp fit width', () => {
      const image = setupSizingImage({
        fitToParent: false,
        src: 'missing-src',
      });

      expect(view['getFitWidth'](image)).toBe(400);

      Object.defineProperty(view.contentDOM, 'clientWidth', {
        configurable: true,
        value: 10,
      });
      expect(view['getFitWidth'](image)).toBe(20);
    });

    it('should apply bounded image sizes and skip invalid or disabled images', () => {
      const image = setupSizingImage({ height: 100, width: 200 });

      view['applyImageSize'](Number.NaN, 100);
      expect(mockView.state.tr.setNodeMarkup).not.toHaveBeenCalled();

      view['applyImageSize'](20000, 10000);
      expect(mockView.state.tr.setNodeMarkup).toHaveBeenCalledWith(
        12,
        undefined,
        {
          fitToParent: 0,
          height: 5000,
          src: 'sizing-src',
          width: 10000,
        }
      );
      expect(mockView.dispatch).toHaveBeenCalledWith('size-tr');

      (mockView.state.tr.setNodeMarkup as Mock).mockClear();
      Object.defineProperty(image, 'attrs', {
        configurable: true,
        value: { cropData: { left: 1 }, src: 'sizing-src' },
      });
      view['applyImageSize'](200, 100);
      expect(mockView.state.tr.setNodeMarkup).not.toHaveBeenCalled();
    });

    it('should skip size prompt while one is already open', async () => {
      setupSizingImage({ src: 'sizing-src' });
      mockView.state.doc = {
        nodeAt: vi.fn().mockReturnValue({
          attrs: { src: 'sizing-src', width: 200, height: 100 },
          type: { name: 'image' },
        }),
      } as unknown as EditorView['state']['doc'];
      view._sizeEditorOpen = true;

      view['handleSizeFit']();
      expect(mockPromptImageSizeFit).not.toHaveBeenCalled();

      view._sizeEditorOpen = false;
      mockPromptImageSizeFit.mockResolvedValue({ width: 300, height: 150 });
      view['handleSizeFit']();
      await Promise.resolve();
      await Promise.resolve();

      expect(mockPromptImageSizeFit).toHaveBeenCalledWith(
        expect.objectContaining({ width: 200, height: 100 })
      );
      expect(view._sizeEditorOpen).toBe(false);
      expect(mockView.focus).toHaveBeenCalled();
      expect(mockView.dispatch).toHaveBeenCalledWith('size-tr');
    });
  });
});
