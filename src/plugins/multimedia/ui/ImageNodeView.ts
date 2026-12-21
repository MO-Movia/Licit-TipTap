/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import cx from 'classnames';
import { Node } from '@tiptap/pm/model';
import { Decoration } from '@tiptap/pm/view';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import { CustomNodeView } from './CustomNodeView';
import type { CustomNodeViewBody, NodeViewProps } from './CustomNodeView';
import { Icon } from './Icon';
import { el, replaceChildren } from '../../../commands/ui/dom';
import { getEditorRuntime } from '../../../commands/runtimePlugin';
import { resolveImage } from './resolveImage';
import { uuid } from './uuid';

import type { CropDataPropValue, EditorRuntime } from '../Types';

import type { ResizeObserverEntry } from './ResizeObserver';
import { observe, unobserve } from './ResizeObserver';
import { FP_WIDTH } from '../Constants';
import { getUiHost } from '../../../licit/uiHost';
import type { UiHandle, UiMenuItem } from '../../../licit/uiHost';

const MIN_SIZE = 20;
const MAX_RESIZE_SIZE = 10000;

const EMPTY_SRC =
  'data:image/gif;base64,' +
  'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/* This value must be synced with the margin defined at .ltt-image-view */
const IMAGE_MARGIN = 2;

export const MAX_IMAGE_LAYOUT_SIZE = 100000;
const MAX_SIZE = MAX_IMAGE_LAYOUT_SIZE;
const IMAGE_PLACEHOLDER_SIZE = 24;
const ENHANCED_TABLE_FIGURE = 'enhanced_table_figure';
const ENHANCED_TABLE_FIGURE_BODY = 'enhanced_table_figure_body';

const EIC_PARAGRAPH_LAYOUT_ATTRS = [
  'indent',
  'lineSpacing',
  'marginBottom',
  'marginLeft',
  'marginRight',
  'marginTop',
  'paddingBottom',
  'paddingTop',
] as const;

const DEFAULT_ORIGINAL_SIZE = {
  src: '',
  complete: false,
  height: 0,
  width: 0,
};

type MaxSize = {
  width: number;
  height: number;
  complete?: boolean;
};

type OriginalSize = MaxSize & {
  src: string;
};

type ImageState = {
  maxSize: MaxSize;
  originalSize: OriginalSize;
  originalSizeSource: string;
};

type DomStyle = Partial<CSSStyleDeclaration>;

type ImageRenderStyles = {
  clipStyle: DomStyle;
  imageStyle: DomStyle;
  pStyle: DomStyle;
  renderWidth: number | string;
};

// Get the maxWidth that the image could be resized to.
export function getMaxResizeWidth(
  el: HTMLElement,
  useNaturalWrapperMargins = false
): number {
  const wrapper = el.parentElement;
  const inlineMargin = wrapper?.style.getPropertyValue('margin') || '';
  const inlineMarginPriority =
    wrapper?.style.getPropertyPriority('margin') || '';

  // fitToParent temporarily removes the wrapper margin. A numeric Fit to
  // width clears fitToParent, so measure the natural margins that will return.
  if (useNaturalWrapperMargins) {
    wrapper?.style.removeProperty('margin');
  }

  try {
    // Ideally, the image should not be wider than its containing element.
    let node = wrapper;
    while (node && !node.offsetParent) {
      node = node.parentElement;
    }
    const offsetParent = node?.offsetParent as HTMLElement | null;
    if ((offsetParent?.offsetWidth || 0) > 0) {
      const style = el.ownerDocument.defaultView.getComputedStyle(offsetParent);
      const wrapperStyle = wrapper
        ? el.ownerDocument.defaultView.getComputedStyle(wrapper)
        : null;
      const ml = wrapperStyle
        ? Number.parseFloat(wrapperStyle.marginLeft) || 0
        : IMAGE_MARGIN;
      const mr = wrapperStyle
        ? Number.parseFloat(wrapperStyle.marginRight) || 0
        : IMAGE_MARGIN;
      let width = offsetParent.clientWidth - ml - mr;
      const pl = Number.parseFloat(style.paddingLeft) || 0;
      const pr = Number.parseFloat(style.paddingRight) || 0;
      width -= pl + pr;
      return Math.max(width, MIN_SIZE);
    }
    // Let the image resize freely.
    return MAX_SIZE;
  } finally {
    if (useNaturalWrapperMargins && wrapper) {
      if (inlineMargin) {
        wrapper.style.setProperty(
          'margin',
          inlineMargin,
          inlineMarginPriority
        );
      } else {
        wrapper.style.removeProperty('margin');
      }
    }
  }
}

