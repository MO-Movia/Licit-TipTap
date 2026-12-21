/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {Extension} from '@tiptap/core';
import {
  Schema,
  Slice,
  ResolvedPos,
  Node,
  Attrs,
  Node as PMNode,
} from '@tiptap/pm/model';
import {EditorState, Plugin, Transaction} from '@tiptap/pm/state';
import {CAPCOMODE, SYSTEMCAPCO} from './editorSchema';
import {
  CAPCOKEY,
  CAPCO_PLUGIN_KEY,
  HEADING,
  IMAGE,
  PARAGRAPH,
  TABLE,
  TABLE_FIGURE,
  TABLE_FIGURE_CAPCO,
} from './constants';
import {Decoration, DecorationSet, EditorView} from '@tiptap/pm/view';
import {CapcoMenuModel} from './capcoMenuModel';
import {findParentNodeOfTypeClosestToPos} from 'prosemirror-utils';
import {getUiHost} from '../../licit/uiHost';
import type {UiHandle} from '../../licit/uiHost';
import {CapcoView} from './capcoView';
import {CAPCO, CapcoRuntime} from './types';
import {getChangedRanges} from '../../core/changedRanges';
import {
  getBlockControlCapco,
  getCapcoString,
  isInsideEnhancedTableFigureBody,
} from './utils';

const NONE = 'none';
const DEFAULT_ALLOWED_NODE_TYPES = [PARAGRAPH, TABLE_FIGURE_CAPCO];
const ISVALIDATE = 'isValidate';

type NumType = {
  value: number;
};

type PendingItem = {pos: number; attrs: Attrs; node?: Node; assoc?: number};

type CapcoPluginState = {
  decorations: DecorationSet;
};

/**
 * Node types that receive the `capco` / `isValidate` global attributes —
 * mirrors the legacy `createCapcoNodeAttributes` list.
 */
const CAPCO_NODE_TYPES = [
  PARAGRAPH,
  TABLE,
  TABLE_FIGURE,
  HEADING,
  IMAGE,
];

//  Register once at top of file for getting capco element in the DOM and set the hanging indent width for the paragraph.
if (!customElements.get('capco-mark')) {
  customElements.define('capco-mark', class extends HTMLElement {
    connectedCallback() {
      const width = this.dataset.capcoWidth;
      if (!width) return;

      const para: HTMLElement = this.closest('p[hangingindent="true"]');
      if (!para) return;
      const current = para.style.getPropertyValue('--capcoWidth');
      if (current !== `${width}px`) {
        para.style.setProperty('--capcoWidth', `${width}px`);
      }
    }
  });
}


/**
 * Tiptap extension that implements the CAPCO classification system.
 *
 * Adds `capco` / `isValidate` attributes to paragraph, table,
 * enhanced_table_figure, heading and image nodes, and registers the
 * ProseMirror plugin that renders portion-marking decorations and
 * propagates CAPCO markings on Enter, paste and drag-and-drop.
 *
 * This is the Tiptap-native form of the legacy `CapcoPlugin`.
 * `new CapcoPlugin(mode, defaultCapco, runtime)`
 * now produces an `Extension` — consumers pass it through
 * `LicitProps.plugins` unchanged.
 *
 * @public
 */
export class CapcoPlugin extends Extension {
  /**
   * The inner ProseMirror plugin registered by `addProseMirrorPlugins`.
   * Exposed for tests and for call sites that still need the PM-level
   * `props`/`spec` surface.
   */
  readonly pm: Plugin<CapcoPluginState>;

