/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import type { Node } from '@tiptap/pm/model';
import { VideoNodeView, VideoViewBody } from './VideoNodeView';
import type { NodeViewProps } from './CustomNodeView';
import { getUiHost } from '../../../licit/uiHost';
import { resolveVideo } from './resolveVideo';
import { observe, unobserve } from './ResizeObserver';

vi.mock('../../../licit/uiHost', () => ({
  getUiHost: vi.fn(),
}));

vi.mock('./resolveVideo', () => ({
  resolveVideo: vi.fn(),
}));

vi.mock('./ResizeObserver', () => ({
  observe: vi.fn(),
  unobserve: vi.fn(),
}));

function makeProps(
  attrs: Record<string, unknown> = {},
  overrides: Record<string, unknown> = {}
): NodeViewProps {
  const node = {
    attrs: {
      src: 'https://example.com/video.mp4',
      ...attrs,
    },
  } as Node;
  const editorView = {
    readOnly: false,
    state: {},
  };
  return {
    decorations: [],
    dom: document.createElement('span'),
    editorView,
    focused: false,
    getPos: () => 0,
    node,
    selected: false,
    ...overrides,
  } as NodeViewProps;
}

function makeBody(
  attrs: Record<string, unknown> = {},
  overrides: Record<string, unknown> = {}
): VideoViewBody {
  return new VideoViewBody(makeProps(attrs, overrides));
}

function loadOriginal(
  body: VideoViewBody,
  overrides: Record<string, unknown> = {}
): void {
  body._state = {
    ...body._state,
    originalSize: {
      src: 'https://example.com/video.mp4',
      complete: true,
      width: 400,
      height: 200,
      ...overrides,
    },
  };
}

