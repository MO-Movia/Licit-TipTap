/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import type { Node } from '@tiptap/pm/model';
import {
  ImageNodeView,
  ImageViewBody,
  getMaxResizeWidth,
} from './ImageNodeView';
import type { NodeViewProps } from './CustomNodeView';
import { getUiHost } from '../../../licit/uiHost';
import { resolveImage } from './resolveImage';
import { observe, unobserve } from './ResizeObserver';
import { getEditorRuntime } from '../../../commands/runtimePlugin';

vi.mock('../../../licit/uiHost', () => ({
  getUiHost: vi.fn(),
}));

vi.mock('./resolveImage', () => ({
  resolveImage: vi.fn(),
}));

vi.mock('./ResizeObserver', () => ({
  observe: vi.fn(),
  unobserve: vi.fn(),
}));

vi.mock('../../../commands/runtimePlugin', () => ({
  getEditorRuntime: vi.fn(),
  createRuntimePlugin: vi.fn(() => ({})),
  RUNTIME_PLUGIN_KEY: {},
}));

function makeEditorView() {
  const tr = {
    setNodeMarkup: vi.fn(() => tr),
    delete: vi.fn(() => tr),
  };
  return {
    dispatch: vi.fn(),
    focus: vi.fn(),
    readOnly: false,
    state: {
      tr,
    },
  };
}

function makeProps(
  attrs: Record<string, unknown> = {},
  overrides: Record<string, unknown> = {}
): NodeViewProps {
  const editorView = makeEditorView();
  const node = {
    attrs: {
      src: 'https://example.com/image.png',
      ...attrs,
    },
    isBlock: true,
    nodeSize: 1,
  } as Node;
  return {
    decorations: [],
    dom: document.createElement('span'),
    editorView,
    focused: false,
    getPos: () => undefined,
    node,
    selected: false,
    ...overrides,
  } as NodeViewProps;
}

function makeBody(
  attrs: Record<string, unknown> = {},
  overrides: Record<string, unknown> = {}
): ImageViewBody {
  return new ImageViewBody(makeProps(attrs, overrides));
}

function resolveOriginal(
  body: ImageViewBody,
  overrides: Record<string, unknown> = {}
): void {
  body._state = {
    ...body._state,
    originalSize: {
      src: 'https://example.com/image.png',
      complete: true,
      width: 400,
      height: 200,
      ...overrides,
    },
    originalSizeSource: 'https://example.com/image.png',
  };
}

function render(body: ImageViewBody): void {
  (body as unknown as { _render(): void })._render();
}

describe('getMaxResizeWidth', () => {
  function measurableFixture() {
    const offsetParent = document.createElement('div');
    const wrapper = document.createElement('div');
    const child = document.createElement('span');
    wrapper.appendChild(child);
    Object.defineProperty(offsetParent, 'offsetWidth', { value: 500 });
    Object.defineProperty(offsetParent, 'clientWidth', { value: 480 });
    Object.defineProperty(wrapper, 'offsetParent', { value: offsetParent });
    document.body.appendChild(wrapper);
    return { child, offsetParent, wrapper };
  }

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('measures the offset parent and restores natural wrapper margins', () => {
    const { child, wrapper } = measurableFixture();
    wrapper.style.setProperty('margin', '7px', 'important');

    expect(getMaxResizeWidth(child, true)).toBe(480);
    expect(wrapper.style.getPropertyValue('margin')).toBe('7px');
    expect(wrapper.style.getPropertyPriority('margin')).toBe('important');
  });

  it('removes an empty temporary margin and falls back when no offset parent exists', () => {
    const { child, wrapper } = measurableFixture();
    wrapper.style.marginLeft = '7px';
    wrapper.style.marginRight = '7px';
    expect(getMaxResizeWidth(child)).toBe(466);
    wrapper.style.removeProperty('margin');
    wrapper.style.removeProperty('margin-left');
    wrapper.style.removeProperty('margin-right');
    expect(getMaxResizeWidth(child, true)).toBe(480);
    expect(wrapper.style.getPropertyValue('margin')).toBe('');

    const detached = document.createElement('span');
    expect(getMaxResizeWidth(detached)).toBe(100000);
  });
});