  _popUp: UiHandle | null = null;
  cMenu: CapcoMenuModel;
  pendingItems: Array<PendingItem> = [];
  mode: CAPCOMODE;
  defaultCapco: string;
  // Single element instance reused for all measurements
  _rElement: HTMLElement = null;
  // The editor view this plugin instance is mounted in — set by the PM
  // plugin `view` hook, cleared on destroy. Used to scope DOM lookups and
  // measurements to this editor instead of the global document.
  _view: EditorView = null;
  // Font metrics cached for a single decoration pass — reset by
  // `getDecorations`/`getUpdatedDecorations` so theme/font changes are
  // picked up on the next pass.
  private _rFont: {
    fontSize: string;
    fontFamily: string;
    fontWeight: string;
  } | null = null;
  constructor(mode?: CAPCOMODE, defaultCapco?: string, runtime?: CapcoRuntime) {
    super({name: 'capco'});
    mode ??= CAPCOMODE.NONE;
    if (1 < mode.valueOf()) {
      mode = CAPCOMODE.FORCED;
    }
    this.mode = mode;
    this.defaultCapco = defaultCapco ?? SYSTEMCAPCO.TBD;
    this.pm = this.createPMPlugin(runtime);
    this.config.addProseMirrorPlugins = () => [this.pm];
    this.config.addGlobalAttributes = () => [
      {
        // Mirrors the legacy `createCapcoNodeAttributes` attr additions:
        // `capco` (JSON string) and `isValidate` default to `null`, are
        // parsed from / serialized as the plain `capco` / `isValidate`
        // DOM attributes.
        types: CAPCO_NODE_TYPES,
        attributes: {
          [CAPCOKEY]: {
            default: null,
            parseHTML: (element: HTMLElement): string | null =>
              element.getAttribute(CAPCOKEY) ?? null,
            renderHTML: (
              attributes: Record<string, unknown>
            ): Record<string, string> => {
              const capco = attributes[CAPCOKEY];
              return typeof capco === 'string' ? {[CAPCOKEY]: capco} : {};
            },
          },
          [ISVALIDATE]: {
            default: null,
            parseHTML: (element: HTMLElement): string | null =>
              element.getAttribute(ISVALIDATE) ?? null,
            renderHTML: (
              attributes: Record<string, unknown>
            ): Record<string, string> => {
              const validate = attributes[ISVALIDATE];
              return typeof validate === 'string'
                ? {[ISVALIDATE]: validate}
                : {};
            },
          },
        },
      },
    ];
  }

  /**
   * Legacy accessor — the bound `props` of the inner ProseMirror plugin.
   */
  get props(): Plugin['props'] {
    return this.pm.props;
  }

  /**
   * Legacy accessor — the `spec` of the inner ProseMirror plugin.
   */
  get spec(): Plugin['spec'] {
    return this.pm.spec;
  }

  /**
   * Legacy accessor — resolves this plugin's state from an editor state.
   * @param state - The editor state.
   * @returns The plugin state.
   */
  getState(state: EditorState): CapcoPluginState {
    return this.pm.getState(state);
  }

  /**
   * Builds the ProseMirror plugin implementing the CAPCO behavior. The
   * spec is identical to the legacy `CapcoPlugin` constructor — handler
   * functions delegate to this extension instance via `self`.
   */
  private createPMPlugin(runtime?: CapcoRuntime): Plugin<CapcoPluginState> {
    const pm: Plugin<CapcoPluginState> = new Plugin<CapcoPluginState>({
      key: CAPCO_PLUGIN_KEY,
      state: {
        init: (_config, state) => {
          return {
            runtime,
            decorations: this.getDecorations(state),
          } as CapcoPluginState;
        },
        apply: (tr, state, _oldState, newState) => {
          if (!tr.docChanged) {
            return state;
          }
          if (tr.getMeta(CAPCO_PLUGIN_KEY)?.forceRescan) {
            return {...state, decorations: this.getDecorations(newState)};
          }
          return {
            ...state,
            decorations: this.getUpdatedDecorations(
              newState,
              tr,
              state.decorations
            ),
          };
        },
      },
      view: (editorView) => {
        this._view = editorView;
        return {
          destroy: () => {
            if (this._view === editorView) {
              this._view = null;
            }
            this._rElement?.remove();
            this._rElement = null;
            this._rFont = null;
          },
        };
      },
      props: {
        nodeViews: {
          [CAPCO]: bindCapcoView,
        },
        handleDOMEvents: {
          keydown: (view, event) => {
            let handled = false;
            if ('Enter' === event.key) {
              handled = this.handleOnEnter(view, event);
            }
            return handled;
          },
          dragstart: (view, _event) => {
            return this.onDragStart(view);
          },
        },
        handleClick: (view, pos, event) => {
          return this.initMenu(
            CAPCOKEY,
            this.mode,
            view,
            event,
            pos
          );
        },

        handlePaste: (view, event, slice) => {
          return this.handleSourceForCapco(view, event, slice);
        },

        decorations: (state) => {
          return pm.getState(state)?.decorations;
        },
      },
      appendTransaction: (transactions, oldState, newState) => {
        return this.getPendingTransactions(
          transactions,
          oldState,
          newState
        );
      },
    });
    return pm;
  }

  onDragStart(view: EditorView): boolean {
    this.pendingItems = [];
    view.state.doc.nodesBetween(
      view.state.selection.from,
      view.state.selection.to,
      this.resetDragNodeCapco.bind(this)
    );
    return false;
  }

