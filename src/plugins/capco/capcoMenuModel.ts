/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {
  CAPCOKEY,
  CAPCO_PLUGIN_KEY,
  METADATAKEY,
  PARAGRAPH,
  TABLE,
  TABLE_FIGURE_CAPCO,
} from './constants';
import type { EditorView } from '@tiptap/pm/view';
import type { NodeType, Node as ProseMirrorNode } from '@tiptap/pm/model';
import { Node } from '@tiptap/pm/model';
import { CapcoRuntime, CapcoService, CapcoState } from './types';
import { getBlockControlCapco, safeCapcoParse } from './utils';
import { EditorState, Transaction } from '@tiptap/pm/state';
import { findParentNodeClosestToPos } from 'prosemirror-utils';
import type { UiMenuItem } from '../../licit/uiHost';

/**
 * Inputs the headless CAPCO context-menu model needs. Mirrors the props
 * the removed `CapcoContextMenu` popup received, minus everything that
 * was purely presentational (position, keyboard nav, DOM styles).
 */
export interface CapcoMenuModelProps {
  /** The editor view the menu was opened for. */
  editorView: EditorView;
  /** Document position the click resolved to. */
  pos: number;
  /** True when the menu was opened for a citation (editing is blocked). */
  isCitation?: boolean;
  /** Pre-loaded custom CAPCO entries, when the caller already has them. */
  customCapcoListItems?: CapcoState[];
  /** Invoked when the model wants the menu closed. */
  close?: () => void;
}

/**
 * Headless CAPCO context-menu model. Owns every piece of logic the old
 * `CapcoContextMenu` DOM popup had — building the system/custom menu
 * entries, applying CAPCO markings to the document, and talking to the
 * host-provided `capcoService` — but renders nothing. Callers hand the
 * resulting {@link UiMenuItem} list to `EditorUiHost.openCapcoMenu`.
 */
export class CapcoMenuModel {
  props: CapcoMenuModelProps;
  _customCapcoListItems: CapcoState[];

  /**
   * @param props - The model inputs (view, position, callbacks).
   */
  constructor(props: CapcoMenuModelProps) {
    this.props = props;
    this._customCapcoListItems = props.customCapcoListItems ?? [];
  }

  /**
   * Builds the full {@link UiMenuItem} list for the menu: the default
   * Edit/Clear section, the six system CAPCO entries and the custom
   * CAPCO entries fetched from the `capcoService` (when available).
   * @returns The menu items to hand to `openCapcoMenu`.
   */
  async buildMenuItems(): Promise<UiMenuItem[]> {
    const fetched = await this.getCustomCapcoList().catch((error) => {
      console.error('Error fetching data:', error);
      return undefined;
    });
    if (fetched) {
      this._customCapcoListItems = fetched;
    }

    const items: UiMenuItem[] = this.createDefaultMenu();
    const system = this.createSystemCapcoMenu();
    const custom = this.createCustomCapcoMenu(this._customCapcoListItems);
    if (system.length > 0) {
      system[0] = { ...system[0], separatorBefore: true };
    }
    if (custom.length > 0) {
      custom[0] = { ...custom[0], separatorBefore: true };
    }
    items.push(...system, ...custom);
    return items;
  }

  /**
   * Default section: 'Edit...' (opens the host's CAPCO builder) and
   * 'Clear' (removes the CAPCO marking).
   * @returns The default menu items.
   */
  createDefaultMenu(): UiMenuItem[] {
    return [
      {
        id: 'capco-edit',
        label: 'Edit...',
        // show CAPCO builder ui for edit menu.
        onClick: () => this.onCapcoMenuClicked('Edit...'),
      },
      {
        id: 'capco-clear',
        label: 'Clear',
        onClick: () => this.clearCapcoMark(),
      },
    ];
  }

  /**
   * Removes the CAPCO marking from the target node.
   */
  clearCapcoMark(): void {
    this.setCapco(null);
  }

  /**
   * Maps custom CAPCO entries to menu items. The primary action applies
   * the marking; the secondary action removes the entry from the saved
   * custom list.
   * @param customCapcoListItems - The saved custom CAPCO entries.
   * @returns Menu items for the custom section.
   */
  createCustomCapcoMenu(customCapcoListItems?: CapcoState[]): UiMenuItem[] {
    const items: UiMenuItem[] = [];
    for (const customCapco of customCapcoListItems ?? []) {
      if (null !== customCapco) {
        items.push({
          label: customCapco.portionMarking ?? '',
          onClick: () =>
            this.wrapItemWithCapco(JSON.stringify(customCapco)),
          onSecondaryAction: () =>
            this.remoCapcoFromList(customCapco.portionMarking ?? ''),
        });
      }
    }
    return items;
  }

