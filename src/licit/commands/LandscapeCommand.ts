/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { EditorState, TextSelection, Transaction } from '@tiptap/pm/state';
import { EditorView } from '@tiptap/pm/view';
import { wrapIn } from '@tiptap/pm/commands';
import { Transform } from '@tiptap/pm/transform';
import { NodeType, ResolvedPos } from '@tiptap/pm/model';
import { UICommand } from '../../core';

// Simple SVG icon for Landscape
const LANDSCAPE_ICON = `
<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
<path d="M4 6V18H20V6H4ZM2 6C2 4.89543 2.89543 4 4 4H20C21.1046 4 22 4.89543 22 6V18C22 19.1046 21.1046 20 20 20H4C2.89543 20 2 19.1046 2 18V6Z" fill="currentColor"/>
</svg>
`;

export class LandscapeCommand extends UICommand{
    // Properties often expected by Licit's toolbar/command system
    icon = LANDSCAPE_ICON;
    title = 'Toggle Landscape';

    isEnabled = (_state: EditorState): boolean => {
        return true;
    };

    execute = (
        state: EditorState,
        dispatch?: (tr: Transform) => void,
        _view?: EditorView
    ): boolean => {
        return this.toggleLandscape(state, dispatch);
    };

waitForUserInput = (): Promise<null> => Promise.resolve(null);

  executeWithUserInput = (): boolean => false;

    isActive = (state: EditorState): boolean => {
        const { $from } = state.selection;
        const type = state.schema.nodes['landscape_section'];
        if (!type) {
            return false;
        }
        return this.findLandscapeDepth($from, type) > -1;
    };

    private toggleLandscape(
        state: EditorState,
        dispatch?: (tr: Transaction) => void
    ): boolean {
        const { $from, $to } = state.selection;
        const type = state.schema.nodes['landscape_section'];
        if (!type) {
            return false;
        }

        const depth = this.findLandscapeDepth($from, type);
        if (depth > -1) {
            return this.unwrapLandscapeSection(state, dispatch, depth);
        }

        return this.handleLandscapeInsertion(state, dispatch, type, $from, $to);
    }

    private unwrapLandscapeSection(
        state: EditorState,
        dispatch: ((tr: Transaction) => void) | undefined,
        depth: number
    ): boolean {
        const { $from } = state.selection;
        const nodeStart = $from.before(depth);
        const nodeEnd = $from.after(depth);
        const landscapeNode = $from.node(depth);

        if (dispatch) {
            let tr = state.tr.deleteRange(nodeStart, nodeEnd);
            tr = tr.insert(nodeStart, landscapeNode.content);
            tr = this.restoreTextblockSelection(tr, $from.pos);
            dispatch(tr.scrollIntoView());
        }

        return true;
    }

    private handleLandscapeInsertion(
        state: EditorState,
        dispatch: ((tr: Transaction) => void) | undefined,
        type: NodeType,
        $from: ResolvedPos,
        $to: ResolvedPos
    ): boolean {
        const wrapperDepth = this.findSharedLandscapeWrapperDepth($from, $to);
        if (wrapperDepth > -1) {
            return this.wrapNodeInLandscape(state, dispatch, type, wrapperDepth);
        }

        const listDepth = this.findListDepth($from);
        if (listDepth > -1) {
            return this.wrapListInLandscape(state, dispatch, type, listDepth);
        }

        if (state.selection.empty) {
            return this.insertEmptyLandscapeSection(state, dispatch, type);
        }

        return this.wrapSelectionInLandscape(state, dispatch, type, $from, $to);
    }

    private wrapSelectionInLandscape(
        state: EditorState,
        dispatch: ((tr: Transaction) => void) | undefined,
        type: NodeType,
        $from: ResolvedPos,
        $to: ResolvedPos
    ): boolean {
        if (!$from.blockRange($to)) {
            return false;
        }

        return wrapIn(type)(state, dispatch);
    }

    private restoreTextblockSelection(
        tr: Transaction,
        originalPos: number
    ): Transaction {
        const mappedPos = tr.mapping.map(originalPos);
        const safePos = this.clampPosition(mappedPos, tr.doc.content.size);
        const selectionPos = this.findNearestTextblockPosition(tr, safePos);
        return tr.setSelection(TextSelection.near(tr.doc.resolve(selectionPos)));
    }

    private clampPosition(pos: number, max: number): number {
        return Math.min(Math.max(0, pos), max);
    }

    private findNearestTextblockPosition(
        tr: Transaction,
        safePos: number
    ): number {
        const forwardPos = this.findTextblockPosition(
            tr,
            safePos,
            tr.doc.content.size,
            1
        );
        if (forwardPos !== null) {
            return forwardPos;
        }

        const backwardPos = this.findTextblockPosition(tr, safePos - 1, 0, -1);
        return backwardPos ?? safePos;
    }

    private findTextblockPosition(
        tr: Transaction,
        start: number,
        boundary: number,
        step: 1 | -1
    ): number | null {
        for (
            let pos = this.clampPosition(start, tr.doc.content.size);
            step > 0 ? pos <= boundary : pos >= boundary;
            pos += step
        ) {
            const resolved = tr.doc.resolve(pos);
            if (resolved.parent.isTextblock) {
                return resolved.pos;
            }
        }

        return null;
    }

    private findLandscapeDepth(
        $from: ResolvedPos,
        type: NodeType
    ): number {
        for (let d = $from.depth; d > 0; d--) {
            if ($from.node(d).type === type) {
                return d;
            }
        }
        return -1;
    }