  resetDragNodeCapco(
    node: Node,
    pos: number,
    _parent: Node,
    _index: number
  ): boolean {
    if (this.isAllowedNode(node)) {
      this.pendingItems.push({pos, attrs: this.resetCapco(node), node});
    }
    return true;
  }

  isNodeInsideTable(state, pos) {
    const $pos = state.doc.resolve(pos);
    for (let depth = $pos.depth; depth >= 0; depth--) {
      const node = $pos.node(depth);
      if (
        [TABLE, 'table_row', 'table_cell', 'table_header', 'enhanced_table_figure_notes'].includes(
          node.type.name
        )
      ) {
        return true;
      }
    }
    return false;
  }

  isSpecialTableHeader(tableNode: Node): boolean {
    let isTableHeader = false;
    if (tableNode?.type?.name === TABLE && tableNode?.attrs?.vignette) {
      return true;
    }
    tableNode.descendants((node) => {
      if (
        node?.type.name === 'table_cell' &&
        node.attrs?.background === '#d8d8d8' &&
        node.attrs?.colspan === 2 &&
        node.attrs?.fullSize === 1
      ) {
        isTableHeader = true;
        return false; // stop traversal
      }
      return true;
    });

    return isTableHeader;
  }

  isAllowedNode(
    node: Node,
    allowedTypes: string[] = DEFAULT_ALLOWED_NODE_TYPES
  ): boolean {
    return allowedTypes.includes(node.type.name);
  }

  resetCapco(node: Node, capco?: string): Attrs {
    const defaultCapcoMarking = {
      ism: {
        version: '1',
        system: 'US',
        classification: this.defaultCapco,
        ownerProducer: ['USA'],
        sciControls: [],
        sarIdentifiers: [],
        atomicEnergyMarkings: [],
        fgiSourceOpen: [],
        releasableTo: [],
        disseminationControls: [],
        nonICmarkings: [],
      },
      portionMarking: this.defaultCapco,
    };
    return {
      ...node?.attrs,
      [CAPCOKEY]:
        capco === 'TBD'
          ? JSON.stringify(defaultCapcoMarking)
          : (capco ?? JSON.stringify(defaultCapcoMarking)),
    };
  }

  setNodeMarkupEx(
    resPos: ResolvedPos,
    doc: Node,
    tr: Transaction
  ): Transaction {
    const node = resPos.node(resPos.depth);
    const pos = this.findNodeIndexPos(doc, node).pos;
    return 0 <= pos
      ? this.setForceRescanMeta(
        tr.setNodeMarkup(pos, undefined, this.resetCapco(node))
      )
      : tr;
  }

  processEnterPendingTransactions(
    selTrx: Transaction,
    doc: Node,
    trx: Transaction,
    schema: Schema
  ): Transaction {
    const evt = selTrx.getMeta('uiEvent');
    const drop = evt === 'drop';
    const len = this.pendingItems.length;

    for (const [i, element] of this.pendingItems.entries()) {
      let pos = selTrx.mapping.mapResult(
        element.pos,
        element.assoc ?? 1
      ).pos;

      if (!drop || (drop && len > 1 && i !== 0)) {
        pos = this.getPendingItemPos(pos, i, drop, len, doc, element, schema);
      }

      const currentNode = trx.doc.nodeAt(pos);
      if (!currentNode) continue;

      trx = trx.setNodeMarkup(pos, undefined, {
        ...currentNode.attrs,
        capco: element.attrs.capco,
      });
      trx = this.setForceRescanMeta(trx);
    }

    return trx;
  }

  getPendingItemPos(
    pos: number,
    index: number,
    drop: boolean,
    len: number,
    doc: Node,
    element: PendingItem,
    schema: Schema
  ): number {
    if (drop && len - 1 != index) {
      pos = this.findNodeIndexPos(doc, element.node).pos;
    } else {
      const rPos = doc.resolve(pos);

      const parent = findParentNodeOfTypeClosestToPos(
        rPos,
        schema.nodes.paragraph
      );
      if (parent) {
        pos = parent.pos;
      }
    }

    return pos;
  }

