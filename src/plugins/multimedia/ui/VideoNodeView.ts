/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import cx from 'classnames';
import { Node } from '@tiptap/pm/model';
import { Decoration } from '@tiptap/pm/view';
import { NodeSelection } from '@tiptap/pm/state';

import { Icon } from './Icon';
import { el, replaceChildren } from '../../../commands/ui/dom';
import { getEditorRuntime } from '../../../commands/runtimePlugin';
import { observe, unobserve } from './ResizeObserver';
import { resolveVideo } from './resolveVideo';
import type { VideoResult } from './resolveVideo';

import type { ResizeObserverEntry } from './ResizeObserver';
import { CustomNodeView } from './CustomNodeView';
import type { CustomNodeViewBody, NodeViewProps } from './CustomNodeView';
import type { VideoEditorState } from '../Types';
import { getUiHost } from '../../../licit/uiHost';
import type { UiHandle, UiMenuItem } from '../../../licit/uiHost';

const MIN_SIZE = 20;

const EMPTY_SRC =
  'data:image/gif;base64,' +
  'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/* This value must be synced with the margin defined at .ltt-image-view */
const IMAGE_MARGIN = 2;

const MAX_SIZE = 100000;
const IMAGE_PLACEHOLDER_SIZE = 24;

const DEFAULT_ORIGINAL_SIZE = {
  src: '',
  complete: false,
  height: 0,
  width: 0,
};

export type clipStyleType = {
  width?;
  height?;
  transform?;
};

export type videoStyleType = {
  display?: string;
  height?;
  left?;
  top?;
  width?;
  position?;
};

// Get the maxWidth that the image could be resized to.
function getMaxResizeWidth(el: HTMLElement): number {
  // Ideally, the image should bot be wider then its containing element.
  let node = el.parentElement;
  while (node && !node.offsetParent) {
    node = node.parentElement;
  }
  const offsetParent = node?.offsetParent;
  if (offsetParent instanceof HTMLElement && offsetParent.offsetWidth > 0) {
    const style = el.ownerDocument.defaultView.getComputedStyle(offsetParent);
    let width = offsetParent.clientWidth - IMAGE_MARGIN * 2;
    if (style.boxSizing === 'border-box') {
      const pl = Number.parseInt(style.paddingLeft, 10);
      const pr = Number.parseInt(style.paddingRight, 10);
      width -= pl + pr;
    }
    return Math.max(width, MIN_SIZE);
  }
  // Let the image resize freely.
  return MAX_SIZE;
}

type VideoState = {
  maxSize: {
    width: number;
    height: number;
    complete: boolean;
  };
  originalSize: {
    src: string;
    complete: boolean;
    height: number;
    width: number;
  };
};

function applyStyleObj(target: HTMLElement, style: videoStyleType | clipStyleType): void {
  target.removeAttribute('style');
  for (const [key, value] of Object.entries(style)) {
    if (value === undefined || value === null) {
      continue;
    }
    target.style.setProperty(
      key.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()),
      String(value)
    );
  }
}

/**
 * Plain-DOM body of the video node view (the old `React.PureComponent`).
 */
export class VideoViewBody implements CustomNodeViewBody {
  readonly el: HTMLElement;
  props: NodeViewProps;

  _id = crypto.randomUUID();
  _inlineEditor?: UiHandle | null;
  _mounted = false;
  _bodyEl: HTMLElement | null = null;
  _resizeBox: UiHandle | null = null;
  _resizeContainer: HTMLElement | null = null;

  _state: VideoState = {
    maxSize: {
      width: MAX_SIZE,
      height: MAX_SIZE,
      complete: false,
    },
    originalSize: DEFAULT_ORIGINAL_SIZE,
  };

  constructor(props: NodeViewProps) {
    this.props = props;
    this.el = document.createElement('span');
    this._render();
  }

  /**
   * componentDidMount equivalent — observes the body, resolves the video
   * size and opens the inline editor if needed.
   */
  mounted(): void {
    this._mounted = true;
    this._bodyEl = this.el;
    observe(this.el, this._onBodyResize);
    void this._resolveOriginalSize().catch(console.warn);
    this._renderInlineEditor();
  }

