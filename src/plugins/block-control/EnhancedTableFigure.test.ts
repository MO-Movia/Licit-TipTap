/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Fragment, Schema, Slice } from '@tiptap/pm/model';
import { EditorState, Transaction } from '@tiptap/pm/state';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { EnhancedTableFigure } from './EnhancedTableFigure';
import { removeEmptyNotesCommand } from './EnhancedTableCommands';
import { EnhancedTableFigureView } from './EnhancedTableFigureView';
import { normalizeLegacyEnhancedTableFigureBodies } from './EnhancedTableNormalizer';
import { canNodeTypeReplaceBlockAt } from '../../utils/utils/canNodeTypeReplaceBlock';
import { EditorView } from '@tiptap/pm/view';

// Mock dependencies
vi.mock('./EnhancedTableCommands');
vi.mock('./ImageUploadCommand');
vi.mock('./EnhancedTableFigureView');
vi.mock('./EnhancedTableNormalizer');
vi.mock('../../utils/utils/canNodeTypeReplaceBlock');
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

describe('EnhancedTableFigure behavior', () => {
  let plugin: EnhancedTableFigure;

  beforeEach(() => {
    plugin = new EnhancedTableFigure();
    vi.clearAllMocks();
  });

  function createBehaviorSchema() {
    return new Schema({
      nodes: {
        doc: { content: 'block+' },
        paragraph: {
          content: 'inline*',
          group: 'block',
          toDOM: () => ['p', 0],
          parseDOM: [{ tag: 'p' }],
        },
        table: {
          content: 'inline*',
          group: 'block',
          toDOM: () => ['table', 0],
          parseDOM: [{ tag: 'table' }],
        },
        text: { group: 'inline' },
      },
    });
  }

  function createView(schema = createBehaviorSchema()) {
    const state = EditorState.create({ schema });
    return {
      state,
      dispatch: vi.fn(),
      isDestroyed: false,
    } as unknown as EditorView;
  }

  it('registers its ProseMirror plugins and bundled node extensions', () => {
    expect(plugin.config.addProseMirrorPlugins?.()).toHaveLength(2);
    expect(plugin.config.addExtensions?.()).toHaveLength(6);
  });

  it('handles Backspace through removeEmptyNotesCommand and ignores other keys', () => {
    const view = createView();
    const handleKeyDown = plugin.spec.props.handleKeyDown;

    expect(handleKeyDown(view, new KeyboardEvent('keydown', { key: 'x' }))).toBe(
      false
    );
    expect(removeEmptyNotesCommand).not.toHaveBeenCalled();

    vi.mocked(removeEmptyNotesCommand).mockReturnValueOnce(true);
    expect(
      handleKeyDown(view, new KeyboardEvent('keydown', { key: 'Backspace' }))
    ).toBe(true);

    vi.mocked(removeEmptyNotesCommand).mockReturnValueOnce(false);
    expect(
      handleKeyDown(view, new KeyboardEvent('keydown', { key: 'Backspace' }))
    ).toBe(false);
  });

  it('ignores paste and drop when the schema has no paragraph type', () => {
    const view = {
      state: { schema: { nodes: {} } },
      dispatch: vi.fn(),
    } as unknown as EditorView;
    const slice = new Slice(Fragment.empty, 0, 0);

    expect(plugin.spec.props.handlePaste(view, null, slice)).toBe(false);
    expect(plugin.spec.props.handleDrop(view, null, slice, false)).toBe(false);
  });

  it('leaves fully allowed paste content to ProseMirror', () => {
    const schema = createBehaviorSchema();
    const view = createView(schema);
    vi.mocked(canNodeTypeReplaceBlockAt).mockReturnValue(true);
    const slice = new Slice(
      Fragment.from(schema.nodes.paragraph.create(null, schema.text('allowed'))),
      0,
      0
    );

    expect(plugin.spec.props.handlePaste(view, null, slice)).toBe(false);
    expect(view.dispatch).not.toHaveBeenCalled();
  });

  it('flattens disallowed paste blocks to paragraphs with text content', () => {
    const schema = createBehaviorSchema();
    const view = createView(schema);
    vi.mocked(canNodeTypeReplaceBlockAt).mockReturnValue(false);
    const slice = new Slice(
      Fragment.from(schema.nodes.table.create(null, schema.text('table text'))),
      0,
      0
    );

    expect(plugin.spec.props.handlePaste(view, null, slice)).toBe(true);
    expect(view.dispatch).toHaveBeenCalledTimes(1);
    expect(view.dispatch.mock.calls[0][0].doc.textContent).toBe('table text');
  });

  it('flattens disallowed dropped blocks without text to empty paragraphs', () => {
    const schema = createBehaviorSchema();
    const view = createView(schema);
    vi.mocked(canNodeTypeReplaceBlockAt).mockReturnValue(false);
    const slice = new Slice(
      Fragment.from(schema.nodes.table.create()),
      0,
      0
    );

    expect(plugin.spec.props.handleDrop(view, null, slice, false)).toBe(true);
    expect(view.dispatch).toHaveBeenCalledTimes(1);
    expect(view.dispatch.mock.calls[0][0].doc.textContent).toBe('');
  });

  it('normalizes legacy figures only for document-changing transactions', () => {
    const state = EditorState.create({ schema: createBehaviorSchema() });
    vi.mocked(normalizeLegacyEnhancedTableFigureBodies).mockReturnValue({
      steps: [],
    } as unknown as Transaction);

    expect(plugin.spec.appendTransaction([], state, state)).toBeNull();
    expect(normalizeLegacyEnhancedTableFigureBodies).not.toHaveBeenCalled();

    expect(
      plugin.spec.appendTransaction(
        [{ docChanged: true } as unknown as Transaction],
        state,
        state
      )
    ).toBeNull();

    const normalizedTr = { steps: [{}] } as unknown as Transaction;
    vi.mocked(normalizeLegacyEnhancedTableFigureBodies).mockReturnValue(
      normalizedTr
    );
    expect(
      plugin.spec.appendTransaction(
        [{ docChanged: true } as unknown as Transaction],
        state,
        state
      )
    ).toBe(normalizedTr);
  });

  it('normalizes legacy figures after view initialization unless destroyed or unchanged', async () => {
    const view = createView();
    const normalizedTr = { steps: [{}] } as unknown as Transaction;
    vi.mocked(normalizeLegacyEnhancedTableFigureBodies).mockReturnValue(
      normalizedTr
    );

    expect(plugin.spec.view(view)).toEqual({});
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(view.dispatch).toHaveBeenCalledWith(normalizedTr);

    vi.clearAllMocks();
    vi.mocked(normalizeLegacyEnhancedTableFigureBodies).mockReturnValue({
      steps: [],
    } as unknown as Transaction);
    plugin.spec.view(view);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(view.dispatch).not.toHaveBeenCalled();

    vi.clearAllMocks();
    (view as unknown as { isDestroyed: boolean }).isDestroyed = true;
    plugin.spec.view(view);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(normalizeLegacyEnhancedTableFigureBodies).not.toHaveBeenCalled();
  });
});