  /**
   * Fetches the saved custom CAPCO entries from the service.
   * @returns The custom CAPCO list.
   */
  getCustomCapcoList(): Promise<CapcoState[] | undefined> {
    return this.getCustomCapco();
  }

  /**
   * Resolves the `capcoService` registered on the CAPCO plugin's state.
   * @returns The CAPCO service, when a runtime provides one.
   */
  getcapcoRunTime(): CapcoService | undefined {
    return (
      this.props.editorView.state.plugins
        .find((p) => p.spec.key === CAPCO_PLUGIN_KEY)
        ?.getState(this.props.editorView.state)?.runtime as CapcoRuntime
    )?.capcoService;
  }

  /**
   * Fetches the custom CAPCO list through the runtime service.
   * @returns The custom CAPCO list.
   */
  async getCustomCapco(): Promise<CapcoState[] | undefined> {
    const ccList = await this.getcapcoRunTime()?.getCapco();
    return ccList;
  }

  /**
   * Removes a custom CAPCO entry and persists the shortened list.
   * @param val - The portion marking to remove.
   */
  remoCapcoFromList(val: string): void {
    const customCapcoListItems = this._customCapcoListItems;
    this.removeCustomCapco(val, customCapcoListItems);
  }

  /**
   * Removes `capco` from `capcoList` in place and saves the list back to
   * the service.
   * @param capco - The portion marking to remove.
   * @param capcoList - The list to mutate.
   * @returns Always `false` (legacy contract).
   */
  removeCustomCapco(capco: string, capcoList: CapcoState[]): boolean {
    const bOk = false;
    if (capco) {
      if (capcoList) {
        const index = capcoList.findIndex((c) => c.portionMarking === capco);
        if (index > -1) {
          capcoList.splice(index, 1);
        }
        this.getcapcoRunTime()
          ?.saveCapco(this._customCapcoListItems)
          ?.catch(console.error);
      }
    }
    return bOk;
  }

  /**
   * Serializes a system classification into the CAPCO JSON marking.
   * @param value - The classification code (TBD, U, C, S, TS, CUI).
   * @returns The CAPCO JSON string.
   */
  createJSON(value: string): string {
    return JSON.stringify({
      ism: {
        version: '1',
        system: 'US',
        // CUI and FOUO are not actual classifications. They are Non-IC disseminationControls for the U classification
        // This needs to remain like this until there are changes on the backend to properly support this.
        classification: ['CUI', 'FOUO'].includes(value) ? 'U' : value,
        ownerProducer: ['USA'],
        sciControls: [],
        sarIdentifiers: [],
        atomicEnergyMarkings: [],
        fgiSourceOpen: [],
        releasableTo: [],
        // Only “CUI” and “FOUO” fall under disseminationControls. For all other default values this should be an empty array.
        disseminationControls: ['CUI', 'FOUO'].includes(value) ? [value] : [],
        nonICmarkings: [],
      },
      portionMarking: value,
    });
  }

  /**
   * The fixed system classification entries (TBD, U, C, S, TS, CUI).
   * @returns Menu items for the system section.
   */
  createSystemCapcoMenu(): UiMenuItem[] {
    return [
      {
        id: 'capco-tbd',
        label: 'TBD - To be Determined',
        onClick: () => this.wrapItemWithCapco(this.createJSON('TBD')),
      },
      {
        id: 'capco-u',
        label: 'U - Unclassified',
        onClick: () => this.wrapItemWithCapco(this.createJSON('U')),
      },
      {
        id: 'capco-c',
        label: 'C - Confidential',
        onClick: () => this.wrapItemWithCapco(this.createJSON('C')),
      },
      {
        id: 'capco-s',
        label: 'S - Secret',
        onClick: () => this.wrapItemWithCapco(this.createJSON('S')),
      },
      {
        id: 'capco-ts',
        label: 'TS - Top Secret',
        onClick: () => this.wrapItemWithCapco(this.createJSON('TS')),
      },
      {
        id: 'capco-cui',
        label: 'CUI - Controlled Unclassified Information',
        onClick: () => this.wrapItemWithCapco(this.createJSON('CUI')),
      },
    ];
  }

  /**
   * Applies a CAPCO JSON marking to the target node. This is a user
   * action.
   * @param value - The serialized CAPCO marking.
   */
  wrapItemWithCapco(value: string): void {
    this.setCapco(value);
  }