  /**
   * Applies a fresh props snapshot (componentDidUpdate equivalent).
   * @param nextProps - The next props.
   */
  update(nextProps: NodeViewProps): void {
    const prevProps = this.props;
    this.props = nextProps;
    this._render();

    const prevSrc = prevProps.node.attrs.src;
    const { node } = this.props;
    const { src } = node.attrs;
    if (prevSrc !== src) {
      // A new image is provided, resolve it.
      void this._resolveOriginalSize().catch(console.warn);
    }
    this._renderInlineEditor();
  }

  /**
   * componentWillUnmount equivalent — closes the inline editor and stops
   * observing the body.
   */
  destroy(): void {
    this._mounted = false;
    this._inlineEditor?.close(undefined);
    this._inlineEditor = null;
    if (this._bodyEl) {
      unobserve(this._bodyEl);
      this._bodyEl = null;
    }
    this._resizeBox?.close();
    this._resizeBox = null;
    this._resizeContainer = null;
  }

  private _setState(partial: Partial<VideoState>): void {
    this._state = { ...this._state, ...partial };
    this._render();
  }

  getScaleSize(): {
    width: number;
    height: number;
    scale: number;
    loading: boolean;
  } {
    const { originalSize, maxSize } = this._state;
    const { node } = this.props;
    const { attrs } = node;
    const { crop } = attrs;

    // It's only active when the image's fully loaded.
    const loading = originalSize === DEFAULT_ORIGINAL_SIZE;
    const aspectRatio = loading ? 1 : originalSize.width / originalSize.height;

    let { width, height } = attrs;

    if (loading) {
      width = width || IMAGE_PLACEHOLDER_SIZE;
      height = height || IMAGE_PLACEHOLDER_SIZE;
    }

    if (width && !height) {
      height = width / aspectRatio;
    } else if (height && !width) {
      width = height * aspectRatio;
    } else if (!width && !height) {
      width = originalSize.width;
      height = originalSize.height;
    }

    let scale = 1;
    if (width > maxSize.width && (!crop || crop.width > maxSize.width)) {
      // Scale image to fit its containing space.
      // If the image is not cropped.
      width = maxSize.width;
      height = width / aspectRatio;
      scale = maxSize.width / width;
    }
    return { width, height, scale, loading };
  }

  getClipStyle(
    width: number,
    height: number,
    scale: number,
    crop: { width: number; height: number; left: number; top: number },
    rotate: number,
    maxSize: {
      width: number;
      height: number;
      complete: boolean;
    }
  ): { clipStyle: clipStyleType; imageStyle: videoStyleType } {
    const imageStyle: videoStyleType = {
      display: 'inline-block',
      height: height + 'px',
      left: '0',
      top: '0',
      width: width + 'px',
      position: 'relative',
    };

    const clipStyle: clipStyleType = {};
    if (crop) {
      const cropped = { ...crop };
      if (scale !== 1) {
        scale = maxSize.width / cropped.width;
        cropped.width *= scale;
        cropped.height *= scale;
        cropped.left *= scale;
        cropped.top *= scale;
      }
      clipStyle.width = cropped.width + 'px';
      clipStyle.height = cropped.height + 'px';
      imageStyle.left = cropped.left + 'px';
      imageStyle.top = cropped.top + 'px';
    }

    if (rotate) {
      clipStyle.transform = `rotate(${rotate}rad)`;
    }

    return { clipStyle, imageStyle };
  }

