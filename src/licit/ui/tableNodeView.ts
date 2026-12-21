/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { TextSelection } from '@tiptap/pm/state';
import { TableView } from '@tiptap/pm/tables';
import { EditorView } from '@tiptap/pm/view';

import { getUiHost } from '../uiHost';
import type { UiHandle, UiMenuItem } from '../uiHost';
import { normalizeCssSize, normalizeValue } from '../extensions/table.utils';
import { openTableStylePicker } from './tableStylePicker';

const ENHANCED_TABLE_FIGURE = 'enhanced_table_figure';
const ENHANCED_TABLE_FIGURE_BODY = 'enhanced_table_figure_body';
const TITLE_STYLE_NAMES = new Set(['chFigureTitle', 'chTableTitle']);

export class LicitTableNodeView extends TableView {
  private readonly _view?: EditorView;
  private readonly _menuButton: HTMLElement;
  private _handle?: UiHandle;
  private _menu?: UiHandle;
  private _stylePicker?: UiHandle;
  private _tablePos: number | null = null;
  private _node: ProseMirrorNode;

  constructor(
    node: ProseMirrorNode,
    defaultCellMinWidth: number,
    view?: EditorView
  ) {
    super(node, defaultCellMinWidth);
    this._view = view;
    this._node = node;
    this._applyTableAttributes(node);
    this._wrapTableView();
    this._menuButton = document.createElement('div');
    this._menuButton.className =
      'licit-block-control-anchor handle-hidden-on-hover';
    this._handle =
      this._view
        ? getUiHost(this._view.state)?.attachNodeHandle?.({
            container: this._menuButton,
            label: 'Table options',
            onTrigger: this._onMenuClick,
          }) ?? undefined
        : undefined;
    this._syncMenuButtonVisibility();
  }

  update(node: ProseMirrorNode): boolean {
    const updated = super.update(node);
    if (updated) {
      this._node = node;
      this._applyTableAttributes(node);
      this._syncMenuButtonVisibility();
      if (node.attrs?.coverPage) {
        this.table.dataset.coverPage = 'true';
      } else {
        delete this.table.dataset.coverPage;
      }
    }
    return updated;
  }

  ignoreMutation(record: MutationRecord): boolean {
    const target = record.target;
    if (
      target instanceof globalThis.Node &&
      this._menuButton.contains(target)
    ) {
      return true;
    }
    return super.ignoreMutation(record);
  }

  stopEvent(event: Event): boolean {
    const target = event.target;
    return target instanceof globalThis.Node && this._menuButton.contains(target);
  }

  destroy(): void {
    this._closeMenu();
    this._handle?.destroy?.();
    this._handle = undefined;
    this._menuButton.remove();
  }

  private _wrapTableView(): void {
    const tableWrapper = this.dom;
    const tableControl = document.createElement('div');
    tableControl.className = 'ltt-table-control has-hover-handle';
    tableControl.appendChild(tableWrapper);
    this.dom = tableControl;
  }

  private _applyTableAttributes(node: ProseMirrorNode): void {
    const tableHeight = normalizeCssSize(node.attrs.tableHeight);
    if (tableHeight) {
      this.table.style.height = tableHeight;
      this.table.dataset.tableHeight = tableHeight;
    } else {
      this.table.style.removeProperty('height');
      delete this.table.dataset.tableHeight;
    }

    const noOfColumns = normalizeValue(node.attrs.noOfColumns);
    if (noOfColumns) {
      this.table.dataset.noOfColumns = noOfColumns;
    } else {
      delete this.table.dataset.noOfColumns;
    }
  }

  private _syncMenuButtonVisibility(): void {
    const shouldShowMenuButton = !this._isInsideEnhancedTableFigure();
    this.dom.classList.toggle('has-hover-handle', shouldShowMenuButton);

    if (shouldShowMenuButton) {
      if (!this._menuButton.parentElement) {
        this.dom.appendChild(this._menuButton);
      }
      return;
    }

    this._closeMenu();
    this._menuButton.remove();
  }