  getPendingTransactions(
    transactions: readonly Transaction[],
    _oldState: EditorState,
    newState: EditorState
  ): Transaction {
    let trx = newState.tr;
    const selTrx = transactions[0];
    if ('drop' === selTrx.getMeta('uiEvent')) {
      trx = this.setNodeMarkupEx(selTrx.selection.$from, trx.doc, trx);
      trx = this.setNodeMarkupEx(selTrx.selection.$to, selTrx.doc, trx);
    }
    trx = this.processEnterPendingTransactions(
      selTrx,
      newState.doc,
      trx,
      newState.schema
    );
    this.pendingItems = [];
    return trx;
  }

  getDecorations(state: EditorState): DecorationSet {
    this._rFont = null;
    const decorations: Decoration[] = [];
    state.doc.descendants((node, pos) => {
      if (
        node.isBlock &&
        this.isAllowedNode(node) &&
        !this.isNodeInsideTable(state, pos) &&
        !this.isSpecialTableHeader(node)
      ) {
        this.addBlockDecoratoration(node, state, pos, decorations);
      }
    });
    return DecorationSet.create(state.doc, decorations);
  }

  /**
   * Maps existing decorations through `tr` and recomputes only the
   * ranges the transaction touched, instead of rescanning the whole
   * document on every change.
   *
   * @param state the new editor state
   * @param tr the applied transaction
   * @param decorations the previous decoration set
   * @returns the updated decoration set
   */
  private getUpdatedDecorations(
    state: EditorState,
    tr: Transaction,
    decorations: DecorationSet
  ): DecorationSet {
    this._rFont = null;
    let result = decorations.map(tr.mapping, tr.doc);
    for (const range of getChangedRanges([tr])) {
      const {from, to} = this.expandRangeToNodes(
        state.doc,
        range.from,
        range.to
      );
      const stale = result.find(from, to);
      if (0 < stale.length) {
        result = result.remove(stale);
      }
      const fresh: Decoration[] = [];
      state.doc.nodesBetween(from, to, (node, pos) => {
        if (
          node.isBlock &&
          this.isAllowedNode(node) &&
          !this.isNodeInsideTable(state, pos) &&
          !this.isSpecialTableHeader(node)
        ) {
          this.addBlockDecoratoration(node, state, pos, fresh);
        }
        return true;
      });
      if (0 < fresh.length) {
        result = result.add(state.doc, fresh);
      }
    }
    return result;
  }

  /**
   * Expands a changed range so the nodes touched at either boundary are
   * fully covered. Widget decorations sit at a node's content start
   * (`pos + 1`) or end (`pos + nodeSize`), and inline
   * `nodeBefore`/`nodeAfter` only cover the same-marked text run — inside
   * formatted text they miss the block boundaries where the widgets live,
   * which would leave the stale widget in place while a fresh one is added.
   * Zero-width ranges from pure attribute changes (`setNodeMarkup`) at a
   * document boundary fall back to sibling expansion.
   *
   * @param doc the document in post-transaction coordinates
   * @param from range start
   * @param to range end
   * @returns the expanded range
   */
  private expandRangeToNodes(
    doc: PMNode,
    from: number,
    to: number
  ): {from: number; to: number} {
    const size = doc.content.size;
    const f = Math.max(0, Math.min(from, size));
    const t = Math.max(0, Math.min(to, size));
    let newFrom = f;
    let newTo = t;
    const $f = doc.resolve(f);
    if ($f.depth > 0) {
      newFrom = Math.min(newFrom, $f.before($f.depth));
      newTo = Math.max(newTo, $f.after($f.depth));
    } else {
      if ($f.nodeBefore) {
        newFrom = Math.min(newFrom, f - $f.nodeBefore.nodeSize);
      }
      if ($f.nodeAfter) {
        newTo = Math.max(newTo, f + $f.nodeAfter.nodeSize);
      }
    }
    const $t = doc.resolve(t);
    if ($t.depth > 0) {
      newFrom = Math.min(newFrom, $t.before($t.depth));
      newTo = Math.max(newTo, $t.after($t.depth));
    } else {
      if ($t.nodeBefore) {
        newFrom = Math.min(newFrom, t - $t.nodeBefore.nodeSize);
      }
      if ($t.nodeAfter) {
        newTo = Math.max(newTo, t + $t.nodeAfter.nodeSize);
      }
    }
    return {from: newFrom, to: newTo};
  }