describe('VideoViewBody sizing and rendering', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getUiHost).mockReturnValue(undefined);
    document.body.innerHTML = '';
  });

  it('uses placeholder dimensions while the original video is loading', () => {
    expect(makeBody().getScaleSize()).toMatchObject({
      width: 24,
      height: 24,
      loading: true,
    });
    expect(makeBody({ width: 100 }).getScaleSize().width).toBe(100);
    expect(makeBody({ height: 80 }).getScaleSize().height).toBe(80);
  });

  it('derives missing dimensions from the loaded aspect ratio', () => {
    const widthOnly = makeBody({ width: 200 });
    loadOriginal(widthOnly);
    expect(widthOnly.getScaleSize()).toMatchObject({
      width: 200,
      height: 100,
      loading: false,
    });

    const heightOnly = makeBody({ height: 50 });
    loadOriginal(heightOnly);
    expect(heightOnly.getScaleSize()).toMatchObject({
      width: 100,
      height: 50,
    });

    const implicit = makeBody();
    loadOriginal(implicit);
    expect(implicit.getScaleSize()).toMatchObject({
      width: 400,
      height: 200,
    });
  });

  it('scales oversized videos and cropped rectangles to the available width', () => {
    const body = makeBody({ width: 800, height: 400 });
    loadOriginal(body);
    body._state.maxSize = { width: 300, height: 100000, complete: true };

    expect(body.getScaleSize()).toMatchObject({ width: 300, height: 150 });

    const crop = { width: 600, height: 300, left: 20, top: 10 };
    const result = body.getClipStyle(800, 400, 0.5, crop, 0, body._state.maxSize);
    expect(result.clipStyle).toEqual({ width: '300px', height: '150px' });
    expect(result.imageStyle.left).toBe('10px');
    expect(result.imageStyle.top).toBe('5px');
  });

  it('adds crop and rotation styles without scaling a normal-size crop', () => {
    const body = makeBody();
    const crop = { width: 100, height: 50, left: 7, top: 3 };
    const result = body.getClipStyle(
      200,
      100,
      1,
      crop,
      1.25,
      body._state.maxSize
    );

    expect(result.clipStyle).toEqual({
      width: '100px',
      height: '50px',
      transform: 'rotate(1.25rad)',
    });
    expect(result.imageStyle.left).toBe('7px');
  });

  it('renders loading, error, active, alignment, and resize states', () => {
    const attachResizeBox = vi.fn().mockReturnValue({ update: vi.fn(), close: vi.fn() });
    vi.mocked(getUiHost).mockReturnValue({ attachResizeBox });
    const body = makeBody(
      { align: 'center' },
      { focused: true, selected: true }
    );
    const render = (): void =>
      (body as unknown as { _render(): void })._render();

    expect(body.el.className).toContain('loading');
    expect(body.el.dataset.active).toBeUndefined();

    loadOriginal(body, { complete: false });
    render();
    expect(body.el.className).toContain('error');
    expect(body.el.title).toContain('Unable to load image');

    loadOriginal(body);
    render();
    expect(body.el.dataset.active).toBe('true');
    expect(body.el.querySelector('iframe')?.dataset.align).toBe('center');
    expect(attachResizeBox).toHaveBeenCalled();
    expect(body.el.querySelector('.molm-video-resize-slot')).not.toBeNull();

    body.props = makeProps({ align: 'center', rotate: 1 }, { focused: true });
    render();
    expect(body.el.querySelector('.molm-video-resize-slot')).toBeNull();
  });

  it('updates an existing resize box and detaches it when inactive', () => {
    const handle = { update: vi.fn(), close: vi.fn() };
    vi.mocked(getUiHost).mockReturnValue({ attachResizeBox: vi.fn().mockReturnValue(handle) });
    const body = makeBody({}, { focused: true });
    loadOriginal(body);
    const render = (): void =>
      (body as unknown as { _render(): void })._render();

    render();
    render();
    expect(handle.update).toHaveBeenCalled();

    body.props = makeProps({}, { focused: false });
    render();
    expect(handle.close).toHaveBeenCalled();
  });

  it('re-resolves the original video only when the src prop changes', () => {
    vi.mocked(resolveVideo).mockResolvedValue({
      src: 'https://example.com/new.mp4',
      complete: true,
      width: 10,
      height: 10,
    });
    const body = makeBody();
    body._mounted = true;
    const firstProps = body.props;

    body.update(firstProps);
    expect(resolveVideo).not.toHaveBeenCalled();

    body.update(
      makeProps({ src: 'https://example.com/new.mp4' }, { editorView: firstProps.editorView })
    );
    expect(resolveVideo).toHaveBeenCalled();
  });

  it('opens, updates, and closes the host-rendered inline alignment editor', () => {
    const handle = { update: vi.fn(), close: vi.fn() };
    const openMenu = vi.fn().mockReturnValue(handle);
    vi.mocked(getUiHost).mockReturnValue({ openMenu });
    const body = makeBody({}, { focused: true });
    document.body.appendChild(body.el);
    loadOriginal(body);
    (body as unknown as { _render(): void })._render();

    body._renderInlineEditor();
    expect(openMenu).toHaveBeenCalled();
    body._renderInlineEditor();
    expect(handle.update).toHaveBeenCalled();

    delete body.el.dataset.active;
    body._renderInlineEditor();
    expect(handle.close).toHaveBeenCalled();
    expect(body._inlineEditor).toBeNull();
  });

  it('builds alignment menu items with the active alignment disabled', () => {
    expect(makeBody({ align: 'left' })._getAlignItems().map((item) => item.disabled)).toEqual([
      true,
      false,
      false,
    ]);
    expect(makeBody({ align: 'center' })._getAlignItems().map((item) => item.disabled)).toEqual([
      false,
      true,
      false,
    ]);
    expect(makeBody({ align: 'right' })._getAlignItems().map((item) => item.disabled)).toEqual([
      false,
      false,
      true,
    ]);
  });

  it('handles resize-observer callbacks before and after the body element is known', () => {
    const body = makeBody();
    body._onBodyResize({} as never);
    expect(body._state.maxSize.width).toBe(100000);
    expect(body._state.maxSize.complete).toBe(false);

    body._bodyEl = document.createElement('span');
    body._onBodyResize({} as never);
    expect(body._state.maxSize.complete).toBe(true);
  });

  it('resolves original dimensions and handles incomplete or stale resolutions', async () => {
    vi.mocked(resolveVideo).mockResolvedValue({
      src: 'https://example.com/video.mp4',
      complete: false,
      width: 0,
      height: 0,
    });
    const body = makeBody();

    await body._resolveOriginalSize();
    expect(resolveVideo).not.toHaveBeenCalled();

    body._mounted = true;
    await body._resolveOriginalSize();
    expect(resolveVideo).toHaveBeenCalled();
    expect(body._state.originalSize).toMatchObject({
      complete: false,
      width: 20,
      height: 20,
    });

    body.props = makeProps({ src: 'https://example.com/changed.mp4' });
    await body._resolveOriginalSize();
    expect(body._state.originalSize.width).toBe(20);
  });

  it('closes host surfaces and unobserves the element on destroy', () => {
    const inlineEditor = { close: vi.fn() };
    const resizeBox = { close: vi.fn() };
    const body = makeBody();
    body._inlineEditor = inlineEditor;
    body._resizeBox = resizeBox;
    body._bodyEl = body.el;

    body.destroy();

    expect(inlineEditor.close).toHaveBeenCalled();
    expect(resizeBox.close).toHaveBeenCalled();
    expect(unobserve).toHaveBeenCalledWith(body.el);
  });

  it('observes the element when mounted', () => {
    const body = makeBody();
    body.mounted();
    expect(observe).toHaveBeenCalledWith(body.el, body._onBodyResize);
    expect(body._mounted).toBe(true);
  });
});

describe('VideoNodeView DOM classes', () => {
  it('adds alignment classes to the node-view shell', () => {
    const prototype = VideoNodeView.prototype;
    const shell = document.createElement('span');
    const context = {
      props: { node: { attrs: { align: 'right' } } },
    };

    prototype._updateDOM.call(context, shell);
    expect(shell.className).toBe('molm-ltt-image-view align-right');

    context.props.node.attrs.align = null;
    prototype._updateDOM.call(context, shell);
    expect(shell.className).toBe('molm-ltt-image-view');
  });
});