  private _render(): void {
    const { originalSize, maxSize } = this._state;
    const { editorView, node, selected, focused } = this.props;
    const { readOnly } = editorView;
    const { attrs } = node;
    const { align, crop, rotate } = attrs;

    const { width, height, scale, loading } = this.getScaleSize();

    // It's only active when the image's fully loaded.
    const active = !loading && focused && !readOnly && originalSize.complete;
    const src = originalSize.complete ? originalSize.src : EMPTY_SRC;
    const error = !loading && !originalSize.complete;

    const className = cx('molm-ltt-image-view-body', {
      active,
      error,
      focused,
      loading,
      selected,
    });

    const { clipStyle, imageStyle } = this.getClipStyle(
      width,
      height,
      scale,
      crop,
      rotate,
      maxSize
    );

    const errorView = error ? Icon.get('error') : null;
    const errorTitle = error
      ? `Unable to load image from ${attrs.src || ''}`
      : null;

    const root = this.el;
    root.className = className;
    if (active) {
      root.dataset.active = 'true';
    } else {
      delete root.dataset.active;
    }
    root.dataset.originalSrc = String(attrs.src);
    root.id = this._id;
    if (errorTitle) {
      root.title = errorTitle;
    } else {
      root.removeAttribute('title');
    }

    const imgAttrs: Record<string, unknown> = {
      class: 'molm-ltt-image-view-body-img',
      height: String(height),
      id: `${this._id}-img`,
      src,
      style: { border: 'none' },
      title: `image-${this._id}`,
      width: String(width),
    };
    if (align) {
      imgAttrs['data-align'] = String(align);
    }
    const iframeEl = el('iframe', imgAttrs);

    const imageSpan = el('span', null, iframeEl, errorView);
    applyStyleObj(imageSpan, imageStyle);
    const clipSpan = el(
      'span',
      { class: 'molm-ltt-image-view-body-img-clip' },
      imageSpan
    );
    applyStyleObj(clipSpan, clipStyle);

    const children: Array<HTMLElement> = [clipSpan];

    if (active && !crop && !rotate) {
      children.push(this._getResizeContainer());
    } else {
      this._detachResizeBox();
    }

    replaceChildren(root, children);

    if (active && !crop && !rotate) {
      this._attachResizeBox(width, height);
    }
  }

  private _getResizeContainer(): HTMLElement {
    if (!this._resizeContainer) {
      this._resizeContainer = document.createElement('span');
      this._resizeContainer.className = 'molm-video-resize-slot';
    }
    return this._resizeContainer;
  }

  /**
   * Asks the host to render the resize box over the node view's container
   * slot. No-op when no host UI is registered.
   * @param width - Current video width in px.
   * @param height - Current video height in px.
   */
  private _attachResizeBox(width: number, height: number): void {
    if (!this._resizeContainer) {
      return;
    }
    const ui = getUiHost(this.props.editorView.state);
    if (!ui?.attachResizeBox) {
      return;
    }
    const request = {
      container: this._resizeContainer,
      width,
      height,
      minWidth: MIN_SIZE,
      minHeight: MIN_SIZE,
      onResize: (size: { width: number; height: number }) =>
        this._onResizeEnd(size.width, size.height),
      onClose: () => {
        this._resizeBox = null;
      },
    };
    if (!this._resizeBox) {
      this._resizeBox = ui.attachResizeBox(request) ?? null;
    } else {
      this._resizeBox.update?.(request);
    }
  }

  private _detachResizeBox(): void {
    this._resizeBox?.close();
    this._resizeBox = null;
  }

  /**
   * Align entries for the host-rendered inline editor menu.
   * @returns The align menu items.
   */
  _getAlignItems(): UiMenuItem[] {
    const { align } = this.props.node.attrs;
    return [
      {
        id: 'align-left',
        label: 'Left Align',
        icon: 'alignLeft',
        disabled: 'left' === align,
        onClick: () => this._onChange({ align: 'left' }),
      },
      {
        id: 'align-center',
        label: 'Center Align',
        icon: 'alignCenter',
        disabled: 'center' === align,
        onClick: () => this._onChange({ align: 'center' }),
      },
      {
        id: 'align-right',
        label: 'Right Align',
        icon: 'alignRight',
        disabled: 'right' === align,
        onClick: () => this._onChange({ align: 'right' }),
      },
    ];
  }