describe('ImageViewBody style calculations', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getUiHost).mockReturnValue(undefined);
    vi.mocked(getEditorRuntime).mockReturnValue(undefined);
    document.body.innerHTML = '';
  });

  it('computes activity, source, aspect ratio, and dimension fallbacks', () => {
    const body = makeBody();

    expect(
      body.assignVal(
        { src: '', complete: true, width: 300, height: 150 },
        true,
        false,
        'current.png'
      )
    ).toEqual({
      loading: false,
      active: true,
      src: 'current.png',
      aspectRatio: 2,
      error: false,
    });
    expect(
      body.assignVal(
        { src: '', complete: true, width: 300, height: 0 },
        true,
        true
      ).active
    ).toBe(false);
    expect(body.assignVal(
      { src: '', complete: true, width: 300, height: 150 },
      false,
      false
    ).src).toBe('');

    expect(body.calcWidthAndHeight(100, 0, 2, body._state.originalSize)).toEqual({
      width: 100,
      height: 50,
    });
    expect(body.calcWidthAndHeight(0, 50, 2, body._state.originalSize)).toEqual({
      width: 100,
      height: 50,
    });
    expect(body.calcWidthAndHeight(0, 0, 2, body._state.originalSize)).toEqual({
      width: 24,
      height: 24,
    });
    expect(body.calcWidthAndHeight(30, 40, 2, body._state.originalSize)).toEqual({
      width: 30,
      height: 40,
    });
  });

  it('builds crop-data, scaled-crop, rotation, and fit-to-parent render styles', () => {
    const body = makeBody();
    const cropData = { width: 90, height: 45, left: 4, top: 3 };
    const cropDataStyles = body.getImageRenderStyles({
      crop: null,
      cropData,
      fitToParent: false,
      height: 100,
      loading: false,
      maxSize: body._state.maxSize,
      rotate: 0,
      scale: 1,
      width: 200,
    });
    expect(cropDataStyles.clipStyle).toMatchObject({
      width: '90px',
      height: '45px',
      overflow: 'hidden',
    });

    const crop = { width: 400, height: 200, left: 20, top: 10 };
    const cropStyles = body.getImageRenderStyles({
      crop,
      cropData: null,
      fitToParent: false,
      height: 100,
      loading: true,
      maxSize: { width: 200, height: 100000, complete: true },
      rotate: 1.5,
      scale: 0.5,
      width: 200,
    });
    expect(cropStyles.clipStyle).toMatchObject({
      width: '200px',
      height: '100px',
      transform: 'rotate(1.5rad)',
    });
    expect(cropStyles.imageStyle.left).toBe('10px');
    expect(cropStyles.imageStyle.backgroundImage).toBeDefined();

    const fitStyles = body.getImageRenderStyles({
      crop: null,
      cropData: null,
      fitToParent: true,
      height: 100,
      loading: false,
      maxSize: body._state.maxSize,
      rotate: 0,
      scale: 1,
      width: 200,
    });
    expect(fitStyles.renderWidth).toBe('100%');
    expect(fitStyles.pStyle).toMatchObject({
      width: '100%',
      height: '100px',
      margin: '0',
      padding: '0',
    });
  });

  it('computes current and original image dimensions across attr combinations', () => {
    const widthOnly = makeBody({ width: 200 });
    resolveOriginal(widthOnly);
    expect(widthOnly._getCurrentAspectRatio()).toBe(2);
    expect(widthOnly._getCurrentImageSize()).toEqual({ width: 200, height: 100 });

    const heightOnly = makeBody({ height: 50 });
    resolveOriginal(heightOnly);
    expect(heightOnly._getCurrentImageSize()).toEqual({ width: 100, height: 50 });

    const empty = makeBody({ width: 'bad', height: 0 });
    expect(empty._getCurrentAspectRatio()).toBe(1);
    expect(empty._getCurrentImageSize()).toEqual({ width: 24, height: 24 });

    resolveOriginal(empty);
    expect(empty._getOriginalImageSize()).toEqual({ width: 400, height: 200 });
    expect(empty._hasResolvedOriginalSize()).toBe(true);
    empty.props = makeProps({ src: 'https://example.com/other.png' });
    expect(empty._hasResolvedOriginalSize()).toBe(false);
    expect(empty._getOriginalImageSize()).toEqual({ width: 400, height: 200 });
  });

  it('uses fit-to-parent rendered width or fit-width fallback', () => {
    const body = makeBody({ width: 150, height: 75, fitToParent: true });
    resolveOriginal(body);
    body._bodyEl = document.createElement('span');
    vi.spyOn(body._bodyEl, 'getBoundingClientRect').mockReturnValue({
      width: 250,
    } as DOMRect);
    expect(body._getCurrentImageSize()).toEqual({ width: 250, height: 75 });

    vi.spyOn(body._bodyEl, 'getBoundingClientRect').mockReturnValue({
      width: 0,
    } as DOMRect);
    expect(body._getCurrentImageSize().width).toBe(150);
    expect(body._getFitWidth()).toBe(150);
  });
});