  /**
   * Positions of every selected paragraph carrying the `capco` attr —
   * multi-paragraph selections update all of them at once.
   * @returns Selected paragraph positions, or `[]` when not applicable.
   */
  private getSelectedParagraphPositions(): number[] {
    const { doc, selection } = this.props.editorView.state;
    const positions: number[] = [];

    if (
      selection.empty !== false ||
      typeof doc.nodesBetween !== 'function' ||
      typeof selection.from !== 'number' ||
      typeof selection.to !== 'number'
    ) {
      return positions;
    }

    doc.nodesBetween(selection.from, selection.to, (node, pos) => {
      if (node.type?.name === PARAGRAPH && node.attrs?.[CAPCOKEY] !== undefined) {
        positions.push(pos);
        return false;
      }
      return true;
    });

    return positions;
  }

  /**
   * Builds the replacement attrs for a CAPCO change: the marking itself,
   * the `objectMetaData.capco` ISM payload and a cleared `isValidate`.
   * @param node - The node being updated.
   * @param capco - The serialized CAPCO marking, or `null` to clear.
   * @returns The merged attrs.
   */
  private getCapcoAttrs(
    node: ProseMirrorNode | null | undefined,
    capco: string | null
  ): Record<string, unknown> {
    return {
      ...node?.attrs,
      [CAPCOKEY]: capco,
      [METADATAKEY]: {
        ...(node?.attrs?.[METADATAKEY]),
        capco: safeCapcoParse(capco)?.ism,
      },
      isValidate: false,
    };
  }

  /**
   * Applies (or clears) the CAPCO marking at the click target, covering
   * multi-paragraph selections and enhanced-table-figure CAPCO footers.
   * @param capco - The serialized CAPCO marking, or `null` to clear.
   */
  setCapco(capco: string | null): void {
    if (this.props.isCitation) {
      return;
    }
    let pos = this.props.pos - 1; // nodeAt and setNodeMarkup resolve to the node AFTER the given position, so -1 to correct for that.
    let enhanced_capco_pos = pos;
    let node = this.props.editorView.state.doc.nodeAt(pos);
    const isEnhancedFigureCapco = node?.type?.name === TABLE_FIGURE_CAPCO;
    ({ node, pos } = this.correctNodeTarget(node, pos));
    const targetNode = this.props.editorView.state.doc.nodeAt(pos) ?? node;
    const newAttrs = this.getCapcoAttrs(targetNode, capco);
    const event = new KeyboardEvent('keydown', {
      keyCode: 0,
      bubbles: true,
    });
    this.props.editorView.dom?.dispatchEvent(event);
    const ParentNodeType = this.props.editorView.state.doc.nodeAt(pos);
    const selectedParagraphPositions =
      node?.type?.name === PARAGRAPH ? this.getSelectedParagraphPositions() : [];
    const capcoChangedPositions =
      selectedParagraphPositions.length > 0 ? selectedParagraphPositions : [pos];
    let tr = this.props.editorView.state.tr;
    if (selectedParagraphPositions.length > 0) {
      for (const paragraphPos of selectedParagraphPositions) {
        const paragraphNode = tr.doc.nodeAt(paragraphPos);
        tr = tr.setNodeMarkup(
          paragraphPos,
          null,
          this.getCapcoAttrs(paragraphNode, capco)
        );
      }
    } else {
      tr = tr.setNodeMarkup(pos, null, newAttrs);
    }
    if (isEnhancedFigureCapco) {
      let enhanced_capco_node = tr.doc?.nodeAt(enhanced_capco_pos);
      if (
        ParentNodeType?.type?.name !== TABLE &&
        enhanced_capco_node?.type.name !== TABLE_FIGURE_CAPCO
      ) {
        enhanced_capco_pos = enhanced_capco_pos + 2;
        enhanced_capco_node = tr.doc?.nodeAt(enhanced_capco_pos);
      }
      if (enhanced_capco_node) {
        const footerAttrs = {
          ...enhanced_capco_node.attrs,
          [CAPCOKEY]: capco ? safeCapcoParse(capco).portionMarking : null,
          ['isValidate']: false,
        };
        const { schema } = this.props.editorView.state;
        tr = this.markEnhancedTableFigureDirty(tr, this.props.editorView.state, enhanced_capco_pos, schema?.nodes?.enhanced_table_figure);
        tr.setNodeMarkup(enhanced_capco_pos, null, footerAttrs);
      }
    }
    if (typeof tr.setMeta === 'function') {
      tr.setMeta('capcoChangedPos', capcoChangedPositions);
    }
    const view = this.props.editorView;
    view.dispatch(tr);
    this.props.close?.();
    // The ProseMirror selection state stays correct, but the capco popup took
    // focus and the paragraph re-rendered, so the browser drops the visible
    // selection highlight. Re-focusing the editor makes ProseMirror repaint the
    // DOM selection from its (already-correct) state. Deferred so the popup's
    // own focus teardown runs first.
    setTimeout(() => {
      if (view && !view.isDestroyed) {
        view.focus();
      }
    }, 0);
  }

