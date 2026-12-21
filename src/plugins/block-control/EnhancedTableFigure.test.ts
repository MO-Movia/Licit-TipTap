/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Schema } from '@tiptap/pm/model';
import { EditorState, Transaction } from '@tiptap/pm/state';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { EnhancedTableFigure } from './EnhancedTableFigure';
import { EnhancedTableFigureView } from './EnhancedTableFigureView';
import { EditorView } from '@tiptap/pm/view';

// Mock dependencies
vi.mock('./EnhancedTableCommands');
vi.mock('./ImageUploadCommand');
vi.mock('./EnhancedTableFigureView');
vi.mock('./EnhancedTableNodeSpec', () =>
  mockModule(() => ({
    enhancedTableFigureNodeSpec: { content: 'block+' },
    enhancedTableFigureBodyNodeSpec: { content: 'block+' },
    enhancedTableFigureImageNodeSpec: { content: 'block+' },
    enhancedTableFigureTableNodeSpec: { content: 'block+' },
    enhancedTableFigureNotesNodeSpec: { content: 'text*' },
    enhancedTableFigureCapcoNodeSpec: { content: 'text*' },
  }))
);

describe('EnhancedTableFigure', () => {
  let plugin: EnhancedTableFigure;
  let baseSchema: Schema;

  beforeEach(() => {
    plugin = new EnhancedTableFigure();

    // Create a base schema
    baseSchema = new Schema({
      nodes: {
        doc: { content: 'block+' },
        paragraph: {
          content: 'text*',
          group: 'block',
          toDOM: () => ['p', 0],
          parseDOM: [{ tag: 'p' }],
        },
        text: { group: 'inline' },
      },
      marks: {
        strong: {
          toDOM: () => ['strong', 0],
          parseDOM: [{ tag: 'strong' }],
        },
        em: {
          toDOM: () => ['em', 0],
          parseDOM: [{ tag: 'em' }],
        },
      },
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('constructor', () => {
    it('should create plugin with correct key', () => {
      expect(plugin).toBeDefined();
      expect(plugin.spec.key).toBeDefined();
      const keyName = (plugin.spec.key as unknown as { key: string }).key;
      expect(keyName).toBe('EnhancedTableFigure$');
    });

    it('should have state init function', () => {
      expect(plugin.spec.state).toBeDefined();
      expect(plugin.spec.state.init).toBeDefined();
      expect(typeof plugin.spec.state.init).toBe('function');
    });

    it('should have state apply function', () => {
      expect(plugin.spec.state.apply).toBeDefined();
      expect(typeof plugin.spec.state.apply).toBe('function');
    });

    it('should have nodeViews in props', () => {
      expect(plugin.spec.props).toBeDefined();
      expect(plugin.spec.props.nodeViews).toBeDefined();
      expect(plugin.spec.props.nodeViews.enhanced_table_figure).toBeDefined();
    });

    it('should register legacy EIC normalization hooks', () => {
      expect(plugin.spec.appendTransaction).toBeDefined();
      expect(plugin.spec.view).toBeDefined();
    });
  });

  describe('plugin state', () => {
    it('should call init without errors', () => {
      const mockConfig = {};
      const mockState = {} as EditorState;

      const result = plugin.spec.state?.init(mockConfig, mockState);

      // init does nothing, so just ensure it doesn't throw
      expect(result).toBeUndefined();
    });

    it('should call apply without errors', () => {
      const mockTr = {} as unknown as Transaction;
      const mockSet = undefined;
      const mockOldState = {} as EditorState;
      const mockNewState = {} as EditorState;

      const result = plugin.spec.state?.apply(
        mockTr,
        mockSet,
        mockOldState,
        mockNewState
      );

      // apply does nothing, so just ensure it doesn't throw
      expect(result).toBeUndefined();
    });
  });

  describe('nodeViews', () => {
    it('should create EnhancedTableFigureView for enhanced_table_figure node', () => {
      const mockNode = {
        type: { name: 'enhanced_table_figure' },
      } as unknown as ProseMirrorNode;
      const mockView = {} as EditorView;
      const mockGetPos = vi.fn();

      const nodeView = plugin.spec.props.nodeViews.enhanced_table_figure(
        mockNode,
        mockView,
        mockGetPos,
        [],
        undefined
      );

      expect(EnhancedTableFigureView).toHaveBeenCalledWith(
        mockNode,
        mockView,
        mockGetPos
      );
      expect(nodeView).toBeDefined();
    });
  });

  describe('integration tests', () => {
    it('should create a fully functional plugin', () => {
      const state = EditorState.create({
        schema: baseSchema,
        plugins: [plugin.pm],
      });

      expect(state.plugins).toContain(plugin.pm);
    });

    it('should expose plugin state via getState', () => {
      const state = EditorState.create({
        schema: baseSchema,
        plugins: [plugin.pm],
      });

      const pluginState = plugin.getState(state);
      expect(pluginState).toBeUndefined();
    });
  });
});