describe('ImageViewBody host interactions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getUiHost).mockReturnValue(undefined);
    vi.mocked(getEditorRuntime).mockReturnValue(undefined);
    document.body.innerHTML = '';
  });

  it('renders handles and resize boxes through the UI host', () => {
    const nodeHandle = { close: vi.fn() };
    const resizeHandle = { close: vi.fn(), update: vi.fn() };
    vi.mocked(getUiHost).mockReturnValue({
      attachNodeHandle: vi.fn().mockReturnValue(nodeHandle),
      attachResizeBox: vi.fn().mockReturnValue(resizeHandle),
    });
    const body = makeBody({ align: 'center' }, { focused: true, selected: true });
    resolveOriginal(body);
    render(body);

    expect(body.el.dataset.active).toBe('true');
    expect(body.el.querySelector('img')?.dataset.align).toBe('center');
    expect(body.el.querySelector('.molm-block-control-handle-slot')).not.toBeNull();
    expect(body.el.querySelector('.molm-image-resize-slot')).not.toBeNull();

    render(body);
    expect(resizeHandle.update).toHaveBeenCalled();

    body.props = makeProps({ rotate: 1 }, { focused: true, selected: true });
    render(body);
    expect(resizeHandle.close).toHaveBeenCalled();
  });

  it('detaches handles in read-only mode or inside an enhanced table figure body', () => {
    const handle = { close: vi.fn() };
    vi.mocked(getUiHost).mockReturnValue({ attachNodeHandle: vi.fn().mockReturnValue(handle) });
    const dom = document.createElement('span');
    const figure = document.createElement('div');
    figure.dataset.type = 'enhanced-table-figure-body';
    figure.appendChild(dom);
    const body = makeBody({}, { dom, focused: true });

    expect(body.isInsideEnhancedTableFigureBody()).toBe(true);
    expect(body.el.className).not.toContain('has-hover-handle');

    body.props = makeProps({}, { editorView: { ...makeEditorView(), readOnly: true } });
    render(body);
    expect(handle.close).not.toHaveBeenCalled();
  });

  it('detects enhanced table ancestry from the document position and tolerates bad positions', () => {
    const resolvedNode = { type: { name: 'enhanced_table_figure_body' } };
    const editorView = {
      ...makeEditorView(),
      state: {
        doc: {
          resolve: vi.fn().mockReturnValue({
            depth: 1,
            node: () => resolvedNode,
          }),
        },
      },
    };
    const body = makeBody({}, { editorView, getPos: () => 3 });
    expect(body.isInsideEnhancedTableFigureBody()).toBe(true);

    body.props = makeProps(
      {},
      {
        editorView: {
          ...makeEditorView(),
          state: { doc: { resolve: vi.fn().mockImplementation(() => { throw new Error('bad'); }) } },
        },
        getPos: () => 99,
      }
    );
    expect(body.isInsideEnhancedTableFigureBody()).toBe(false);
  });

  it('opens, updates, and closes the image menu', () => {
    const menu = { close: vi.fn(), update: vi.fn() };
    const openMenu = vi.fn().mockReturnValue(menu);
    vi.mocked(getUiHost).mockReturnValue({ openMenu });
    const body = makeBody();
    const anchor = document.createElement('button');

    body._onMenuClick(anchor);
    expect(openMenu).toHaveBeenCalled();
    expect(body._menu).toBe(menu);

    body._onMenuClick(anchor);
    expect(menu.close).toHaveBeenCalled();
    expect(body._menu).toBeUndefined();

    vi.mocked(getUiHost).mockReturnValue(undefined);
    body._onMenuClick(anchor);
    expect(body._menu).toBeUndefined();
  });

  it('updates the inline menu only while active', () => {
    const menu = { close: vi.fn(), update: vi.fn() };
    const body = makeBody();
    body._menu = menu;

    body._renderInlineEditor();
    expect(menu.close).toHaveBeenCalled();

    body._menu = menu;
    document.body.appendChild(body.el);
    body.el.dataset.active = 'true';
    body._renderInlineEditor();
    expect(menu.update).toHaveBeenCalled();
  });

  it('builds menu items with sizing, crop, alignment, and clipboard states', () => {
    const plain = makeBody();
    resolveOriginal(plain);
    const plainItems = Object.fromEntries(
      plain._getMenuItems().map((item) => [item.id, item])
    );
    expect(plainItems['reset-image'].disabled).toBe(false);
    expect(plainItems['fit-to-width'].disabled).toBe(false);
    expect(plainItems['reset-crop'].disabled).toBe(true);
    expect(plainItems['paste-clipboard'].disabled).toBe(true);

    const transformed = makeBody({
      align: 'float-left',
      cropData: { width: 1, height: 1, left: 0, top: 0 },
    });
    const items = Object.fromEntries(
      transformed._getMenuItems().map((item) => [item.id, item])
    );
    expect(items['reset-image'].disabled).toBe(true);
    expect(items['size-fit'].disabled).toBe(true);
    expect(items['reset-crop'].disabled).toBe(false);
    expect(items['float-left'].disabled).toBe(true);
  });

  it('applies valid image sizes and ignores invalid input', () => {
    const body = makeBody({}, { getPos: () => 0 });
    const dispatch = body.props.editorView.dispatch;
    const focus = body.props.editorView.focus;

    body._applyImageSize(0, 100);
    body._applyImageSize(100, Number.NaN);
    expect(dispatch).not.toHaveBeenCalled();

    body._applyImageSize(20000, 10000);
    expect(focus).toHaveBeenCalled();
    expect(dispatch).toHaveBeenCalled();
    const attrs = body.props.editorView.state.tr.setNodeMarkup.mock.calls.at(-1)[2];
    expect(attrs.width).toBe(10000);
    expect(attrs.height).toBe(5000);
  });

  it('handles reset and fit-to-width commands', () => {
    const body = makeBody({ width: 100, height: 50 });
    const apply = vi.spyOn(body, '_applyImageSize');

    body._onResetImage();
    expect(apply).not.toHaveBeenCalled();

    resolveOriginal(body);
    body._onResetImage();
    expect(apply).toHaveBeenCalledWith(400, 200);

    body._onFitToWidth();
    expect(apply).toHaveBeenCalledWith(100, 50);
  });

  it('handles size-fit prompt guard clauses and successful results', async () => {
    const body = makeBody({ width: 100, height: 50 });
    resolveOriginal(body);
    body._onSizeFit();
    expect(getUiHost).toHaveBeenCalled();

    const promptImageSizeFit = vi.fn().mockResolvedValue({ width: 120, height: 60 });
    vi.mocked(getUiHost).mockReturnValue({ promptImageSizeFit });
    body._mounted = true;
    const apply = vi.spyOn(body, '_applyImageSize');

    body._onSizeFit();
    expect(promptImageSizeFit).toHaveBeenCalled();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(apply).toHaveBeenCalledWith(120, 60);
    expect(body._sizeEditorOpen).toBe(false);

    body._sizeEditorOpen = true;
    body._onSizeFit();
    expect(promptImageSizeFit).toHaveBeenCalledTimes(1);
  });

  it('handles crop prompt guard clauses and successful results', async () => {
    const noSrc = makeBody({ src: '' });
    noSrc._onCrop();
    expect(noSrc._cropEditorOpen).toBe(false);

    const body = makeBody({}, { getPos: () => 0 });
    vi.mocked(getUiHost).mockClear();
    body._cropEditorOpen = true;
    body._onCrop();
    expect(getUiHost).not.toHaveBeenCalled();

    body._cropEditorOpen = false;
    body._onCrop();
    expect(body._cropEditorOpen).toBe(false);

    const cropData = { width: 10, height: 10, left: 1, top: 1 };
    const promptImageCrop = vi.fn().mockResolvedValue(cropData);
    vi.mocked(getUiHost).mockReturnValue({ promptImageCrop });
    body._mounted = true;
    body._onCrop();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(promptImageCrop).toHaveBeenCalledWith({ src: 'https://example.com/image.png' });
    expect(body._cropEditorOpen).toBe(false);
    expect(body.props.editorView.dispatch).toHaveBeenCalled();
  });

  it('resolves a newly selected image only when mounted and current', async () => {
    vi.mocked(resolveImage).mockResolvedValue({
      src: 'https://example.com/image.png',
      complete: false,
      width: 0,
      height: 0,
    });
    const body = makeBody();

    await body._resolveOriginalSize();
    expect(resolveImage).not.toHaveBeenCalled();

    body._mounted = true;
    await body._resolveOriginalSize();
    expect(resolveImage).toHaveBeenCalled();
    expect(body._state.originalSize).toMatchObject({
      complete: false,
      width: 20,
      height: 20,
    });

    vi.mocked(resolveImage).mockClear();
    await body._resolveOriginalSize();
    expect(resolveImage).not.toHaveBeenCalled();

    body._mounted = false;
    body.props = makeProps({ src: 'https://example.com/next.png' });
    await body._resolveOriginalSize();
    expect(resolveImage).not.toHaveBeenCalled();
  });

  it('invokes update resolution only for changed sources and closes resources on destroy', () => {
    const menu = { close: vi.fn() };
    const resize = { close: vi.fn() };
    const handle = { close: vi.fn() };
    const body = makeBody();
    body._menu = menu;
    body._resizeBox = resize;
    body._handleUi = handle;
    body._bodyEl = body.el;

    body.update(body.props);
    expect(resolveImage).not.toHaveBeenCalled();

    body.destroy();
    expect(menu.close).toHaveBeenCalled();
    expect(resize.close).toHaveBeenCalled();
    expect(handle.close).toHaveBeenCalled();
    expect(unobserve).toHaveBeenCalledWith(body.el);
  });

  it('mounts the body observer and starts size resolution', () => {
    const body = makeBody();
    body.mounted();
    expect(observe).toHaveBeenCalledWith(body.el, body._onBodyResize);
    expect(body._mounted).toBe(true);
  });

  it('throttles resize-loop updates and preserves stable dimensions', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const body = makeBody();
    const initialWidth = body._state.maxSize.width;

    body._onBodyResize({ contentRect: { width: 500 } } as ResizeObserverEntry);
    expect(body._state.maxSize.width).toBe(100000);

    const widthAfterFirst = body._state.maxSize.width;
    body._onBodyResize({ contentRect: { width: widthAfterFirst } } as ResizeObserverEntry);
    expect(body._state.maxSize.width).toBe(widthAfterFirst);

    for (let index = 0; index < 7; index++) {
      body._onBodyResize({} as ResizeObserverEntry);
    }
    expect(warn).toHaveBeenCalledWith('[MultmediaPlugin] Resize loop detected (>5), skipping update');
    expect(initialWidth).toBe(100000);
  });
});

describe('ImageNodeView shell classes', () => {
  it('adds alignment classes to the node-view shell', () => {
    const shell = document.createElement('span');
    const context = {
      props: { node: { attrs: { align: 'float-right' } } },
    };

    ImageNodeView.prototype._updateDOM.call(context, shell);
    expect(shell.className).toBe('molm-ltt-image-view align-float-right');

    context.props.node.attrs.align = null;
    ImageNodeView.prototype._updateDOM.call(context, shell);
    expect(shell.className).toBe('molm-ltt-image-view');
  });
});