  private _isInsideEnhancedTableFigure(): boolean {
    const pos = this._getCurrentTablePos();

    try {
      if (pos !== null) {
        const resolvedPos = this._view.state.doc.resolve(pos);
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

    return !!this.dom.closest(
      "[data-type='enhanced-table-figure'], [data-type='enhanced-table-figure-body'], .enhanced-table-figure, .enhanced-table-figure-body"
    );
  }

  private _getCurrentTablePos(): number | null {
    let foundPos: number | null = null;
    this._view?.state?.doc?.descendants((node, pos) => {
      if (node === this._node) {
        foundPos = pos;
        return false;
      }
      return true;
    });

    if (foundPos !== null) {
      return foundPos;
    }

    try {
      return this._view ? this._view.posAtDOM(this.table, 0) - 1 : null;
    } catch {
      return null;
    }
  }

  private readonly _onMenuClick = (anchor: HTMLElement): void => {
    if (this._menu) {
      this._closeMenu();
      return;
    }

    this._tablePos = this._getCurrentTablePos();
    if (this._tablePos === null || this._isInsideEnhancedTableFigure() || !this._view) {
      this._closeMenu();
      return;
    }
    this._menu =
      getUiHost(this._view.state)?.openMenu?.({
        anchor,
        items: this._getMenuItems(),
        onClose: () => {
          this._menu = undefined;
        },
      }) ?? undefined;
  };

  private readonly _closeMenu = (): void => {
    const menu = this._menu;
    const stylePicker = this._stylePicker;
    this._menu = undefined;
    this._stylePicker = undefined;
    stylePicker?.close?.(undefined);
    menu?.close?.(undefined);
  };

  private _getMenuItems(): UiMenuItem[] {
    const items: UiMenuItem[] = [
      {
        id: 'insert-above',
        label: 'Insert Paragraph Above',
        icon: 'insertAbove',
        onClick: () => this._insertParagraph('above'),
      },
      {
        id: 'insert-below',
        label: 'Insert Paragraph Below',
        icon: 'insertBelow',
        onClick: () => this._insertParagraph('below'),
      },
      {
        id: 'delete',
        label: 'Delete',
        icon: 'delete',
        onClick: () => this._deleteTable(),
      },
    ];

    if (!this._isVignette()) {
      items.splice(2, 0, {
        id: 'apply-style',
        label: 'Apply Style',
        icon: 'style',
        onClick: () => this._openStylePicker(this._menuButton),
      });
    }

    return items;
  }

  private _isVignette(): boolean {
    const vignette = this._node.attrs?.vignette;
    return vignette === true || vignette === 'true';
  }

  private _getTableInfo(): { node: ProseMirrorNode; pos: number } | null {
    if (this._tablePos === null) {
      return null;
    }

    const table = this._view?.state.doc.nodeAt(this._tablePos);
    if (table?.type.spec.tableRole !== 'table') {
      return null;
    }

    return { node: table, pos: this._tablePos };
  }

  private _openStylePicker(anchor?: HTMLElement): boolean {
    if (this._isVignette() || !anchor || !this._view) {
      return true;
    }

    if (this._stylePicker) {
      return false;
    }

    const picker = openTableStylePicker({
      anchor,
      getTablePos: () => this._getCurrentTablePos(),
      onClose: () => {
        this._stylePicker = undefined;
      },
      onSelect: () => this._closeMenu(),
      view: this._view,
    });

    if (!picker) {
      return true;
    }

    this._stylePicker = picker;
    return false;
  }

  private _insertParagraph(placement: 'above' | 'below'): void {
    const view = this._view;
    const tableInfo = this._getTableInfo();
    const paragraph = view?.state.schema.nodes.paragraph?.createAndFill();
    if (!view || !tableInfo || !paragraph) {
      return;
    }

    const posAfterTable = tableInfo.pos + tableInfo.node.nodeSize;
    const insertPos =
      placement === 'above'
        ? this._getTitleAdjustedPositionBefore(tableInfo.pos - 1, tableInfo.pos)
        : this._getTitleAdjustedPositionAfter(posAfterTable);
    let tr = view.state.tr.insert(insertPos, paragraph);
    tr = tr.setSelection(TextSelection.create(tr.doc, insertPos + 1));
    view.dispatch(tr.scrollIntoView());
    view.focus();
  }

  /**
   * When the paragraph directly above the table is a figure/table title
   * (`chFigureTitle`/`chTableTitle`), inserting "above" must land before the
   * title so the new paragraph does not split the title from its table.
   */
  private _getTitleAdjustedPositionBefore(
    resolvePos: number,
    fallbackPos: number
  ): number {
    const view = this._view;
    const docSize = view?.state.doc.content.size;
    if (
      !view ||
      typeof docSize !== 'number' ||
      resolvePos < 0 ||
      resolvePos > docSize
    ) {
      return fallbackPos;
    }

    const $pos = view.state.doc.resolve(resolvePos);
    const styleName = $pos.parent?.attrs?.styleName;
    if (!TITLE_STYLE_NAMES.has(styleName)) {
      return fallbackPos;
    }

    return resolvePos - ($pos.parentOffset + $pos.depth);
  }

  /**
   * When the node directly below the table is a figure/table title, inserting
   * "below" must land after it so the title stays attached to the table.
   */
  private _getTitleAdjustedPositionAfter(resolvePos: number): number {
    const view = this._view;
    const docSize = view?.state.doc.content.size;
    if (
      !view ||
      typeof docSize !== 'number' ||
      resolvePos < 0 ||
      resolvePos > docSize
    ) {
      return resolvePos;
    }

    const $pos = view.state.doc.resolve(resolvePos);
    const nodeAfter = $pos.nodeAfter;
    const styleName = nodeAfter?.attrs?.styleName;
    if (!TITLE_STYLE_NAMES.has(styleName)) {
      return resolvePos;
    }

    return resolvePos + (nodeAfter?.nodeSize || 0);
  }

  private _deleteTable(): void {
    const tableInfo = this._getTableInfo();
    if (!tableInfo || !this._view) {
      return;
    }

    this._view.dispatch(
      this._view.state.tr
        .delete(tableInfo.pos, tableInfo.pos + tableInfo.node.nodeSize)
        .scrollIntoView()
    );
    this._view.focus();
  }
}