  private addBlockDecoratoration(
    node: Node,
    state: EditorState,
    pos: number,
    decorations: Decoration[]
  ) {
    const capco = node.attrs[CAPCOKEY];
    // CAPCO mark.
    const capcoMark = document.createElement('capco-mark');
    if (capcoMark) {
      this.setCapcoContent(state, capco, capcoMark, node.type.name, pos);
      capcoMark.style.display = this.showHideCapco(state, node.textContent);
      if ([TABLE_FIGURE_CAPCO, TABLE_FIGURE].includes(node.type.name)) {
        capcoMark.style.display = '';
      }
      // Measure and store on the same capcoMark element
      if (node.attrs.hangingIndent === true ||
        node.attrs.hangingIndent === 'true') {
        const width = this.measureCapcoWidth(capcoMark);
        if (width > 0) {
          capcoMark.dataset.capcoWidth = String(width + 5); // connectedCallback reads this
        }
      }
    }
    const needValidate = document.createElement('span');
    needValidate.textContent = 'Needs Validation';
    needValidate.style.color = 'grey';

    if (TABLE === node.type.name) {
      if (!isInsideEnhancedTableFigureBody(state, pos)) {
        decorations.push(
          Decoration.widget(node.nodeSize + pos, capcoMark, {
            side: -1,
            key: this.getCapcoDecorationKey(node, pos),
            ignoreSelection: true,
          })
        );
      }
    } else if (TABLE_FIGURE === node.type.name) {
      decorations.push(
        Decoration.widget(node.nodeSize + pos, capcoMark, {
          side: -1,
          key: this.getCapcoDecorationKey(node, pos),
          ignoreSelection: true,
        })
      );
    } else {
      decorations.push(
        Decoration.widget(pos + 1, capcoMark, {
          side: -1,
          key: this.getCapcoDecorationKey(node, pos),
          ignoreSelection: true,
        })
      );
    }
    if (TABLE_FIGURE === node.type.name && node.attrs.isValidate) {
      decorations.push(
        Decoration.widget(node.nodeSize + pos, needValidate, {
          side: 1,
          key: `capco-validation-${node.attrs?.objectId ?? pos}`,
          ignoreSelection: true,
        })
      );
    }
  }

  getCapcoDecorationKey(node: Node, pos: number): string {
    return [
      'capco',
      node.attrs?.objectId ?? pos,
      node.attrs?.[CAPCOKEY] ?? '',
      node.attrs?.hangingIndent ?? '',
    ].join('-');
  }

  setForceRescanMeta(tr: Transaction): Transaction {
    return typeof tr.setMeta === 'function'
      ? tr.setMeta(CAPCO_PLUGIN_KEY, {forceRescan: true})
      : tr;
  }
  measureCapcoWidth(capcoMark: HTMLElement): number {
    const text = capcoMark.textContent;
    if (!text) return 0;

    const rulerElement = this.getOrCreateTempCapcoElement();
    const font = this.getRulerFont();
    rulerElement.style.fontSize = font.fontSize;
    rulerElement.style.fontFamily = font.fontFamily;
    rulerElement.style.fontWeight = font.fontWeight;

    rulerElement.textContent = text;
    return Math.ceil(rulerElement.getBoundingClientRect().width);
  }

  /**
   * Font metrics for the ruler element, read from this plugin's own editor
   * DOM (`view.dom` is the `.ProseMirror` element) rather than a
   * document-wide query that could hit a different editor instance.
   * Cached per decoration pass.
   * @returns The resolved font properties to apply to the ruler.
   */
  private getRulerFont(): {
    fontSize: string;
    fontFamily: string;
    fontWeight: string;
  } {
    if (!this._rFont) {
      const source = this._view?.dom ?? document.body;
      const computedStyle = globalThis.getComputedStyle(source);
      this._rFont = {
        fontSize: computedStyle.fontSize,
        fontFamily: computedStyle.fontFamily,
        fontWeight: computedStyle.fontWeight,
      };
    }
    return this._rFont;
  }

  getOrCreateTempCapcoElement(): HTMLElement {
    const doc = this._view?.dom.ownerDocument ?? document;
    if (this._rElement && doc.body.contains(this._rElement)) {
      return this._rElement;
    }
    const ruler = doc.createElement('span');
    ruler.style.cssText = `
            visibility: hidden;
            position: absolute;
            white-space: nowrap;
            pointer-events: none;
            top: -9999px;
            left: -9999px;
        `;
    doc.body.appendChild(ruler);
    this._rElement = ruler;
    return ruler;
  }