  _renderInlineEditor(): void {
    const el = document.getElementById(this._id);
    if (el?.dataset.active !== 'true') {
      this._inlineEditor?.close(undefined);
      this._inlineEditor = null;
      return;
    }

    if (this._inlineEditor) {
      this._inlineEditor.update?.({ items: this._getAlignItems() });
      return;
    }

    this._inlineEditor =
      getUiHost(this.props.editorView.state)?.openMenu?.({
        anchor: el,
        items: this._getAlignItems(),
        onClose: () => {
          this._inlineEditor = null;
        },
      }) ?? null;
  }

  _resolveOriginalSize = async (): Promise<void> => {
    let src;
    if (!this._mounted) {
      // unmounted;
      return;
    }

    this._setState({ originalSize: DEFAULT_ORIGINAL_SIZE });
    const isRevokeNeeded = false;
    let originalSize: VideoResult;
    if (isRevokeNeeded) {
      URL.revokeObjectURL(this.props.node.attrs.src);
      const id = (this.props.node.attrs as VideoEditorState).id;
      src = (this.props.node.attrs as VideoEditorState).src;
      if (id !== '') {
        src =
          (await getEditorRuntime(this.props.editorView.state)?.getVideoSrc(
            id
          )) ?? src;
      }
      const props = this.props.node.attrs as VideoEditorState;
      props.src = src;
      originalSize = await resolveVideo(props);
    } else {
      src = (this.props.node.attrs as VideoEditorState).src;
      originalSize = await resolveVideo(
        this.props.node.attrs as VideoEditorState
      );
    }
    if (!this._mounted) {
      // unmounted;
      return;
    }
    if (this.props.node.attrs.src !== src) {
      // src had changed.
      return;
    }
    if (!originalSize.complete) {
      originalSize.width = MIN_SIZE;
      originalSize.height = MIN_SIZE;
    }
    this._setState({ originalSize });
  };

  _onResizeEnd = (width: number, height: number): void => {
    const { getPos, node, editorView } = this.props;
    const pos = getPos();
    const attrs = {
      ...node.attrs,
      crop: null,
      width,
      height,
    };

    let tr = editorView.state.tr;
    const { selection } = editorView.state;
    tr = tr.setNodeMarkup(pos, null, attrs);
    // Upgrade outdated packages.
    // reset selection to original using the latest doc.
    const origSelection = NodeSelection.create(tr.doc, selection.from);
    tr = tr.setSelection(origSelection);
    editorView.dispatch(tr);
  };

  _onChange = (value?: { align?: string }): void => {
    if (!this._mounted) {
      return;
    }

    const align = value ? value.align : null;
    const { getPos, node, editorView } = this.props;
    const pos = getPos();
    const attrs = {
      ...node.attrs,
      align,
    };

    let tr = editorView.state.tr;
    const { selection } = editorView.state;
    tr = tr.setNodeMarkup(pos, null, attrs);
    // Upgrade outdated packages.
    // reset selection to original using the latest doc.
    const origSelection = NodeSelection.create(tr.doc, selection.from);
    tr = tr.setSelection(origSelection);
    editorView.dispatch(tr);
  };

  _onBodyResize = (_info: ResizeObserverEntry): void => {
    const width = this._bodyEl
      ? getMaxResizeWidth(this._bodyEl)
      : MAX_SIZE;

    this._setState({
      maxSize: {
        width,
        height: MAX_SIZE,
        complete: !!this._bodyEl,
      },
    });
  };
}

export class VideoNodeView extends CustomNodeView {
  // @override
  createDOMElement(): HTMLElement {
    const el = document.createElement('span');
    el.className = 'molm-ltt-image-view';
    this._updateDOM(el);
    return el;
  }

  // @override
  update(node: Node, decorations: Array<Decoration>): boolean {
    super.update(node, decorations);
    this._updateDOM(this.dom);
    return true;
  }

  // @override
  createViewBody(props: NodeViewProps): CustomNodeViewBody {
    return new VideoViewBody(props);
  }

  _updateDOM(el: HTMLElement): void {
    const { align } = this.props.node.attrs;
    let className = 'molm-ltt-image-view';
    if (align) {
      className += ' align-' + align;
    }
    el.className = className;
  }
}