function resolveURL(
  runtime: EditorRuntime,
  src: string,
  dom: Element
): Promise<string> {
  if (!runtime) {
    return Promise.resolve(src);
  }
  const { canProxyImageSrc, getProxyImageSrc } = runtime;
  if (src && getProxyImageSrc && canProxyImageSrc?.(src)) {
    return globalThis.IntersectionObserver
      ? lazyResolved(src, getProxyImageSrc, dom)
      : getProxyImageSrc(src).catch(() => src);
  }
  return Promise.resolve(src);
}

async function lazyResolved(
  src: string,
  getData: (src: string) => Promise<string>,
  dom: Element
): Promise<string> {
  return new Promise((resolve) => {
    let loading = false;
    const obs = new IntersectionObserver(
      (entities) => {
        if (loading || !entities?.some?.((e) => e?.isIntersecting)) {
          return;
        }
        loading = true;
        getData?.(src)
          ?.then(resolve)
          // retry on next trigger if failed
          ?.catch(() => (loading = false));
      },
      {
        threshold: 0.1,
      }
    );
    obs.observe(dom);
  });
}

function applyStyle(target: HTMLElement, style: DomStyle): void {
  target.removeAttribute('style');
  for (const [key, value] of Object.entries(style)) {
    if (typeof value !== 'string') {
      continue;
    }
    target.style.setProperty(
      key.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()),
      value
    );
  }
}

/**
 * Plain-DOM body of the image node view (the old `React.PureComponent`).
 */
export class ImageViewBody implements CustomNodeViewBody {
  readonly el: HTMLElement;
  props: NodeViewProps;

  _id = uuid();
  _cropEditorOpen = false;
  _sizeEditorOpen = false;
  _menu?: UiHandle;
  _handleUi?: UiHandle | null;
  _handleContainer: HTMLElement | null = null;
  _resizeBox: UiHandle | null = null;
  _resizeContainer: HTMLElement | null = null;
  _mounted = false;
  _resizeLoopCount = 0;
  _lastResizeTime = 0;
  _bodyEl: HTMLElement | null = null;

  _state: ImageState = {
    maxSize: {
      width: MAX_SIZE,
      height: MAX_SIZE,
      complete: false,
    },
    originalSize: DEFAULT_ORIGINAL_SIZE,
    originalSizeSource: '',
  };

  constructor(props: NodeViewProps) {
    this.props = props;
    this.el = document.createElement('span');
    this._render();
  }

  /**
   * componentDidMount equivalent — starts observing the body element and
   * kicks off original-size resolution.
   */
  mounted(): void {
    this._mounted = true;
    this._bodyEl = this.el;
    observe(this.el, this._onBodyResize);
    void this._resolveOriginalSize().catch(console.warn);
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

    this._checkInlineEditorTransition(prevProps, this._state);
  }

  /**
   * componentWillUnmount equivalent — closes popups and stops observing.
   */
  destroy(): void {
    this._mounted = false;
    this._cropEditorOpen = false;
    this._sizeEditorOpen = false;
    this._menu?.close(undefined);
    this._menu = undefined;
    if (this._bodyEl) {
      unobserve(this._bodyEl);
      this._bodyEl = null;
    }
    this._resizeBox?.close();
    this._resizeBox = null;
    this._resizeContainer = null;
    this._handleUi?.close();
    this._handleUi = null;
    this._handleContainer = null;
  }

  private _setState(partial: Partial<ImageState>): void {
    const prevState = this._state;
    this._state = { ...this._state, ...partial };
    this._render();
    this._checkInlineEditorTransition(this.props, prevState);
  }

  private _checkInlineEditorTransition(
    prevProps: NodeViewProps,
    prevState: ImageState
  ): void {
    const prevActive =
      prevProps.selected && prevProps.focused && !prevProps.editorView.readOnly;
    const currentActive =
      this.props.selected &&
      this.props.focused &&
      !this.props.editorView.readOnly;
    const completionChanged =
      prevState?.originalSize?.complete !== this._state.originalSize?.complete;
    const resolvedSourceChanged =
      prevState?.originalSizeSource !== this._state.originalSizeSource;

    if (
      prevActive !== currentActive ||
      ((completionChanged || resolvedSourceChanged) && currentActive)
    ) {
      this._renderInlineEditor();
    }
  }

