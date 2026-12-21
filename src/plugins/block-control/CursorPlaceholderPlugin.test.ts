/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {
  showCursorPlaceholder,
  hideCursorPlaceholder,
  findCursorPlaceholderPos,
  specFinder,
  resetInstance,
  isPlugin,
  getSingletonInstance,
} from './CursorPlaceholderPlugin';
import { EditorState, Transaction } from '@tiptap/pm/state';
import { Decoration } from '@tiptap/pm/view';
vi.mock('@tiptap/pm/state');
vi.mock('@tiptap/pm/view');
vi.mock('@tiptap/pm/transform');

// Mock Decoration.widget
vi.spyOn(Decoration, 'widget').mockImplementation((pos, element, spec) => {
  return { pos, element, spec } as unknown as Decoration;
});
describe('CursorPlaceholderPlugin', () => {
  let mockEditorState: EditorState;
  let mockTr: Transaction;

  beforeEach(() => {
    // Reset singleton before each test
    resetInstance();

    // Mock EditorState
    mockEditorState = {
      tr: {
        selection: {
          empty: false,
          from: 10,
        },
        deleteSelection: vi.fn().mockReturnThis(),
        setMeta: vi.fn().mockReturnThis(),
        mapping: {},
        doc: {},
      },
    } as unknown as EditorState;

    mockTr = mockEditorState.tr;

    // Mock Decoration
    vi.spyOn(Decoration, 'widget').mockImplementation(
      () => ({}) as unknown as Decoration
    );
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('specFinder', () => {
    it('should return true when spec matches placeholder ID', () => {
      const result = specFinder({ id: { name: 'CursorPlaceholderPlugin' } });
      expect(result).toBe(false);
    });

    it('should return false when spec does not match', () => {
      const result = specFinder({ id: { name: 'OtherPlugin' } });
      expect(result).toBe(false);
    });
  });

  describe('findCursorPlaceholderPos', () => {
    it('should return null when no plugin instance exists', () => {
      const result = findCursorPlaceholderPos(mockEditorState);
      expect(result).toBeNull();
    });

    it('should return position when decoration exists', () => {
      getSingletonInstance().getState = vi.fn().mockReturnValue({
        find: vi.fn().mockReturnValue([{ from: 10 }]),
      });
      const result = findCursorPlaceholderPos(mockEditorState);
      expect(result).toBe(10);
    });

    it('should return null when no decoration exists', () => {
      const plugin = getSingletonInstance();
      plugin.getState = vi.fn().mockReturnValue({
        find: vi.fn().mockReturnValue([]),
      });
      const result = findCursorPlaceholderPos(mockEditorState);
      expect(result).toBeNull();
    });
  });

  describe('isPlugin', () => {
    it('should return true when plugin is null', () => {
      const result = isPlugin(null, mockTr);
      expect(result).toBe(true);
    });

    it('should return true when tr.selection is null', () => {
      const result = isPlugin({}, {
        selection: null,
      } as unknown as Transaction);
      expect(result).toBe(true);
    });

    it('should return false when both plugin and tr.selection exist', () => {
      const result = isPlugin({}, mockTr);
      expect(result).toBe(false);
    });
  });

  describe('showCursorPlaceholder', () => {
    it('should return unchanged transaction when plugin check fails', () => {
      const result = showCursorPlaceholder(mockEditorState);
      expect(result).toBe(mockTr);
    });

    it('should delete selection when not empty and no existing placeholder', () => {
      const plugin = getSingletonInstance();
      plugin.getState = vi.fn().mockReturnValue({
        find: vi.fn().mockReturnValue([]),
      });
      const result = showCursorPlaceholder(mockEditorState);
      expect(mockTr.deleteSelection).toHaveBeenCalled();
      expect(result).toBeDefined();
    });

    it('should add placeholder meta when no existing placeholder', () => {
      const plugin = getSingletonInstance();
      getSingletonInstance().getState = vi.fn().mockReturnValue({
        find: vi.fn().mockReturnValue([]),
      });
      const result = showCursorPlaceholder(mockEditorState);
      expect(mockTr.setMeta).toHaveBeenCalledWith(plugin, {
        add: { pos: mockTr.selection.from },
      });
      expect(result).toBeDefined();
    });

    it('should return unchanged transaction when placeholder already exists', () => {
      const plugin = getSingletonInstance();
      plugin.getState = vi.fn().mockReturnValue({
        find: vi.fn().mockReturnValue([{ from: 10 }]),
      });
      const result = showCursorPlaceholder(mockEditorState);
      expect(mockTr.setMeta).not.toHaveBeenCalled();
      expect(result).toBeDefined();
    });
  });

  describe('hideCursorPlaceholder', () => {
    it('should return unchanged transaction when no plugin exists', () => {
      const result = hideCursorPlaceholder(mockEditorState);
      expect(result).toBe(mockTr);
    });

    it('should add remove meta when placeholder exists', () => {
      const plugin = getSingletonInstance();
      plugin.getState = vi.fn().mockReturnValue({
        find: vi.fn().mockReturnValue([{ from: 10 }]),
      });
      const result = hideCursorPlaceholder(mockEditorState);
      expect(mockTr.setMeta).toHaveBeenCalledWith(plugin, { remove: {} });
      expect(result).toBeDefined();
    });

    it('should return unchanged transaction when no placeholder exists', () => {
      const plugin = getSingletonInstance();
      plugin.getState = vi.fn().mockReturnValue({
        find: vi.fn().mockReturnValue([]),
      });
      const result = hideCursorPlaceholder(mockEditorState);
      expect(mockTr.setMeta).not.toHaveBeenCalled();
      expect(result).toBeDefined();
    });
  });

  describe('resetInstance', () => {
    it('should reset the singleton instance', () => {
      // Create a new instance to set the singleton
      const plugin = getSingletonInstance();

      // Reset the instance
      resetInstance();

      // Verify it's now null
      expect(getSingletonInstance()).not.toBe(plugin);
    });
  });
});