    private findSharedLandscapeWrapperDepth(
        $from: ResolvedPos,
        $to: ResolvedPos
    ): number {
        const enhancedFigureDepth = this.findSharedEnhancedFigureDepth(
            $from,
            $to
        );
        if (enhancedFigureDepth > -1) {
            return enhancedFigureDepth;
        }

        return this.findSharedTableDepth($from, $to);
    }

    /**
     * Finds the nearest `enhanced_table_figure` ancestor that fully contains
     * the selection. Wrapping the whole figure (not just its inner table)
     * keeps the CAPCO container inside the landscape control.
     */
    private findSharedEnhancedFigureDepth(
        $from: ResolvedPos,
        $to: ResolvedPos
    ): number {
        for (let d = $from.depth; d > 0; d--) {
            const node = $from.node(d);
            if (node.type.name !== 'enhanced_table_figure') {
                continue;
            }

            const figureStart = $from.before(d);
            const figureEnd = $from.after(d);
            if ($to.pos >= figureStart && $to.pos <= figureEnd) {
                return d;
            }
        }

        return -1;
    }

    private findSharedTableDepth(
        $from: ResolvedPos,
        $to: ResolvedPos
    ): number {
        for (let d = $from.depth; d > 0; d--) {
            const nodeType = $from.node(d).type;
            if (!this.isTableNode(nodeType)) {
                continue;
            }

            const tableStart = $from.before(d);
            const tableEnd = $from.after(d);
            if ($to.pos >= tableStart && $to.pos <= tableEnd) {
                return d;
            }
        }

        return -1;
    }

    private isTableNode(type: NodeType): boolean {
        return type.name === 'table' || type.spec.tableRole === 'table';
    }

    private findListDepth($from: ResolvedPos): number {
        let listDepth = -1;
        for (let d = $from.depth; d > 0; d--) {
            if (this.isListNode($from.node(d).type)) {
                listDepth = d;
            }
        }
        return listDepth;
    }

    private isListNode(type: NodeType): boolean {
        return type.name === 'ordered_list' || type.name === 'bullet_list';
    }

    private wrapListInLandscape(
        state: EditorState,
        dispatch: ((tr: Transaction) => void) | undefined,
        type: NodeType,
        listDepth: number
    ): boolean {
        const { $from } = state.selection;
        const listNode = $from.node(listDepth);
        const parent = $from.node(listDepth - 1);
        const index = $from.index(listDepth - 1);

        if (!parent.canReplaceWith(index, index + 1, type)) {
            return false;
        }

        if (dispatch) {
            const listStart = $from.before(listDepth);
            const listEnd = $from.after(listDepth);
            const landscapeNode = type.create(null, listNode.copy(listNode.content));
            let tr = state.tr.replaceRangeWith(listStart, listEnd, landscapeNode);
            const mappedPos = tr.mapping.map($from.pos);
            const safePos = Math.min(Math.max(0, mappedPos), tr.doc.content.size);
            tr = tr.setSelection(TextSelection.near(tr.doc.resolve(safePos)));
            dispatch(tr.scrollIntoView());
        }

        return true;
    }

    private wrapNodeInLandscape(
        state: EditorState,
        dispatch: ((tr: Transaction) => void) | undefined,
        type: NodeType,
        nodeDepth: number
    ): boolean {
        const { $from } = state.selection;
        const node = $from.node(nodeDepth);
        const parent = $from.node(nodeDepth - 1);
        const index = $from.index(nodeDepth - 1);

        if (!parent.canReplaceWith(index, index + 1, type)) {
            return false;
        }

        if (dispatch) {
            const nodeStart = $from.before(nodeDepth);
            const nodeEnd = $from.after(nodeDepth);
            const landscapeNode = type.create(null, node.copy(node.content));
            let tr = state.tr.replaceRangeWith(nodeStart, nodeEnd, landscapeNode);
            const mappedPos = tr.mapping.map($from.pos);
            const safePos = Math.min(Math.max(0, mappedPos), tr.doc.content.size);
            tr = tr.setSelection(TextSelection.near(tr.doc.resolve(safePos)));
            dispatch(tr.scrollIntoView());
        }

        return true;
    }

    private insertEmptyLandscapeSection(
        state: EditorState,
        dispatch: ((tr: Transaction) => void) | undefined,
        type: NodeType
    ): boolean {
        const paragraphType = state.schema.nodes.paragraph;
        if (!paragraphType) {
            return false;
        }

        const landscapeNode = type.create(
            null,
            paragraphType.createAndFill()
        );

        const { $from } = state.selection;
        let insertPos = -1;

        for (let d = $from.depth; d > 0; d--) {
            const parent = $from.node(d - 1);
            const index = $from.indexAfter(d - 1);
            if (parent.canReplaceWith(index, index, type)) {
                insertPos = $from.after(d);
                break;
            }
        }

        if (insertPos < 0) {
            return false;
        }

        if (dispatch) {
            let tr = state.tr.insert(insertPos, landscapeNode);
            const cursorPos = Math.min(insertPos + 2, tr.doc.content.size);
            tr = tr.setSelection(TextSelection.near(tr.doc.resolve(cursorPos)));
            dispatch(tr.scrollIntoView());
        }

        return true;
    }

    // Placeholder methods for UICommand compatibility
    cancel(): void {
        // No-op cancel; purposely returns void
        return;
    }
    executeCustom(
        _state: EditorState,
        tr: Transform,
        _from: number,
        _to: number
    ): Transform {
        return tr;
    }
    executeCustomStyleForTable(_state: EditorState, tr: Transform): Transform {
        return tr;
    }
}

export default LandscapeCommand;