  enhancedTableFigureCapco(capco: string, _isFigureBlock?: boolean): string {
    const capcoString: Record<string, string> = {
      TBD: 'To be Determined',
      U: 'Unclassified',
      C: 'Confidential',
      S: 'Secret',
      TS: 'Top Secret',
      CUI: 'Controlled Unclassified Information',
    };
    if (capcoString[capco]) {
      return capcoString[capco];
    }
    // Handle portion markings with controls (e.g. "U//LES", "S//REL TO USA")
    const slashIndex = capco.indexOf('//');
    if (slashIndex > 0) {
      const baseClass = capco.substring(0, slashIndex);
      const mapped = capcoString[baseClass];
      if (mapped) {
        return mapped + capco.substring(slashIndex);
      }
    }
    return capco;
  }

  handleOnEnter(view: EditorView, _event: KeyboardEvent): boolean {
    const handled = false;
    const head = view.state.selection.$head;
    const cPos = head.pos;
    const start = head.posAtIndex(0);
    const end = start + head.node(head.depth).content.size;
    this.pendingItems = [];
    const pos = this.getPos(view);
    const node = view.state.doc.nodeAt(pos);

    if (cPos === start && cPos < end) {
      this.pendingItems.push({
        pos: cPos,
        assoc: -1,
        attrs: this.resetCapco(node, node.attrs.capco),
      });
    } else if (cPos > start && cPos < end) {
      this.pendingItems.push(
        {
          pos: cPos,
          assoc: -1,
          attrs: this.resetCapco(node, SYSTEMCAPCO.TBD),
        },
        {
          pos: cPos,
          assoc: 1,
          attrs: this.resetCapco(node, SYSTEMCAPCO.TBD),
        }
      );
    } else if (cPos === end) {
      this.pendingItems.push({
        pos: cPos,
        assoc: 1,
        attrs: this.resetCapco(node, SYSTEMCAPCO.TBD),
      });
    }

    return handled;
  }

  getCursorPosition(e: MouseEvent): {x: number; y: number} {
    let posx = 0;
    let posy = 0;
    if (e.pageX || e.pageY) {
      posx = e.pageX;
      posy = e.pageY;
    } else if (e.clientX || e.clientY) {
      posx =
        e.clientX +
        (document.body ? document.body.scrollLeft : 0) +
        (document.documentElement ? document.documentElement.scrollLeft : 0);
      posy =
        e.clientY +
        (document.body ? document.body.scrollTop : 0) +
        (document.documentElement ? document.documentElement.scrollTop : 0);
    }
    return {
      x: posx,
      y: posy,
    };
  }
  initMenu(
    _key: string,
    mode: CAPCOMODE,
    view: EditorView,
    event: MouseEvent,
    pos: number
  ): boolean {
    let handled = false;
    if (
      !this.cMenu &&
      view.editable &&
      event.button === 0 &&
      mode === CAPCOMODE.FORCED &&
      (event.target as HTMLElement)?.classList.contains('capco') &&
      (event.target as HTMLElement)?.classList.contains('ProseMirror-widget')
    ) {
      handled = true;
      const ui = getUiHost(view.state);
      if (!ui?.openCapcoMenu) {
        return handled;
      }
      const model = new CapcoMenuModel({
        editorView: view,
        pos: pos,
        close: () => {
          this._popUp?.close();
          this._popUp = null;
        },
      });
      void model.buildMenuItems().then((items) => {
        this._popUp =
          ui.openCapcoMenu?.({
            contextPos: this.getPosition(event),
            items,
            onClose: () => {
              this._popUp = null;
            },
          }) ?? null;
      });
    }
    return handled;
  }

  getPosition(e: MouseEvent): {x: number; y: number} {
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const popupWidth = 280; // Approximate width of your popup
    const popupHeight = 180; // Approximate height of your popup

    let posx =
      e.pageX ??
      e.clientX +
      ((document.documentElement.scrollLeft ?? 0) +
        (document.body?.scrollLeft ?? 0));

    let posy =
      e.pageY ??
      e.clientY +
      ((document.documentElement.scrollTop ?? 0) +
        (document.body?.scrollTop ?? 0));

    // Adjust position to ensure the popup stays within the viewport
    if (posx + popupWidth > viewportWidth) {
      posx = viewportWidth - popupWidth;
    }
    if (posy + popupHeight > viewportHeight) {
      posy = viewportHeight - popupHeight;
    }

    // Prevent positioning outside the top-left corner
    posx = Math.max(0, posx);
    posy = Math.max(0, posy);

    return {x: posx, y: posy};
  }

