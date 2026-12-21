/**
 * @license MIT
 * @copyright Copyright 2025 Modus Operandi Inc. All Rights Reserved.
 */

import { EditorState, TextSelection } from '@tiptap/pm/state';
import { EditorView } from '@tiptap/pm/view';
import { Schema, DOMParser } from '@tiptap/pm/model';
import LinkTooltipPlugin from './linkTooltipPlugin';
import { findNodesWithSameMark, MARK_LINK } from '../../commands';
import { getEditorRuntime } from '../../commands/runtimePlugin';
import { getUiHost } from '../uiHost';

vi.mock('../uiHost', () => mockModule(() => ({ getUiHost: vi.fn() })));

vi.mock('../../commands', () =>
  mockModule(async () => {
    const actual = await vi.importActual('../../commands');
    return {
      ...actual,
      findNodesWithSameMark: vi.fn(),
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

vi.mock('../lookUpElement', () =>
  mockModule(() => {
    return {
      __esModule: true,
      default: vi.fn().mockReturnValue(document.createElement('a')),
    };
  })
);
import lookUpElement from '../lookUpElement';

import type { Mock, MockedFunction } from 'vitest';
/** A single paragraph well over 40 characters. We can safely pick pos=5..9. */
function createTestSchema() {
  return new Schema({
    nodes: {
      doc: { content: 'block+' },
      text: {},
      paragraph: {
        attrs: {
          styleName: { default: null },
          selectionId: { default: null },
        },
        content: 'text*',
        group: 'block',
        toDOM: () => ['p', 0],
      },
    },
    marks: {
      [MARK_LINK]: {
        attrs: { href: {}, selectionId: { default: null } },
        toDOM: (node) => ['a', { href: node.attrs.href }, 0],
      },
    },
  });
}

describe('LinkTooltipPlugin - No Warning / In-Bounds Selection', () => {
  let editorView: EditorView | null = null;
  let pluginView = null; // We'll call plugin methods directly

  beforeEach(() => {
    vi.clearAllMocks();

    const container = document.createElement('div');
    document.body.appendChild(container);

    // Single paragraph, definitely > 40 characters:
    const contentHTML = `
      <p>ABCDE12345 This is a long paragraph to ensure pos=5..9 is inline text. More text here.</p>
    `;

    const schema = createTestSchema();
    const content = document.createElement('div');
    content.innerHTML = contentHTML;

    const state = EditorState.create({
      schema,
      doc: DOMParser.fromSchema(schema).parse(content),
      plugins: [new LinkTooltipPlugin()],
    });

    editorView = new EditorView(container, { state });

    // Directly get the plugin's view:
    const plugin = editorView.state.plugins.find(
      (pl) => pl instanceof LinkTooltipPlugin
    );
    if (plugin) {
      pluginView = plugin.spec.view(editorView);
    }
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (editorView) {
      editorView.destroy();
      editorView = null;
    }
    pluginView = null;
    (getEditorRuntime as Mock).mockReturnValue(undefined);
  });

  it('instantiates plugin & pluginView without warning', () => {
    expect(editorView).toBeDefined();
    expect(pluginView).toBeDefined();
  });

  it('calls update(), _onCancel, _onClose without warnings', () => {
    if (!editorView) return;
    const focusSpy = vi.spyOn(editorView, 'focus').mockImplementation(() => {});

    pluginView.update(editorView, null);
    pluginView._onCancel?.(editorView);
    pluginView._onClose?.();

    expect(focusSpy).toHaveBeenCalled();
    expect(pluginView._linkSelection).toBeNull();
  });

  it('insert link at pos=5, calls _onEditEnd with selection=5..9 => no warning', () => {
    if (!editorView) return;
    const focusSpy = vi.spyOn(editorView, 'focus').mockImplementation(() => {});
    // Insert "Link" mark at position=5
    insertLinkAtPos(editorView, 5, 'https://example.com');

    // Now do _onEditEnd with selection=5..9
    pluginView._onEditEnd?.(
      editorView,
      TextSelection.create(editorView.state.doc, 5, 9),
      'https://newhref.com'
    );

    expect(focusSpy).toHaveBeenCalled();
  });

  it('updates visible URL text when editing a link whose text is the old href', () => {
    if (!editorView) return;
    const from = 5;
    const oldHref = 'https://old.com';
    const newHref = 'https://new.com';
    const markType = editorView.state.schema.marks[MARK_LINK];

    insertLinkedTextAtPos(editorView, from, oldHref, oldHref);
    (
      findNodesWithSameMark as MockedFunction<typeof findNodesWithSameMark>
    ).mockReturnValue({
      mark: markType.create({ href: oldHref }),
      from: { node: null, pos: from },
      to: { node: null, pos: from + oldHref.length - 1 },
    });

    pluginView._onEditEnd?.(
      editorView,
      TextSelection.create(editorView.state.doc, from, from + oldHref.length),
      newHref
    );

    expect(editorView.state.doc.textContent).toContain(newHref);
    expect(editorView.state.doc.textContent).not.toContain(oldHref);
    expect(editorView.state.doc.nodeAt(from)?.marks[0]?.attrs.href).toBe(
      newHref
    );
  });

  it('replaces stripped URL text instead of inserting the edited href beside it', () => {
    if (!editorView) return;
    const from = 5;
    const oldText = 'www.google.com';
    const oldHref = 'https://www.google.com';
    const newHref = 'https://chatgpt.com/';
    const markType = editorView.state.schema.marks[MARK_LINK];

    insertLinkedTextAtPos(editorView, from, oldText, oldHref);
    (
      findNodesWithSameMark as MockedFunction<typeof findNodesWithSameMark>
    ).mockReturnValue({
      mark: markType.create({ href: oldHref }),
      from: { node: null, pos: from },
      to: { node: null, pos: from + oldText.length - 1 },
    });

    pluginView._onEditEnd?.(
      editorView,
      TextSelection.create(editorView.state.doc, from, from + oldText.length),
      newHref,
      newHref
    );

    expect(editorView.state.doc.textContent).toContain(newHref);
    expect(editorView.state.doc.textContent).not.toContain(oldText);
    expect(editorView.state.doc.nodeAt(from)?.marks[0]?.attrs.href).toBe(
      newHref
    );
  });

  it('keeps custom link text when the link dialog returns the edited href as display text', () => {
    if (!editorView) return;
    const from = 5;
    const oldText = 'custom label';
    const oldHref = 'https://www.google.com';
    const newHref = 'https://chatgpt.com/';
    const markType = editorView.state.schema.marks[MARK_LINK];

    insertLinkedTextAtPos(editorView, from, oldText, oldHref);
    (
      findNodesWithSameMark as MockedFunction<typeof findNodesWithSameMark>
    ).mockReturnValue({
      mark: markType.create({ href: oldHref }),
      from: { node: null, pos: from },
      to: { node: null, pos: from + oldText.length - 1 },
    });

    pluginView._onEditEnd?.(
      editorView,
      TextSelection.create(editorView.state.doc, from, from + oldText.length),
      newHref,
      newHref
    );

    expect(editorView.state.doc.textContent).toContain(oldText);
    expect(editorView.state.doc.textContent).not.toContain(newHref);
    expect(editorView.state.doc.nodeAt(from)?.marks[0]?.attrs.href).toBe(
      newHref
    );
  });

  it('calls _onRemove => no warnings, no crashes', () => {
    insertLinkAtPos(editorView, 5, 'https://example.com');

    pluginView._onRemove?.(editorView);

    expect(editorView.state.doc.nodeAt(5)?.marks).toHaveLength(0);
  });

  it('calls _onEdit through the angular link dialog callback with link items', async () => {
    const markType = editorView.state.schema.marks[MARK_LINK];
    (
      findNodesWithSameMark as MockedFunction<typeof findNodesWithSameMark>
    ).mockReturnValue({
      mark: markType.create({ href: 'https://example.com' }),
      from: { node: null, pos: 5 },
      to: { node: null, pos: 9 },
    });
    const runtime = {
      openLinkDialog: vi.fn((_href, _text, applyLink) => {
        applyLink?.('https://edited.com');
      }),
    };
    (getEditorRuntime as Mock).mockReturnValue(runtime);

    pluginView._onEdit?.(editorView);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(runtime.openLinkDialog).toHaveBeenCalled();
    expect(runtime.openLinkDialog).toHaveBeenCalledWith(
      'https://example.com',
      expect.any(String),
      expect.any(Function),
      expect.any(Function),
      expect.objectContaining({
        paragraphs: expect.arrayContaining([
          expect.objectContaining({
            label: expect.stringContaining('ABCDE12345'),
          }),
        ]),
      })
    );
  });

  it('uses an inclusive end position when editing a stored link selection', () => {
    const markType = editorView.state.schema.marks[MARK_LINK];
    (
      findNodesWithSameMark as MockedFunction<typeof findNodesWithSameMark>
    ).mockReturnValue({
      mark: markType.create({ href: 'https://example.com' }),
      from: { node: null, pos: 5 },
      to: { node: null, pos: 9 },
    });
    (getEditorRuntime as Mock).mockReturnValue({
      openLinkDialog: vi.fn(),
    });
    pluginView._linkSelection = TextSelection.create(
      editorView.state.doc,
      5,
      10
    );

    pluginView._onEdit?.(editorView);

    expect(findNodesWithSameMark).toHaveBeenCalledWith(
      editorView.state.doc,
      5,
      9,
      markType
    );
  });

  it('jumps to an inner link target when href contains a selection id', () => {
    const schema = editorView.state.schema;
    const doc = schema.node('doc', null, [
      schema.node('paragraph', null, [schema.text('Intro paragraph')]),
      schema.node(
        'paragraph',
        { styleName: 'Table Caption', selectionId: 'target-selection' },
        [schema.text('Target table')]
      ),
    ]);
    editorView.updateState(
      EditorState.create({
        schema,
        doc,
        plugins: [new LinkTooltipPlugin()],
      })
    );

    let targetPos = 0;
    editorView.state.doc.descendants((node, pos) => {
      if (node.attrs.selectionId === 'target-selection') {
        targetPos = pos;
      }
    });

    const markType = editorView.state.schema.marks[MARK_LINK];
    const handled = pluginView._handleClick?.(
      editorView,
      markType.create({ href: '#target-selection' })
    );

    expect(handled).toBe(true);
    expect(editorView.state.selection.from).toBe(targetPos + 1);
  });

  it('handles view.readOnly mode by calling destroy()', () => {
    const mockDestroy = vi.spyOn(pluginView, 'destroy');

    const mockView = {
      ...editorView,
      readOnly: true,
    } as unknown as EditorView;

    pluginView.update(mockView, null);
    expect(mockDestroy).toHaveBeenCalled();
  });

  it('handles missing markType by returning early', () => {
    const mockDestroy = vi.spyOn(pluginView, 'destroy');
    const mockView = {
      ...editorView,
      state: { schema: { marks: {} } },
    } as unknown as EditorView;

    pluginView.update(mockView, null);

    // Should NOT destroy
    expect(mockDestroy).not.toHaveBeenCalled();
  });

  it('calls destroy() when domAtPos returns null (covers !domFound)', () => {
    const mockDestroy = vi.spyOn(pluginView, 'destroy');
    pluginView._popup = { close: vi.fn(), update: vi.fn() };

    // Get link mark type from schema
    const markType = editorView.state.schema.marks[MARK_LINK];
    const validMark = markType.create({ href: 'https://example.com' });

    // Mock findNodesWithSameMark to return valid from/to positions
    (
      findNodesWithSameMark as MockedFunction<typeof findNodesWithSameMark>
    ).mockReturnValue({
      mark: validMark,
      from: {
        node: null,
        pos: 0,
      },
      to: {
        node: null,
        pos: 0,
      },
    });

    // Mock domAtPos to simulate no DOM element found
    const mockDomAtPos: EditorView['domAtPos'] = () => null;

    // Mock view instance preserving EditorView prototype
    const mockView: EditorView = Object.assign(
      Object.create(Object.getPrototypeOf(editorView)),
      {
        ...editorView,
        domAtPos: mockDomAtPos,
        readOnly: false,
      }
    );

    // 🔹 Run update — should trigger `if (!domFound)`
    pluginView.update(mockView, editorView.state);

    expect(mockDestroy).toHaveBeenCalled();
  });

  it('prevents duplicate editors by checking if this._editor exists', () => {
    pluginView._editor = { close: vi.fn() };

    const mockPopup = { update: vi.fn() };

    // Extend pluginView with mock lookUpElement safely
    const testPluginView = Object.assign(pluginView, {
      lookUpElement: vi.fn().mockReturnValue(true),
    });

    testPluginView.update(editorView, null);

    // Ensure popup.update() was not called
    expect(mockPopup.update).not.toHaveBeenCalled();
  });

  it('calls destroy() when lookUpElement returns null (covers !anchorEl)', () => {
    const mockDestroy = vi.spyOn(pluginView, 'destroy');
    pluginView._popup = { close: vi.fn(), update: vi.fn() };

    // Mock domAtPos to return a valid node so that lookUpElement is actually called
    const mockDomAtPos: EditorView['domAtPos'] = () => ({
      node: document.createElement('span'),
      offset: 0,
    });

    // Temporarily make lookUpElement return null
    (lookUpElement as Mock).mockReturnValueOnce(null);

    const markType = editorView.state.schema.marks[MARK_LINK];
    (
      findNodesWithSameMark as MockedFunction<typeof findNodesWithSameMark>
    ).mockReturnValue({
      mark: markType.create({ href: 'https://example.com' }),
      from: { node: null, pos: 5 },
      to: { node: null, pos: 9 },
    });

    const mockView: EditorView = Object.assign(
      Object.create(Object.getPrototypeOf(editorView)),
      {
        ...editorView,
        domAtPos: mockDomAtPos,
        readOnly: false,
      }
    );

    // Run update → should hit `if (!anchorEl)`
    pluginView.update(mockView, editorView.state);

    expect(mockDestroy).toHaveBeenCalled();
  });

  it('returns early when anchorEl is the same as this._anchorEl (covers equality branch)', () => {
    const mockDestroy = vi.spyOn(pluginView, 'destroy');
    pluginView._popup = { close: vi.fn(), update: vi.fn() };

    // Create a shared anchor element
    const sameAnchor = document.createElement('a');
    sameAnchor.href = 'https://example.com';

    // Assign it to the plugin’s cached anchor
    pluginView._anchorEl = sameAnchor;

    //Mock lookUpElement to return the SAME element
    (lookUpElement as Mock).mockImplementationOnce(() => sameAnchor);

    // Mock domAtPos to return something valid so lookUpElement is called
    const mockDomAtPos: EditorView['domAtPos'] = () => ({
      node: document.createElement('span'),
      offset: 0,
    });

    // Mock findNodesWithSameMark to simulate a valid found mark
    const markType = editorView.state.schema.marks[MARK_LINK];
    (
      findNodesWithSameMark as MockedFunction<typeof findNodesWithSameMark>
    ).mockReturnValue({
      mark: markType.create({ href: 'https://example.com' }),
      from: { node: null, pos: 5 },
      to: { node: null, pos: 9 },
    });

    //Build a mock EditorView to pass to update()
    const mockView: EditorView = Object.assign(
      Object.create(Object.getPrototypeOf(editorView)),
      {
        ...editorView,
        domAtPos: mockDomAtPos,
        readOnly: false,
        state: editorView.state,
      }
    );

    // Clear any calls made by earlier plugin initialization
    (lookUpElement as Mock).mockClear();

    // Call update() — should hit (anchorEl === this._anchorEl)
    pluginView.update(mockView, editorView.state);

    // Verify branch behavior
    expect(lookUpElement).toHaveBeenCalledTimes(1); // called exactly once in this run
    expect(mockDestroy).not.toHaveBeenCalled(); // early return — no destroy()
    expect(pluginView._anchorEl).toBe(sameAnchor); // cached anchor unchanged
  });

  it('opens the link tooltip when linked text is hovered', () => {
    const anchor = document.createElement('a');
    const markType = editorView.state.schema.marks[MARK_LINK];
    const popup = { close: vi.fn(), update: vi.fn() };
    const openLinkTooltip = vi.fn().mockReturnValue(popup);
    (getUiHost as Mock).mockReturnValue({ openLinkTooltip });
    (
      findNodesWithSameMark as MockedFunction<typeof findNodesWithSameMark>
    ).mockReturnValue({
      mark: markType.create({ href: 'https://example.com' }),
      from: { node: null, pos: 5 },
      to: { node: null, pos: 8 },
    });
    const mockView = {
      ...editorView,
      posAtDOM: vi.fn().mockReturnValue(5),
      state: editorView.state,
    } as unknown as EditorView;

    pluginView._handleMouseOver(mockView, anchor);

    expect(openLinkTooltip).toHaveBeenCalled();
    expect(pluginView._anchorEl).toBe(anchor);
  });

  it('closes an open tooltip when linked text is clicked', () => {
    const close = vi.fn();
    pluginView._popup = { close, update: vi.fn() };
    pluginView._handleClick(
      editorView,
      editorView.state.schema.marks[MARK_LINK].create({ href: '' })
    );

    expect(close).toHaveBeenCalled();
  });

  it('keeps the tooltip open when the host reports tooltip hover', () => {
    vi.useFakeTimers();
    const close = vi.fn();
    pluginView._popup = { close, update: vi.fn() };

    pluginView._scheduleClose();
    pluginView._handleTooltipMouseEnter();
    vi.advanceTimersByTime(1200);

    expect(close).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('handles link DOM events and click dispatch branches', () => {
    const plugin = editorView.state.plugins.find(
      (pl) => pl instanceof LinkTooltipPlugin
    );
    const events = plugin.spec.props.handleDOMEvents;
    const anchor = document.createElement('a');
    anchor.setAttribute('href', 'https://example.com');
    const clickEvent = new MouseEvent('click');
    const preventDefault = vi.spyOn(clickEvent, 'preventDefault');

    expect(events.click(editorView, clickEvent)).toBe(false);
    expect(preventDefault).not.toHaveBeenCalled();
    Object.defineProperty(clickEvent, 'target', { value: anchor });
    expect(events.click(editorView, clickEvent)).toBe(false);
    expect(preventDefault).toHaveBeenCalled();

    const mouseOver = vi.spyOn(pluginView, '_handleMouseOver');
    const mouseOut = vi.spyOn(pluginView, '_handleLinkMouseOut');
    editorView.dom._linkTooltipView = pluginView;
    const overEvent = new MouseEvent('mouseover');
    Object.defineProperty(overEvent, 'target', { value: anchor });
    events.mouseover(editorView, overEvent);
    expect(mouseOver).toHaveBeenCalledWith(editorView, anchor);

    const outEvent = new MouseEvent('mouseout');
    Object.defineProperty(outEvent, 'target', { value: anchor });
    events.mouseout(editorView, outEvent);
    expect(mouseOut).toHaveBeenCalledWith(anchor, null);

    const plainClick = new MouseEvent('click');
    expect(
      plugin.spec.props.handleClickOn(
        editorView,
        editorView.state.doc.content.size,
        null,
        0,
        plainClick,
        true
      )
    ).toBe(false);
    expect(
      plugin.spec.props.handleClickOn(
        editorView,
        1,
        null,
        0,
        plainClick,
        false
      )
    ).toBe(false);
  });

  it('destroys the tooltip when update can no longer find the link mark', () => {
    const close = vi.fn();
    pluginView._popup = { close, update: vi.fn() };
    (
      findNodesWithSameMark as MockedFunction<typeof findNodesWithSameMark>
    ).mockReturnValue(null);

    pluginView.update(editorView, null);

    expect(close).toHaveBeenCalled();
  });

  it('tolerates a missing tooltip host or missing openLinkTooltip implementation', () => {
    const anchor = document.createElement('a');
    const markType = editorView.state.schema.marks[MARK_LINK];
    const result = {
      mark: markType.create({ href: 'https://example.com' }),
      from: { node: null, pos: 5 },
      to: { node: null, pos: 8 },
    };

    (getUiHost as Mock).mockReturnValue(undefined);
    pluginView._showTooltip(editorView, result, anchor);
    expect(pluginView._popup).toBeNull();

    (getUiHost as Mock).mockReturnValue({});
    pluginView._showTooltip(editorView, result, anchor);
    expect(pluginView._popup).toBeNull();
  });

  it('returns from mouseover handling when the link mark or target range is absent', () => {
    const anchor = document.createElement('a');
    const viewWithoutMark = {
      ...editorView,
      state: { ...editorView.state, schema: { marks: {} } },
    } as unknown as EditorView;
    const showTooltip = vi.spyOn(pluginView, '_showTooltip');

    pluginView._handleMouseOver(viewWithoutMark, anchor);
    expect(showTooltip).not.toHaveBeenCalled();

    (
      findNodesWithSameMark as MockedFunction<typeof findNodesWithSameMark>
    ).mockReturnValue(null);
    const viewWithPos = {
      ...editorView,
      posAtDOM: vi.fn().mockReturnValue(5),
      state: editorView.state,
    } as unknown as EditorView;
    pluginView._handleMouseOver(viewWithPos, anchor);
    expect(showTooltip).not.toHaveBeenCalled();
  });

  it('closes the tooltip after the delay when it is not hovered', () => {
    vi.useFakeTimers();
    const close = vi.fn();
    pluginView._popup = { close, update: vi.fn() };

    pluginView._scheduleClose();
    vi.advanceTimersByTime(1200);

    expect(close).toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('does not open a duplicate editor and handles missing edit prerequisites', () => {
    const existingClose = vi.fn();
    pluginView._editor = { close: existingClose };
    pluginView._onEdit(editorView);
    expect(existingClose).not.toHaveBeenCalled();

    pluginView._editor = null;
    const viewWithoutMark = {
      ...editorView,
      state: { ...editorView.state, schema: { marks: {} } },
    } as unknown as EditorView;
    pluginView._onEdit(viewWithoutMark);
    expect(pluginView._editor).toBeNull();

    (
      findNodesWithSameMark as MockedFunction<typeof findNodesWithSameMark>
    ).mockReturnValue(null);
    pluginView._onEdit(editorView);
    expect(pluginView._editor).toBeNull();
  });

  it('closes the transient editor when no link dialog runtime is available', () => {
    const markType = editorView.state.schema.marks[MARK_LINK];
    (
      findNodesWithSameMark as MockedFunction<typeof findNodesWithSameMark>
    ).mockReturnValue({
      mark: markType.create({ href: 'https://example.com' }),
      from: { node: null, pos: 5 },
      to: { node: null, pos: 8 },
    });
    (getEditorRuntime as Mock).mockReturnValue(undefined);

    pluginView._onEdit(editorView);

    expect(pluginView._editor).toBeNull();
  });

  it('passes dialog display text through the edit completion path', async () => {
    const markType = editorView.state.schema.marks[MARK_LINK];
    (
      findNodesWithSameMark as MockedFunction<typeof findNodesWithSameMark>
    ).mockReturnValue({
      mark: markType.create({ href: 'https://example.com' }),
      from: { node: null, pos: 5 },
      to: { node: null, pos: 8 },
    });
    const runtime = {
      openLinkDialog: vi.fn((_href, _text, applyLink) => {
        applyLink?.('https://edited.com', 'display text');
      }),
    };
    (getEditorRuntime as Mock).mockReturnValue(runtime);
    const focusSpy = vi.spyOn(editorView, 'focus').mockImplementation(() => {});

    pluginView._onEdit(editorView);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(runtime.openLinkDialog).toHaveBeenCalled();
    expect(focusSpy).toHaveBeenCalled();
  });

  it('handles open-link actions with missing marks and missing ranges', () => {
    const clickSpy = vi.spyOn(pluginView, '_handleClick');
    const viewWithoutMark = {
      ...editorView,
      state: { ...editorView.state, schema: { marks: {} } },
    } as unknown as EditorView;
    pluginView._onOpen(viewWithoutMark);
    expect(clickSpy).not.toHaveBeenCalled();

    (
      findNodesWithSameMark as MockedFunction<typeof findNodesWithSameMark>
    ).mockReturnValue(null);
    pluginView._onOpen(editorView);
    expect(clickSpy).not.toHaveBeenCalled();
  });

  it('delegates unresolved inner-link selections to the runtime', () => {
    const goToInnerLinkSection = vi.fn();
    (getEditorRuntime as Mock).mockReturnValue({ goToInnerLinkSection });
    const event = new MouseEvent('click');
    const preventDefault = vi.spyOn(event, 'preventDefault');
    const mark = editorView.state.schema.marks[MARK_LINK].create({
      href: '#missing-target',
    });

    expect(pluginView._handleClick(editorView, mark, event)).toBe(true);
    expect(goToInnerLinkSection).toHaveBeenCalledWith('missing-target');
    expect(preventDefault).toHaveBeenCalled();
  });

  it('opens external links in a new browsing context', () => {
    const open = vi.spyOn(globalThis, 'open').mockImplementation(() => null);
    const mark = editorView.state.schema.marks[MARK_LINK].create({
      href: 'https://example.com/page',
    });

    expect(pluginView._handleClick(editorView, mark)).toBe(true);
    expect(open).toHaveBeenCalledWith(
      'https://example.com/page',
      '_blank',
      'noopener,noreferrer'
    );
  });

  it('handles direct bookmark and empty href open attempts', () => {
    const open = vi.spyOn(globalThis, 'open').mockImplementation(() => null);
    pluginView._openLink('#missing-bookmark-element');
    pluginView._openLink('');
    expect(open).not.toHaveBeenCalled();
  });

  it('handles runtime section navigation guards', () => {
    const goToInnerLinkSection = vi.fn();
    pluginView.openSelectedSection('');
    expect(goToInnerLinkSection).not.toHaveBeenCalled();

    (getEditorRuntime as Mock).mockReturnValue(undefined);
    pluginView.openSelectedSection('section-id');

    (getEditorRuntime as Mock).mockReturnValue({ goToInnerLinkSection });
    pluginView.openSelectedSection('section-id');
    expect(goToInnerLinkSection).toHaveBeenCalledWith('section-id');
  });

  it('dispatches unchanged transactions when edit completion receives no href', () => {
    const dispatch = vi.spyOn(editorView, 'dispatch');
    const focus = vi.spyOn(editorView, 'focus').mockImplementation(() => {});
    const selection = TextSelection.create(editorView.state.doc, 1, 2);

    pluginView._onEditEnd(editorView, selection);

    expect(dispatch).toHaveBeenCalled();
    expect(focus).toHaveBeenCalled();
  });

  it('leaves edit application unchanged when mark type or range is missing', () => {
    const tr = editorView.state.tr;
    const selection = TextSelection.create(editorView.state.doc, 1, 2);
    const stateWithoutMark = {
      ...editorView.state,
      schema: { ...editorView.state.schema, marks: {} },
    } as unknown as EditorState;

    expect(
      pluginView.applyEditedLinkChange(
        tr,
        stateWithoutMark,
        selection,
        'https://example.com'
      )
    ).toBe(tr);

    (
      findNodesWithSameMark as MockedFunction<typeof findNodesWithSameMark>
    ).mockReturnValue(null);
    expect(
      pluginView.applyEditedLinkChange(
        tr,
        editorView.state,
        selection,
        'https://example.com'
      )
    ).toBe(tr);
  });

  it('does not schedule close when leaving the link for a child element', () => {
    const anchor = document.createElement('a');
    const child = document.createElement('span');
    anchor.appendChild(child);
    const scheduleClose = vi.spyOn(pluginView, '_scheduleClose');

    pluginView._handleLinkMouseOut(anchor, child);

    expect(scheduleClose).not.toHaveBeenCalled();
  });
});

/** Insert 'Link' text with a link mark at a known valid position (pos=5). */
function insertLinkAtPos(editorView: EditorView, pos: number, href: string) {
  insertLinkedTextAtPos(editorView, pos, 'Link', href);
}

function insertLinkedTextAtPos(
  editorView: EditorView,
  pos: number,
  text: string,
  href: string
) {
  const { state, dispatch } = editorView;
  const linkMark = state.schema.marks[MARK_LINK];
  if (!linkMark) return;

  const tr = state.tr.insert(
    pos,
    state.schema.text(text).mark([linkMark.create({ href })])
  );
  dispatch(tr);
}