  private _render(): void {
    const { originalSize, maxSize } = this._state;
    const { editorView, node, selected, focused } = this.props;
    const { readOnly } = editorView;
    const shouldShowMenuButton =
      !readOnly && !this.isInsideEnhancedTableFigureBody();
    const { attrs } = node;
    const { align, crop, rotate } = attrs;

    const retVal = this.assignVal(originalSize, focused, readOnly, attrs.src);
    const loading = retVal.loading;
    const active = retVal.active;
    const src = retVal.src;
    const aspectRatio = retVal.aspectRatio;
    const error = retVal.error;

    // maxSize is populated by observing the image itself, so it can lag behind
    // when the editor's available width changes. Read the current containing
    // width for this render so actions such as Fit to width are not immediately
    // clamped back to the previous image width.
    const measuredMaxWidth = this._bodyEl
      ? getMaxResizeWidth(this._bodyEl)
      : 0;
    const renderMaxSize =
      Number.isFinite(measuredMaxWidth) &&
      measuredMaxWidth > 0 &&
      measuredMaxWidth < MAX_SIZE
        ? {
            ...maxSize,
            width: Math.floor(
              Math.max(
                MIN_SIZE,
                Math.min(measuredMaxWidth, MAX_RESIZE_SIZE)
              )
            ),
          }
        : maxSize;

    let { width, height } = attrs;
    const dimensions = this.calcWidthAndHeight(
      width,
      height,
      aspectRatio,
      originalSize
    );
    width = dimensions.width;
    height = dimensions.height;
    let scale = 1;
    if (
      width > renderMaxSize.width &&
      (!crop || crop.width > renderMaxSize.width)
    ) {
      // Scale image to fit its containing space.
      // If the image is not cropped.
      scale = renderMaxSize.width / width;
      width = renderMaxSize.width;
      height *= scale;
    }

    const className = cx('molm-ltt-image-view-body', {
      active,
      error,
      focused,
      'has-hover-handle': shouldShowMenuButton,
      loading,
      selected,
    });

    const fitToParent = this.props.node.attrs['fitToParent'];

    const { clipStyle, imageStyle, pStyle, renderWidth } =
      this.getImageRenderStyles({
        crop,
        cropData: attrs.cropData,
        fitToParent,
        height,
        loading,
        maxSize: renderMaxSize,
        rotate,
        scale,
        width,
      });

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
    applyStyle(root, pStyle);
    if (errorTitle) {
      root.title = errorTitle;
    } else {
      root.removeAttribute('title');
    }

    const imgStyle: DomStyle = {};
    if (attrs.cropData) {
      imgStyle.position = 'absolute';
      imgStyle.top = `-${attrs.cropData.top}px`;
      imgStyle.left = `-${attrs.cropData.left}px`;
    }
    const imgAttrs: Record<string, unknown> = {
      alt: '',
      class: 'molm-ltt-image-view-body-img',
      height: String(height),
      src,
      style: imgStyle,
      width: String(renderWidth),
    };
    if (align) {
      imgAttrs['data-align'] = String(align);
    }
    const imgEl = el('img', imgAttrs);

    const clipSpan = el(
      'span',
      { class: 'molm-ltt-image-view-body-img-clip', style: clipStyle },
      el('span', { id: this._id, style: imageStyle }, imgEl, errorView)
    );

    const children: Array<HTMLElement> = [clipSpan];

    if (shouldShowMenuButton) {
      children.push(this._getHandleContainer());
    } else {
      this._detachHandle();
    }

    if (this.isUnaltered(active, attrs.cropData, rotate)) {
      children.push(this._getResizeContainer());
    } else {
      this._detachResizeBox();
    }

    replaceChildren(root, children);

    if (shouldShowMenuButton) {
      this._attachHandle();
    }

    if (this.isUnaltered(active, attrs.cropData, rotate)) {
      this._attachResizeBox(width, height);
    }
  }

  private _getHandleContainer(): HTMLElement {
    if (!this._handleContainer) {
      this._handleContainer = document.createElement('span');
      this._handleContainer.className = 'molm-block-control-handle-slot';
    }
    return this._handleContainer;
  }

  private _getResizeContainer(): HTMLElement {
    if (!this._resizeContainer) {
      this._resizeContainer = document.createElement('span');
      this._resizeContainer.className = 'molm-image-resize-slot';
    }
    return this._resizeContainer;
  }

  /**
   * Asks the host to render the block-control trigger button into the
   * node view's container slot. No-op when no host UI is registered.
   */
  private _attachHandle(): void {
    if (this._handleUi || !this._handleContainer) {
      return;
    }
    this._handleUi =
      getUiHost(this.props.editorView.state)?.attachNodeHandle?.({
        container: this._handleContainer,
        label: 'Image options',
        icon: 'blockControl',
        onTrigger: this._onMenuClick,
      }) ?? null;
  }