  containsStart(e: MouseEvent, view: EditorView, pos?: NumType): boolean {
    const {start, startCoords, resolvedPos, found} = this.getStartPos(
      e.clientX,
      e.clientY,
      view
    );

    if (!found || !startCoords) {
      return false;
    }

    if (pos) {
      pos.value = start;
    }

    const pm = view.dom;
    const pmLeft = pm?.getBoundingClientRect()?.left ?? 0;

    // CAPCO mouse tool displayed on left portion of para that is same width as CAPCO
    // Get line height from computed styles
    const computedStyles = globalThis.getComputedStyle(pm);
    const lineHeight = Number.parseFloat(computedStyles.lineHeight) || 20; // Default to 20px if unavailable
    // Check if the mouse is within the first line of the paragraph
    const isFirstLine =
      e.clientY >= startCoords.top && e.clientY <= startCoords.top + lineHeight;

    if (
      isFirstLine &&
      this.isInsideDesired(
        pmLeft,
        e,
        startCoords,
        resolvedPos,
        pm?.parentElement
      ) &&
      this.isSupportedNode(resolvedPos?.parent)
    ) {
      e.preventDefault();
      return true;
    }

    return false;
  }

  isInsideDesired(
    pmLeft: number,
    e: MouseEvent,
    startCoords: {
      left: number;
      right: number;
      top: number;
      bottom: number;
    },
    resolvedPos: ResolvedPos,
    element: HTMLElement
  ) {
    const FONTSIZE = 13;
    const firstChild = (e.target as HTMLElement)
      ?.childNodes?.[0] as HTMLElement;
    const style =
      firstChild?.style ??
      (firstChild?.parentElement?.parentElement?.childNodes?.[0] as HTMLElement)
        ?.style;
    return pmLeft <= e.clientX &&
      startCoords.top <= e.clientY &&
      e.clientY <= startCoords.bottom &&
      element.classList.contains('embedded') &&
      (0 === resolvedPos.parent.content.size || 'none' === style?.display)
      ? e.clientX <= startCoords.left + 2 * FONTSIZE
      : e.clientX <= startCoords.left - FONTSIZE / 2;
  }

  isSupportedNode(node: PMNode): boolean {
    let supported = true;
    if (node && node.content.size > 0) {
      if (
        node.firstChild &&
        ('image' === node.firstChild.type.name ||
          'math' === node.firstChild.type.name)
      ) {
        supported = false;
      }
    }
    return supported;
  }

  getStartPos(
    x: number,
    y: number,
    view: EditorView
  ): {
    start: number;
    startCoords: {
      left: number;
      right: number;
      top: number;
      bottom: number;
    };
    resolvedPos: ResolvedPos;
    found: boolean;
  } {
    // get current position
    const posCursor = view.posAtCoords({
      left: x,
      top: y,
    });

    let resolvedPos = null;
    let startCoords = null;
    let found = true; // get starting coordinates of the current node.
    let start = 0;

    if (posCursor) {
      resolvedPos = view.state.doc.resolve(posCursor.pos);
      start = resolvedPos.start();

      if (0 === start) {
        // Outside the editing area, so get correspsnding line's first paragraph.
        start = resolvedPos.posAtIndex(0, 1);

        if (start > view.state.doc.content.size) {
          found = false;
        } else {
          resolvedPos = view.state.doc.resolve(start);
        }
      }
    } else {
      found = false;
    }

    if (found) {
      startCoords = view.coordsAtPos(start);

      if (startCoords.top === startCoords.bottom) {
        // tweak to find the paragraph's rect if mouse falls in OL or LI
      }
    }

    return {
      start,
      startCoords,
      resolvedPos,
      found,
    };
  }

  getCapcoFromSlice(slice: Slice): string | null {
    let capco: string | null = null;
    if (this.mode !== CAPCOMODE.NONE &&
      slice.content?.childCount
    ) {
      // Copy full paragraph, the pasted paragraph shall have same CAPCO.
      // target line is in length - 3 always.
      // copy capco of the first copied line to first line in the paste area.
      const name = slice.content.child(0).type.name;
      capco =
        'ordered_list' === name || 'bullet_list' === name
          ? slice.content.child(0).content.child(0).content.child(0).attrs[
          CAPCOKEY
          ]
          : slice.content.child(0).attrs[CAPCOKEY];
    } else {
      // In None mode, use TBD as capco always.
      capco = SYSTEMCAPCO.TBD;
    }

    return capco;
  }

  getPos(view: EditorView, pos?: number): number {
    pos ??=
      0 === view.state.selection.$head.depth
        ? 0
        : view.state.selection.$head.before();

    return pos;
  }

