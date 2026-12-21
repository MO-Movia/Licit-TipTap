
/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Plugin, PluginKey, EditorState } from '@tiptap/pm/state';
import { EditorView } from '@tiptap/pm/view';
import {
    observe as observeResize,
    unobserve as unobserveResize,
} from '../resizeObserver';

const LANDSCAPE_NODE_SELECTOR = 'section.section-landscape';
const EDITOR_SCROLL_SELECTOR = '.ltt-editor-frame-body-scroll';
const PROXY_SCROLLBAR_CLASS = 'ltt-landscape-horizontal-proxy';
const PROXY_SCROLLBAR_TRACK_CLASS = 'ltt-landscape-horizontal-proxy-track';
const PROXY_SCROLLBAR_VISIBLE_CLASS = 'ltt-visible';
const PROXY_SCROLLBAR_CONTAINER_CLASS = 'ltt-landscape-proxy-visible';

class LandscapeScrollProxyView {
    private editorView: EditorView;
    private scrollContainer: HTMLElement = null;
    private frameBodyContainer: HTMLElement = null;
    private proxyScrollbar: HTMLElement = null;
    private proxyScrollbarTrack: HTMLElement = null;
    private observer: IntersectionObserver = null;
    private activeLandscape: HTMLElement = null;
    private resizeObservedElement: HTMLElement = null;
    private resizeFrameID: number = null;
    private syncingFromProxy = false;
    private syncingFromLandscape = false;

    constructor(editorView: EditorView) {
        this.editorView = editorView;
        this.scrollContainer = this.findScrollContainer();
        this.frameBodyContainer = this.findFrameBodyContainer();

        if (!this.scrollContainer || !this.frameBodyContainer) {
            return;
        }

        this.ensureProxyScrollbar();
        this.bindProxyScrollbar();
        this.bindEditorScroll();
        this.bindEditorResize();
        this.observeLandscapeNodes();
        this.refresh();
    }

    update(editorView: EditorView, prevState: EditorState): void {
        this.editorView = editorView;

        if (!this.scrollContainer) {
            this.scrollContainer = this.findScrollContainer();
            this.frameBodyContainer = this.findFrameBodyContainer();
            if (!this.scrollContainer || !this.frameBodyContainer) {
                return;
            }
            this.ensureProxyScrollbar();
            this.bindProxyScrollbar();
            this.bindEditorScroll();
            this.bindEditorResize();
            this.observeLandscapeNodes();
        }

        if (prevState?.doc !== editorView.state.doc) {
            this.observeLandscapeNodes();
        }

        this.refresh();
    }

    destroy(): void {
        this.observer?.disconnect();
        this.observer = null;

        this.scrollContainer?.removeEventListener('scroll', this.onEditorScroll);

        if (this.resizeObservedElement) {
            unobserveResize(
                this.resizeObservedElement,
                this.onEditorResize
            );
            this.resizeObservedElement = null;
        }
        if (this.resizeFrameID !== null) {
            cancelAnimationFrame(this.resizeFrameID);
            this.resizeFrameID = null;
        }

        if (this.activeLandscape) {
            this.activeLandscape.removeEventListener('scroll', this.onLandscapeScroll);
            this.activeLandscape = null;
        }

        if (this.proxyScrollbar) {
            this.proxyScrollbar.removeEventListener('scroll', this.onProxyScroll);
            this.proxyScrollbar.remove();
            this.proxyScrollbar = null;
            this.proxyScrollbarTrack = null;
        }

        this.scrollContainer?.classList.remove(PROXY_SCROLLBAR_CONTAINER_CLASS);
    }

    private findScrollContainer(): HTMLElement {
        const closest = this.editorView?.dom?.closest(EDITOR_SCROLL_SELECTOR);
        if (closest instanceof HTMLElement) {
            return closest;
        }
        const fallback = document.querySelector(EDITOR_SCROLL_SELECTOR);
        return fallback instanceof HTMLElement ? fallback : null;
    }

    private findFrameBodyContainer(): HTMLElement {
        if (!this.scrollContainer) {
            return null;
        }
        const parent = this.scrollContainer.parentElement;
        if (parent instanceof HTMLElement && parent.classList.contains('ltt-editor-frame-body')) {
            return parent;
        }
        return parent instanceof HTMLElement ? parent : null;
    }

    private ensureProxyScrollbar(): void {
        if (!this.frameBodyContainer || this.proxyScrollbar) {
            return;
        }

        const proxy = document.createElement('div');
        proxy.className = PROXY_SCROLLBAR_CLASS;

        const track = document.createElement('div');
        track.className = PROXY_SCROLLBAR_TRACK_CLASS;
        proxy.appendChild(track);

        this.frameBodyContainer.appendChild(proxy);
        this.proxyScrollbar = proxy;
        this.proxyScrollbarTrack = track;
    }

    private bindProxyScrollbar(): void {
        this.proxyScrollbar?.removeEventListener('scroll', this.onProxyScroll);
        this.proxyScrollbar?.addEventListener('scroll', this.onProxyScroll, {
            passive: true,
        });
    }

    private bindEditorScroll(): void {
        this.scrollContainer?.removeEventListener('scroll', this.onEditorScroll);
        this.scrollContainer?.addEventListener('scroll', this.onEditorScroll, {
            passive: true,
        });
    }

    private bindEditorResize(): void {
        const resizeElement = this.frameBodyContainer || this.scrollContainer;
        if (!resizeElement || this.resizeObservedElement === resizeElement) {
            return;
        }

        if (this.resizeObservedElement) {
            unobserveResize(
                this.resizeObservedElement,
                this.onEditorResize
            );
        }
        observeResize(resizeElement, this.onEditorResize);
        this.resizeObservedElement = resizeElement;
    }