  /**
   * Corrects the click target when the position lands before a table or
   * on an enhanced-table-figure CAPCO node.
   * @param node - The node found at `pos`, if any.
   * @param pos - The position to correct.
   * @returns The corrected node/position pair.
   */
  private correctNodeTarget(
    node: ProseMirrorNode,
    pos: number
  ): { node: ProseMirrorNode; pos: number } {
    if (!node) {
      const $from = this.props.editorView.state.selection.$from;

      // Position before the current block for identifying the table node.
      const posBefore = $from.before($from.depth);
      const $before = this.props.editorView.state.doc.resolve(posBefore);

      const indexBefore = $before.index() - 1;
      if (indexBefore > 0) {
        const prevNode = $before.node().child(indexBefore);
        if (prevNode?.type.name === TABLE) {
          node = prevNode;
          pos = posBefore - prevNode.nodeSize;
        }
      }
    }
    if (node?.type?.name === TABLE_FIGURE_CAPCO) {
      pos = getBlockControlCapco(this.props.editorView.state, pos);
    }
    return { node, pos };
  }

  /**
   * Flags the enclosing enhanced_table_figure as dirty when its CAPCO
   * footer changed.
   * @param tr - The transaction being built.
   * @param nextState - The current editor state.
   * @param pos - Position of the CAPCO footer node.
   * @param enhancedTableFigureType - The enhanced_table_figure node type.
   * @returns The transaction, possibly with the dirty flag applied.
   */
  private markEnhancedTableFigureDirty(
    tr: Transaction,
    nextState: EditorState,
    pos: number,
    enhancedTableFigureType: NodeType
  ): Transaction {
    const parentEnhancedTableFigure = this.getParentByPosition(
      nextState.doc,
      pos,
      enhancedTableFigureType
    );
    if (!parentEnhancedTableFigure || parentEnhancedTableFigure.node.attrs.dirty) {
      return tr;
    }

    tr ??= nextState.tr;
    return tr.setNodeMarkup(parentEnhancedTableFigure.pos, null, {
      ...parentEnhancedTableFigure.node.attrs,
      dirty: true,
    });
  }

  /**
   * Finds the closest ancestor of `type` for a position.
   * @param doc - The document.
   * @param pos - The position to resolve.
   * @param type - The node type to look for.
   * @returns The ancestor node and its position, when found.
   */
  private getParentByPosition(doc: Node, pos: number, type: NodeType) {
    return findParentNodeClosestToPos(
      doc.resolve(pos),
      (node) => node.type === type
    );
  }

  /**
   * Asks the model's owner to close the menu.
   */
  closePopUP(): void {
    this.props.close?.();
  }

  /**
   * Handles the default-section items: 'Clear' clears the marking;
   * 'Edit...' delegates to the service's CAPCO builder dialog and, when
   * the user saves a custom CAPCO, persists and applies it.
   * @param menuName - The activated item's name ('Edit...' or 'Clear').
   */
  onCapcoMenuClicked(menuName: string): void {
    if ('Clear' === menuName) {
      this.clearCapcoMark();
    } else {
      this.getcapcoRunTime()
        ?.openManagementDialog(
          this.props.editorView.state.selection.$head.parent.attrs.capco
        )
        .then((customCapco: CapcoState | null) => {
          if (customCapco) {
            return this.saveCapco(
              JSON.stringify(customCapco),
              this._customCapcoListItems
            );
          }
          return undefined;
        })
        ?.catch(console.error);
    }
    this.closePopUP();
  }

  /**
   * Persists a new custom CAPCO entry (deduped by portion marking) and
   * applies it once the save succeeds.
   * @param capco - The serialized CAPCO marking.
   * @param capcoList - The current custom list.
   * @returns The service's save result.
   */
  saveCapco(
    capco: string,
    capcoList: CapcoState[]
  ): Promise<boolean> | undefined {
    capcoList ??= [];
    const parsedCapco = safeCapcoParse(capco);
    capcoList = capcoList?.filter(
      (item) => item.portionMarking !== parsedCapco.portionMarking
    );
    capcoList.push(parsedCapco);
    return this.getcapcoRunTime()
      ?.saveCapco(capcoList)
      ?.then((bOK) => {
        if (bOK) {
          this.setCapco(capco);
        }
        return bOK;
      });
  }
}