  handleSourceForCapco(view: EditorView, _event: Event, slice: Slice): boolean {
    this.pendingItems = [];
    // overriding for this to updating capco of the first empty line with the selected first line's capco.
    const h = view.state.tr['curSelection']['$head'] as ResolvedPos;
    const pos = this.getPos(view);
    const node = view.state.doc.nodeAt(pos);
    if (h) {
      const source = h.node(h.depth);
      const orgSlice = slice?.content?.content?.[0];
      const selectionStart = h.posAtIndex(0);
      const end = selectionStart + source.content.size;
      let capco = null;

      if (source) {
        // If the first line in the paste area is already EMPTY.
        if (0 === source.content.childCount) {
          capco = this.getCapcoFromSlice(slice);
        }
        // If pasted at the end of a line
        else if (h.pos === end) {
          capco = node.attrs.capco;
        }
        // If the first line in the paste area is already NOT EMPTY.
        else {
          // Copy and paste part of the paragraph, the new pasted paragraph shall have default CAPCO Marking prepended automatically.
          // always show capco as TBD if user paste in between a paragraph.

          // for update the node attributes.
          // issue fix on copied capco not showing after reload.
          capco = this.defaultCapco;
        }
        const pos = this.findNodeIndexPos(view.state.doc, source).pos;
        if (pos >= 0) {
          this.pendingItems.push({
            pos,
            attrs: this.resetCapco(orgSlice, capco),
          });
        }
      }
    }
    // continue with normal process.
    return false;
  }

  findNodeIndexPos(doc: Node, n: Node): {index: number; pos: number} {
    let found = {index: -1, pos: -1};
    doc.descendants((node: Node, pos: number, _parent: Node, index: number) => {
      if (n === node) {
        found = {index, pos};
      }
      return true;
    });
    return found;
  }

  setCapcoContent(
    state: EditorState,
    capco: string,
    capcoMark: HTMLElement,
    nodeType: string,
    pos: number
  ): void {
    capcoMark.style.userSelect = NONE;

    capcoMark.contentEditable = 'false';
    capcoMark.classList.add(CAPCOKEY);

    const capcoColors: Record<string, string> = {
      UNCLASSIFIED: '#006E3A', // green
      U: '#006E3A', // green
      CONFIDENTIAL: '#0000FF', // blue
      C: '#0000FF', // blue
      'CONTROLLED UNCLASSIFIED INFORMATION': '#990099', // purple
      CUI: '#990099', // purple
      SECRET: '#FF0000', // red
      S: '#FF0000', // red
      'TOP SECRET': '#FFC20E', // yellow-orange
      TS: '#FFC20E', // yellow-orange
      'TO BE DETERMINED': '#454545', // dark gray
      TBD: '#454545', // dark gray
    };

    if (this.mode === CAPCOMODE.FORCED) {
      let capcoText = '';

      if ([TABLE_FIGURE_CAPCO, TABLE_FIGURE].includes(nodeType)) {
        capco = state.doc.nodeAt(getBlockControlCapco(state, pos))?.attrs?.capco;
        capcoText = getCapcoString(capco, this.defaultCapco);
        capcoText = this.enhancedTableFigureCapco(capcoText);
        capcoMark.textContent = capcoText;
        capcoMark.style.color = '#6A5ACD';
      } else {
        capcoText = getCapcoString(capco, this.defaultCapco);
        capcoMark.textContent = `(${capcoText}) `;
      }

      const colorKey = capcoText.toUpperCase();
      // For portion markings with controls (e.g. "U//LES", "S//REL TO USA"),
      // fall back to the base classification before "//" for color lookup.
      const baseClassKey = colorKey.split('//')[0];
      const resolvedColorKey = capcoColors[colorKey]
        ? colorKey
        : baseClassKey;
      if (
        [TABLE_FIGURE_CAPCO, TABLE_FIGURE].includes(nodeType) &&
        capcoColors[resolvedColorKey]
      ) {
        capcoMark.style.color = capcoColors[resolvedColorKey];
        capcoMark.style.textTransform = 'uppercase';
      }
    }
  }

  showHideCapco(_state: EditorState, textContent: string): string {
    if (!textContent.trim()) return NONE;
    return this.mode === CAPCOMODE.FORCED ? '' : NONE;
  }
}

function bindCapcoView(node: Node, view: EditorView): CapcoView {
  return new CapcoView(node, view);
}