    private readonly onEditorScroll = (): void => {
        this.refresh();
    };

    private readonly onEditorResize = (): void => {
        if (this.resizeFrameID !== null) {
            return;
        }
        this.resizeFrameID = requestAnimationFrame(() => {
            this.resizeFrameID = null;
            this.refresh();
        });
    };

    private readonly onProxyScroll = (): void => {
        if (!this.activeLandscape || !this.proxyScrollbar || this.syncingFromLandscape) {
            return;
        }
        this.syncingFromProxy = true;
        this.activeLandscape.scrollLeft = this.proxyScrollbar.scrollLeft;
        this.syncingFromProxy = false;
    };

    private readonly onLandscapeScroll = (): void => {
        if (!this.activeLandscape || !this.proxyScrollbar || this.syncingFromProxy) {
            return;
        }
        this.syncingFromLandscape = true;
        this.proxyScrollbar.scrollLeft = this.activeLandscape.scrollLeft;
        this.syncingFromLandscape = false;
    };

    private observeLandscapeNodes(): void {
        this.observer?.disconnect();
        this.observer = null;

        if (!this.scrollContainer || typeof IntersectionObserver === 'undefined') {
            return;
        }

        const nodes = this.getLandscapeNodes();
        this.observer = new IntersectionObserver(this.onIntersection, {
            root: this.scrollContainer,
            threshold: [0, 0.1, 0.25, 0.5, 0.75, 1],
        });

        for (const node of nodes) {
            this.observer.observe(node);
        }
    }

    private readonly onIntersection = (): void => {
        this.refresh();
    };

    private refresh(): void {
        const nextActiveLandscape = this.pickActiveLandscapeNode();
        this.setActiveLandscape(nextActiveLandscape);
        this.syncProxyWithActiveLandscape();
    }

    private getLandscapeNodes(): HTMLElement[] {
        if (!this.editorView?.dom) {
            return [];
        }
        return Array.from(
            this.editorView.dom.querySelectorAll(LANDSCAPE_NODE_SELECTOR)
        );
    }

    private pickActiveLandscapeNode(): HTMLElement {
        if (!this.scrollContainer) {
            return null;
        }

        const rootRect = this.scrollContainer.getBoundingClientRect();
        const nodes = this.getLandscapeNodes();
        let bestNode: HTMLElement = null;
        let bestScore = Number.NEGATIVE_INFINITY;

        for (const node of nodes) {
            const rect = node.getBoundingClientRect();
            const overlap = Math.min(rect.bottom, rootRect.bottom) - Math.max(rect.top, rootRect.top);
            if (overlap <= 0) {
                return;
            }
            const distanceFromTop = Math.abs(rect.top - rootRect.top);
            const score = overlap - distanceFromTop * 0.01;
            if (score > bestScore) {
                bestScore = score;
                bestNode = node;
            }
        };

        return bestNode;
    }

    private setActiveLandscape(node: HTMLElement): void {
        if (this.activeLandscape === node) {
            return;
        }

        if (this.activeLandscape) {
            this.activeLandscape.removeEventListener('scroll', this.onLandscapeScroll);
        }

        this.activeLandscape = node;

        if (this.activeLandscape) {
            this.activeLandscape.addEventListener('scroll', this.onLandscapeScroll, {
                passive: true,
            });
        }
    }

    private syncProxyWithActiveLandscape(): void {
        if (!this.scrollContainer || !this.proxyScrollbar || !this.proxyScrollbarTrack) {
            return;
        }

        if (!this.activeLandscape) {
            this.hideProxyScrollbar();
            return;
        }

        const totalWidth = this.activeLandscape.scrollWidth;
        const visibleWidth = this.activeLandscape.clientWidth;
        const maxScroll = Math.max(0, totalWidth - visibleWidth);
        const scrollLeft = Math.min(this.activeLandscape.scrollLeft, maxScroll);

        if (this.activeLandscape.scrollLeft !== scrollLeft) {
            this.activeLandscape.scrollLeft = scrollLeft;
        }

        if (maxScroll <= 1) {
            this.hideProxyScrollbar();
            return;
        }

        this.proxyScrollbar.classList.add(PROXY_SCROLLBAR_VISIBLE_CLASS);
        this.scrollContainer.classList.add(PROXY_SCROLLBAR_CONTAINER_CLASS);
        const proxyViewportWidth =
            this.proxyScrollbar.clientWidth || this.scrollContainer.clientWidth;
        this.proxyScrollbarTrack.style.width = `${
            Math.ceil(proxyViewportWidth + maxScroll)
        }px`;

        if (!this.syncingFromLandscape) {
            this.proxyScrollbar.scrollLeft = this.activeLandscape.scrollLeft;
        }
    }

    private hideProxyScrollbar(): void {
        if (!this.proxyScrollbar || !this.proxyScrollbarTrack) {
            return;
        }
        this.proxyScrollbar.classList.remove(PROXY_SCROLLBAR_VISIBLE_CLASS);
        this.proxyScrollbarTrack.style.width = '0px';
        this.proxyScrollbar.scrollLeft = 0;
        this.scrollContainer?.classList.remove(PROXY_SCROLLBAR_CONTAINER_CLASS);
    }
}

export class LandscapePlugin extends Plugin {
    constructor() {
        super({
            key: new PluginKey('LandscapePlugin'),
            view(editorView: EditorView) {
                return new LandscapeScrollProxyView(editorView);
            },
        });
    }
}

export default LandscapePlugin;