  private _detachHandle(): void {
    this._handleUi?.close();
    this._handleUi = null;
  }

  /**
   * Asks the host to render the resize box over the node view's container
   * slot. No-op when no host UI is registered.
   * @param width - Current image width in px.
   * @param height - Current image height in px.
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

  isInsideEnhancedTableFigureBody(): boolean {
    const { dom, editorView, getPos } = this.props;

    try {
      const pos = getPos?.();
      if (Number.isFinite(pos)) {
        const resolvedPos = editorView.state.doc.resolve(pos);
        for (let depth = resolvedPos.depth; depth >= 0; depth--) {
          const nodeName = resolvedPos.node(depth).type.name;
          if (
            nodeName === ENHANCED_TABLE_FIGURE ||
            nodeName === ENHANCED_TABLE_FIGURE_BODY
          ) {
            return true;
          }
        }
      }
    } catch {
      // Fall through to the DOM check below.
    }

    return (
      dom instanceof Element &&
      !!dom.closest(
        "[data-type='enhanced-table-figure'], [data-type='enhanced-table-figure-body'], .enhanced-table-figure, .enhanced-table-figure-body"
      )
    );
  }

  assignVal(
    originalSize: OriginalSize,
    focused: boolean,
    readOnly: boolean,
    currentSrc = ''
  ): {
    loading: boolean;
    active: boolean;
    src: string;
    aspectRatio: number;
    error: boolean;
  } {
    // Keep the image and its controls available while dimensions resolve.
    const loading = false;
    const active = focused && !readOnly;
    const src = currentSrc || '';
    const aspectRatio = originalSize.height
      ? originalSize.width / originalSize.height
      : 1;
    const error = false;
    return { loading, active, src, aspectRatio, error };
  }

  isUnaltered(active: boolean, crop: null, rotate: null): boolean {
    return active && !crop && !rotate;
  }

  calcWidthAndHeight(
    width: number,
    height: number,
    aspectRatio: number,
    originalSize: OriginalSize
  ): { width: number; height: number } {
    if (width && !height) {
      height = width / aspectRatio;
    } else if (height && !width) {
      width = height * aspectRatio;
    } else if (!width && !height) {
      width = originalSize.width || IMAGE_PLACEHOLDER_SIZE;
      height = originalSize.height || IMAGE_PLACEHOLDER_SIZE;
    }
    return { width, height };
  }

  getImageRenderStyles({
    crop,
    cropData,
    fitToParent,
    height,
    loading,
    maxSize,
    rotate,
    scale,
    width,
  }: {
    crop: CropDataPropValue | null | undefined;
    cropData: CropDataPropValue | null | undefined;
    fitToParent: boolean;
    height: number;
    loading: boolean;
    maxSize: MaxSize;
    rotate: number | null | undefined;
    scale: number;
    width: number;
  }): ImageRenderStyles {
    const imageStyle: DomStyle = {
      backgroundImage: loading ? EMPTY_SRC : undefined,
      backgroundSize: 'cover',
      display: 'inline-block',
      height: height + 'px',
      left: '0',
      top: '0',
      width: width + 'px',
      position: 'relative',
    };
    const clipStyle: DomStyle = {};
    const pStyle: DomStyle = {};
    let renderWidth: number | string = width;

    if (cropData) {
      clipStyle.width = `${cropData.width}px`;
      clipStyle.height = `${cropData.height}px`;
      clipStyle.overflow = 'hidden';
      clipStyle.position = 'relative';
      clipStyle.display = 'inline-block';
    } else if (crop) {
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

    if (fitToParent) {
      renderWidth = FP_WIDTH;
      clipStyle.width = FP_WIDTH;
      imageStyle.width = FP_WIDTH;
      pStyle.width = FP_WIDTH;
      pStyle.height = height + 'px';
      clipStyle.padding = '0';
      clipStyle.margin = '0';
      imageStyle.padding = '0';
      imageStyle.margin = '0';
      pStyle.padding = '0';
      pStyle.margin = '0';
    }

    return { clipStyle, imageStyle, pStyle, renderWidth };
  }

  _renderInlineEditor(): void {
    const el = document.getElementById(this._id);
    if (el?.dataset.active !== 'true') {
      this._closeMenu();
      return;
    }

    this._menu?.update?.({
      items: this._getMenuItems(),
    });
  }

  _resolveOriginalSize = async (): Promise<void> => {
    if (!this._mounted) {
      // unmounted;
      return;
    }

    const src = this.props.node.attrs.src;
    if (src === this._state.originalSizeSource) {
      return; // already resolved
    }
    if (this._state.originalSizeSource) {
      // Keep the last dimensions for rendering while preventing Reset from
      // applying dimensions that belong to the previous image source.
      this._setState({ originalSizeSource: '' });
    }
    const url = await resolveURL(
      getEditorRuntime(this.props.editorView.state),
      src,
      this.props.dom
    );
    const originalSize = await resolveImage(url);
    if (
      // unmounted;
      !this._mounted ||
      // src had changed.
      this.props.node.attrs.src !== src
    ) {
      return;
    }
    if (!originalSize.complete) {
      originalSize.width = MIN_SIZE;
      originalSize.height = MIN_SIZE;
    }
    this._setState({ originalSize, originalSizeSource: src });
  };

  _onResizeEnd = (width: number, height: number): void => {
    const { getPos, node, editorView } = this.props;
    const pos = getPos();
    if (pos === undefined || pos === null) {
      return;
    }
    const attrs = {
      ...node.attrs,
      crop: null,
      fitToParent: 0,
      width,
      height,
    };
    const { state } = editorView;
    let tr = state.tr;
    const { selection } = state;
    let selectionPos = selection.from;
    const $pos = state.doc.resolve(pos);
    const parent = $pos.parent;
    const paragraphType = state.schema.nodes.paragraph;
    const parentContainer =
      $pos.depth > 0 ? $pos.node($pos.depth - 1) : null;
    const isImageParagraphInEIC =
      parent.type === paragraphType &&
      parentContainer?.type.name === ENHANCED_TABLE_FIGURE_BODY &&
      parent.childCount === 1 &&
      parent.firstChild?.type === node.type;

    if (
      parent.type.name === ENHANCED_TABLE_FIGURE_BODY &&
      paragraphType
    ) {
      // Older EIC documents stored the inline image directly in a body that
      // accepts block nodes. Migrate that shape while resizing so ProseMirror
      // cannot recreate an inline baseline below the image.
      const resizedImage = node.type.create(attrs, node.content);
      const imageParagraph = paragraphType.create(null, resizedImage);
      tr = tr.replaceWith(pos, pos + node.nodeSize, imageParagraph);
      selectionPos = pos + 1;
    } else if (isImageParagraphInEIC) {
      // Custom paragraph styles may add inline font marks and an important
      // bottom margin when the resize transaction selects the image. Rebuild
      // this image-only paragraph without text marks or paragraph spacing.
      const paragraphAttrs = { ...parent.attrs };
      for (const attr of EIC_PARAGRAPH_LAYOUT_ATTRS) {
        paragraphAttrs[attr] = null;
      }
      const resizedImage = node.type.create(attrs, node.content);
      const imageParagraph = paragraphType.create(
        paragraphAttrs,
        resizedImage
      );
      const paragraphPos = $pos.before($pos.depth);
      tr = tr.replaceWith(
        paragraphPos,
        paragraphPos + parent.nodeSize,
        imageParagraph
      );
      selectionPos = paragraphPos + 1;
    } else {
      tr = tr.setNodeMarkup(pos, null, attrs);
    }
    // Upgrade outdated packages.
    // reset selection to original using the latest doc.
    try {
      const origSelection = NodeSelection.create(tr.doc, selectionPos);
      tr = tr.setSelection(origSelection);
    } catch {
      // Ignore if can't select
    }
    editorView.dispatch(tr);
  };

  _getCurrentAspectRatio(): number {
    const { width, height } = this.props.node.attrs;
    const numericWidth = Number(width);
    const numericHeight = Number(height);
    if (
      Number.isFinite(numericWidth) &&
      numericWidth > 0 &&
      Number.isFinite(numericHeight) &&
      numericHeight > 0
    ) {
      return numericWidth / numericHeight;
    }

    const { originalSize } = this._state;
    if (originalSize.width > 0 && originalSize.height > 0) {
      return originalSize.width / originalSize.height;
    }
    return 1;
  }

  _getFitWidth(): number {
    let measuredWidth = this._bodyEl
      ? getMaxResizeWidth(
          this._bodyEl,
          !!this.props.node.attrs.fitToParent
        )
      : 0;
    if (
      !Number.isFinite(measuredWidth) ||
      measuredWidth <= 0 ||
      measuredWidth >= MAX_SIZE
    ) {
      const currentWidth = Number(this.props.node.attrs.width);
      measuredWidth =
        Number.isFinite(currentWidth) && currentWidth > 0
          ? currentWidth
          : this._state.originalSize.width || MIN_SIZE;
    }
    return Math.floor(
      Math.max(MIN_SIZE, Math.min(measuredWidth, MAX_RESIZE_SIZE))
    );
  }

  _getCurrentImageSize(): { width: number; height: number } {
    const attrs = this.props.node.attrs;
    const ratio = this._getCurrentAspectRatio();
    let width = Number(attrs.width);
    let height = Number(attrs.height);

    if (!Number.isFinite(width) || width <= 0) {
      width = 0;
    }
    if (!Number.isFinite(height) || height <= 0) {
      height = 0;
    }
    if (width > 0 && height === 0) {
      height = width / ratio;
    } else if (height > 0 && width === 0) {
      width = height * ratio;
    } else if (width === 0 && height === 0) {
      width = this._state.originalSize.width || IMAGE_PLACEHOLDER_SIZE;
      height = this._state.originalSize.height || IMAGE_PLACEHOLDER_SIZE;
    }

    if (attrs.fitToParent) {
      const renderedWidth = this._bodyEl?.getBoundingClientRect().width || 0;
      width = renderedWidth > 0 ? renderedWidth : this._getFitWidth();
    }

    return {
      width: Math.round(Math.max(MIN_SIZE, width)),
      height: Math.round(Math.max(MIN_SIZE, height)),
    };
  }

  _getOriginalImageSize(): { width: number; height: number } {
    const { originalSize } = this._state;
    if (
      this._hasResolvedOriginalSize() &&
      originalSize.width > 0 &&
      originalSize.height > 0
    ) {
      return {
        width: Math.round(originalSize.width),
        height: Math.round(originalSize.height),
      };
    }
    return this._getCurrentImageSize();
  }

  _hasResolvedOriginalSize(): boolean {
    return (
      this._state.originalSize.complete &&
      this._state.originalSizeSource === this.props.node.attrs.src
    );
  }

  _applyImageSize(width: number, height: number): void {
    if (
      !Number.isFinite(width) ||
      width <= 0 ||
      !Number.isFinite(height) ||
      height <= 0
    ) {
      return;
    }
    const scale = Math.min(
      1,
      MAX_RESIZE_SIZE / width,
      MAX_RESIZE_SIZE / height
    );
    const nextWidth = Math.round(
      Math.max(MIN_SIZE, Math.min(MAX_RESIZE_SIZE, width * scale))
    );
    const nextHeight = Math.round(
      Math.max(MIN_SIZE, Math.min(MAX_RESIZE_SIZE, height * scale))
    );
    this.props.editorView.focus();
    this._updateImageAttrs({
      fitToParent: 0,
      height: nextHeight,
      width: nextWidth,
    });
  }

  _onResetImage = (): void => {
    if (!this._hasResolvedOriginalSize()) {
      return;
    }
    const { width, height } = this._getOriginalImageSize();
    this._applyImageSize(width, height);
  };

  _onFitToWidth = (): void => {
    const current = this._getCurrentImageSize();
    const ratio = current.width / current.height;
    const width = this._getFitWidth();
    const height = width / ratio;
    this._applyImageSize(width, height);
  };

  _onSizeFit = (): void => {
    if (this._sizeEditorOpen) {
      return;
    }

    const ui = getUiHost(this.props.editorView.state);
    if (!ui?.promptImageSizeFit) {
      return;
    }

    const current = this._getCurrentImageSize();
    const original = this._getOriginalImageSize();
    this._sizeEditorOpen = true;
    void ui
      .promptImageSizeFit({
        canReset: this._hasResolvedOriginalSize(),
        height: current.height,
        maxWidth: this._getFitWidth(),
        originalHeight: original.height,
        originalWidth: original.width,
        width: current.width,
      })
      .then((val) => {
        const size = val as { width: number; height: number } | undefined;
        if (this._mounted && size) {
          this._applyImageSize(size.width, size.height);
        }
      })
      .finally(() => {
        this._sizeEditorOpen = false;
        this.props.editorView.focus();
      });
  };

  _onChange = (value?: { align: string }): void => {
    const align = value ? value.align : null;
    this._updateImageAttrs({ align });
  };

  _onMenuClick = (anchor: HTMLElement): void => {
    if (this._menu) {
      this._closeMenu();
      return;
    }

    const ui = getUiHost(this.props.editorView.state);
    if (!ui?.openMenu) {
      return;
    }

    this._menu =
      ui.openMenu({
        anchor,
        items: this._getMenuItems(),
        onClose: () => {
          this._menu = undefined;
        },
      }) ?? undefined;
  };

  _getMenuItems(): UiMenuItem[] {
    const { align, crop, cropData, rotate } = this.props.node.attrs;
    const sizingDisabled = !!(crop || cropData || rotate);

    return [
      {
        id: 'reset-image',
        label: 'Reset Image',
        hint: 'Original',
        icon: 'resetImage',
        onClick: this._onResetImage,
        disabled: sizingDisabled || !this._hasResolvedOriginalSize(),
      },
      {
        id: 'fit-to-width',
        label: 'Fit To Width',
        hint: 'Keep ratio',
        icon: 'fitWidth',
        onClick: this._onFitToWidth,
        disabled: sizingDisabled,
      },
      {
        id: 'size-fit',
        label: 'Size & Fit...',
        hint: 'Exact values',
        icon: 'sizeFit',
        onClick: this._onSizeFit,
        disabled: sizingDisabled,
        separatorBefore: true,
      },
      {
        id: 'insert-above',
        label: 'Insert Paragraph Above',
        icon: 'insertAbove',
        onClick: () => this._insertParagraph('above'),
        separatorBefore: true,
      },
      {
        id: 'insert-below',
        label: 'Insert Paragraph Below',
        icon: 'insertBelow',
        onClick: () => this._insertParagraph('below'),
      },
      {
        id: 'align-left',
        label: 'Left Align',
        icon: 'alignLeft',
        onClick: () => this._onChange({ align: 'left' }),
        disabled: align === 'left',
      },
      {
        id: 'align-center',
        label: 'Center Align',
        icon: 'alignCenter',
        onClick: () => this._onChange({ align: 'center' }),
        disabled: align === 'center',
      },
      {
        id: 'align-right',
        label: 'Right Align',
        icon: 'alignRight',
        onClick: () => this._onChange({ align: 'right' }),
        disabled: align === 'right',
      },
      {
        id: 'float-left',
        label: 'Float Left',
        icon: 'floatLeft',
        onClick: () => this._onChange({ align: 'float-left' }),
        disabled: align === 'float-left',
      },
      {
        id: 'float-right',
        label: 'Float Right',
        icon: 'floatRight',
        onClick: () => this._onChange({ align: 'float-right' }),
        disabled: align === 'float-right',
      },
      {
        id: 'crop',
        label: 'Crop',
        icon: 'crop',
        onClick: () => this._onCrop(),
      },
      {
        id: 'reset-crop',
        label: 'Reset Crop',
        icon: 'resetCrop',
        onClick: () => this._updateImageAttrs({ crop: null, cropData: null }),
        disabled: !this.props.node.attrs.crop && !this.props.node.attrs.cropData,
      },
      {
        id: 'choose-file',
        label: 'Choose File',
        icon: 'file',
        onClick: () => this._onChooseFile(),
      },
      {
        id: 'paste-clipboard',
        label: 'Paste from Clipboard',
        icon: 'clipboard',
        onClick: () => this._onPasteFromClipboard(),
        disabled: !navigator.clipboard?.read,
      },
      {
        id: 'delete',
        label: 'Delete',
        icon: 'delete',
        onClick: () => this._onRemove(),
      },
    ];
  }

  _closeMenu = (): void => {
    const menu = this._menu;
    this._menu = undefined;
    menu?.close?.(undefined);
  };

  _insertParagraph(placement: 'above' | 'below'): void {
    const { getPos, node, editorView } = this.props;
    const pos = getPos();
    if (pos === undefined || pos === null) {
      return;
    }

    const paragraphType = editorView.state.schema.nodes.paragraph;
    const paragraph = paragraphType?.createAndFill();
    if (!paragraph) {
      return;
    }

    const boundary = this._getParagraphInsertBoundary(pos, node);
    const insertPos = placement === 'above' ? boundary.before : boundary.after;
    let tr = editorView.state.tr.insert(insertPos, paragraph);
    tr = tr.setSelection(TextSelection.create(tr.doc, insertPos + 1));
    editorView.dispatch(tr.scrollIntoView());
  }

  _getParagraphInsertBoundary(
    pos: number,
    node: Node
  ): { before: number; after: number } {
    if (node.isBlock) {
      return { before: pos, after: pos + node.nodeSize };
    }

    const resolvedPos = this.props.editorView.state.doc.resolve(pos);
    if (resolvedPos.depth === 0) {
      return { before: pos, after: pos + node.nodeSize };
    }

    return {
      before: resolvedPos.before(resolvedPos.depth),
      after: resolvedPos.after(resolvedPos.depth),
    };
  }

  _onRemove(): void {
    const { getPos, node, editorView } = this.props;
    const pos = getPos();
    if (pos === undefined || pos === null) {
      return;
    }
    editorView.dispatch(editorView.state.tr.delete(pos, pos + node.nodeSize));
  }

  _onCrop(): void {
    const { node } = this.props;
    const src = node.attrs.src;
    if (!src) {
      return;
    }

    if (this._cropEditorOpen) {
      return;
    }

    const ui = getUiHost(this.props.editorView.state);
    if (!ui?.promptImageCrop) {
      return;
    }

    this._cropEditorOpen = true;
    void ui
      .promptImageCrop({ src })
      .then((val) => {
        const result = val as CropDataPropValue | undefined;
        if (this._mounted && result) {
          this._updateImageAttrs({ cropData: result });
        }
      })
      .finally(() => {
        this._cropEditorOpen = false;
      });
  }

  _onChooseFile(): void {
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/*';
    fileInput.onchange = () => {
      const file = fileInput.files?.[0];
      if (!file) {
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          this._updateImageAttrs({
            crop: null,
            cropData: null,
            src: reader.result,
          });
        }
      };
      reader.readAsDataURL(file);
    };
    fileInput.click();
  }

  _onPasteFromClipboard(): void {
    if (!navigator.clipboard?.read) {
      return;
    }

    void navigator.clipboard.read().then((clipboardItems) => {
      for (const clipboardItem of clipboardItems) {
        const imageType = clipboardItem.types.find((type) =>
          type.startsWith('image/')
        );
        if (!imageType) {
          continue;
        }
        void clipboardItem.getType(imageType).then((blob) => {
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') {
              this._updateImageAttrs({
                crop: null,
                cropData: null,
                src: reader.result,
              });
            }
          };
          reader.readAsDataURL(blob);
        });
        return;
      }
    });
  }

  _updateImageAttrs(attrs: Record<string, unknown>): void {
    const { getPos, node, editorView } = this.props;
    const pos = getPos();
    if (pos === undefined || pos === null) {
      return;
    }
    editorView.dispatch(
      editorView.state.tr.setNodeMarkup(pos, null, {
        ...node.attrs,
        ...attrs,
      })
    );
  }

  _onBodyResize = (_info: ResizeObserverEntry): void => {
    const now = Date.now();
    // Increase window to 2000ms because layout thrashing can be slow
    if (now - this._lastResizeTime < 2000) {
      this._resizeLoopCount++;
    } else {
      this._resizeLoopCount = 0;
    }
    this._lastResizeTime = now;

    if (this._resizeLoopCount > 5) {
      if (this._resizeLoopCount === 6)
        console.warn(
          '[MultmediaPlugin] Resize loop detected (>5), skipping update'
        );
      return;
    }

    let mActualWidth = 0;
    if (_info.contentRect) {
      mActualWidth = _info.contentRect.width;
    }
    const width = this._bodyEl
      ? getMaxResizeWidth(this._bodyEl)
      : MAX_SIZE;

    const oldWidth = this._state.maxSize.width;
    const diff = Math.abs(width - oldWidth);
    const stable = diff < 2 && this._state.maxSize.complete === !!this._bodyEl;

    if (stable) return;

    this._setState({
      maxSize: {
        width: Math.max(mActualWidth, width),
        height: MAX_SIZE,
        complete: !!this._bodyEl,
      },
    });
  };
}

export class ImageNodeView extends CustomNodeView {
  // @override
  createDOMElement(): HTMLElement {
    const el = document.createElement('span');
    this._updateDOM(el);
    return el;
  }

  // @override
  update(node: Node, decorations: Array<Decoration>): boolean {
    if (node.type !== this.props.node.type) {
      return false;
    }
    super.update(node, decorations);
    this._updateDOM(this.dom);
    return true;
  }

  // @override
  createViewBody(props: NodeViewProps): CustomNodeViewBody {
    return new ImageViewBody(props);
  }

  _updateDOM(el: HTMLElement): void {
    const { align } = this.props.node.attrs;
    let className = 'molm-ltt-image-view';
    if (align) {
      className += ' align-' + align;
    }
    el.className = className;

    if (this.props.node.attrs['fitToParent']) {
      el.style.width = FP_WIDTH;
      el.style.padding = '0';
      el.style.margin = '0';
    } else {
      el.style.removeProperty('width');
      el.style.removeProperty('padding');
      el.style.removeProperty('margin');
    }
  }
  ignoreMutation(): boolean {
    return true;
  }
}
