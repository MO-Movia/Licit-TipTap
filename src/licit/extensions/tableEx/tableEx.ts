/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { findParentNodeClosestToPos } from '@tiptap/core';
import { Table, createTable } from '@tiptap/extension-table';
import { TextSelection } from '@tiptap/pm/state';
import type { Transaction } from '@tiptap/pm/state';
import { Fragment } from '@tiptap/pm/model';
import type { Schema } from '@tiptap/pm/model';
import {
  addColumnAfter,
  addColumnBefore,
  addRowAfter,
  addRowBefore,
  splitCell,
} from '@tiptap/pm/tables';
import { normalizeCssSize, normalizeValue } from '../table.utils';
import { LicitTableNodeView } from '../../ui/tableNodeView';
import {
  applyTableStyle,
  applyStoredTableStyles,
  DEFAULT_TABLE_STYLE_NAME,
  TABLE_STYLE_NAME_ATTRIBUTE,
} from './tableStyle';
import { canNodeTypeReplaceBlockAt } from '../../../utils/utils/canNodeTypeReplaceBlock';

/**
 * Appends an empty paragraph right after a freshly inserted table so the
 * user can keep typing below it ("Add empty line after table drop").
 * Resolves the table via `$head` depth — not a fixed offset — so this also
 * works when the table lands inside a landscape section (legacy 4391af6a).
 *
 * @param schema editor schema used to build the paragraph node.
 * @param tr transaction to append the insert step to.
 */
function insertParagraphAfterTable(
  schema: Schema,
  tr: Transaction
): void {
  const paragraphType = schema.nodes.paragraph;
  if (!paragraphType) {
    return;
  }

  const { from, to } = tr.selection;
  if (from !== to) {
    return;
  }

  const $head = tr.selection.$head;
  let tableDepth = -1;
  for (let depth = $head.depth; depth > 0; depth--) {
    if ($head.node(depth).type.spec.tableRole === 'table') {
      tableDepth = depth;
      break;
    }
  }
  if (tableDepth < 0) {
    return;
  }

  const insertPos = $head.after(tableDepth);
  const $insert = tr.doc.resolve(insertPos);
  const index = $insert.index();
  if (!$insert.parent.canReplaceWith(index, index, paragraphType)) {
    return;
  }

  tr.insert(
    insertPos,
    Fragment.from(paragraphType.create({}, schema.text(' ')))
  );
}

export const TableEx = Table.extend({
  addOptions() {
    return {
      ...this.parent?.(),
      View: LicitTableNodeView,
    };
  },

  addAttributes() {
    return {
      ...this.parent?.(),
      noOfColumns: {
        default: null,
        renderHTML: (attributes) => {
          const noOfColumns = normalizeValue(attributes.noOfColumns);
          if (!noOfColumns) {
            return {};
          }

          return {
            'data-no-of-columns': noOfColumns,
          };
        },
        parseHTML: (element) => {
          const noOfColumns = element.dataset.noOfColumns;
          if (!noOfColumns) {
            return null;
          }

          const parsed = Number.parseInt(noOfColumns, 10);
          return Number.isNaN(parsed) ? null : parsed;
        },
      },
      tableHeight: {
        default: null,
        renderHTML: (attributes) => {
          const tableHeight = normalizeCssSize(attributes.tableHeight);
          if (!tableHeight) {
            return {};
          }

          return {
            style: `height: ${tableHeight}`,
          };
        },
        parseHTML: (element) => {
          return normalizeValue(element.style.height);
        },
      },
      // Lowercase twin of `tableHeight` kept so legacy documents whose
      // table JSON carries `tableheight` do not drop the value on load.
      // It is never re-serialized (`tableHeight` is the canonical key).
      tableheight: {
        default: null,
        renderHTML: () => ({}),
        parseHTML: (element) => {
          return normalizeValue(element.getAttribute('tableheight'));
        },
      },
      marginLeft: {
        default: null,
        renderHTML: (attributes) => {
          const marginLeft = normalizeCssSize(attributes.marginLeft);
          if (!marginLeft) {
            return {};
          }

          return {
            style: `margin-left: ${marginLeft}`,
          };
        },
        parseHTML: (element) => {
          const marginLeft = element.style.marginLeft;
          return marginLeft && /\d{1,1000}px/.test(marginLeft)
            ? Number.parseFloat(marginLeft)
            : null;
        },
      },
      // Written by the ObjectId plugin when table content changes; kept as
      // a plain attr so it round-trips through document JSON.
      dirty: {
        default: false,
        renderHTML: (attributes) => {
          return attributes.dirty ? { dirty: 'true' } : {};
        },
        parseHTML: (element) => {
          return element.getAttribute('dirty') || false;
        },
      },
      coverPage: {
        default: null,
        renderHTML: (attributes) => {
          const coverPage = normalizeValue(attributes.coverPage);
          if (!coverPage) {
            return {};
          }

          return {
            'data-cover-page': coverPage,
          };
        },
        parseHTML: (element) => {
          const coverPage = element.dataset.coverPage;
          if (!coverPage) {
            return null;
          }

          return coverPage;
        },
      },
      [TABLE_STYLE_NAME_ATTRIBUTE]: {
        default: DEFAULT_TABLE_STYLE_NAME,
        renderHTML: (attributes) => {
          const styleName = normalizeValue(
            attributes[TABLE_STYLE_NAME_ATTRIBUTE]
          );
          return styleName ? { 'data-table-style-name': styleName } : {};
        },
        parseHTML: (element) => {
          return normalizeValue(element.dataset.tableStyleName);
        },
      },
    };
  },

  addKeyboardShortcuts() {
    return {
      Tab: () => {
        const { state } = this.editor;
        const { selection } = state;

        const parentCell = findParentNodeClosestToPos(
          selection.$from,
          (node) =>
            node.type.spec.tableRole === 'cell' ||
            node.type.spec.tableRole === 'header_cell'
        );

        const cellNode = parentCell?.node;
        const moved = this.editor.commands.goToNextCell();
        if (moved) {
          return true;
        } else if (!moved && cellNode?.attrs?.vignette === false) {
          return this.editor.chain().addRowAfter().goToNextCell().run();
        }
      },
      'Shift-Tab': () => this.editor.commands.goToPreviousCell(),
    };
  },
  addCommands() {
    return {
      ...this.parent?.(),

      addColumnBefore:
        () =>
          ({ state, dispatch }) => {
            return addColumnBefore(
              state,
              dispatch &&
              ((tr) => {
                dispatch(applyStoredTableStyles(state, tr));
              })
            );
          },

      addColumnAfter:
        () =>
          ({ state, dispatch }) => {
            return addColumnAfter(
              state,
              dispatch &&
              ((tr) => {
                dispatch(applyStoredTableStyles(state, tr, 'addColumnAfter'));
              })
            );
          },

      addRowBefore:
        () =>
          ({ state, dispatch }) => {
            return addRowBefore(
              state,
              dispatch &&
              ((tr) => {
                dispatch(applyStoredTableStyles(state, tr));
              })
            );
          },

      addRowAfter:
        () =>
          ({ state, dispatch }) => {
            return addRowAfter(
              state,
              dispatch &&
              ((tr) => {
                dispatch(applyStoredTableStyles(state, tr, 'addRowAfter'));
              })
            );
          },

      splitCell:
        () =>
          ({ state, dispatch }) => {
            return splitCell(
              state,
              dispatch &&
              ((tr) => {
                dispatch(applyStoredTableStyles(state, tr));
              })
            );
          },

      // override only insertTable to remove header row
      insertTable:
        ({ rows = 3, cols = 3 } = {}) =>
          ({ tr, dispatch, editor, state }) => {
            // Refuse when the block containing the selection lives in a
            // parent that cannot hold a table (e.g.
            // enhanced_table_figure_notes); replacement fitting would move
            // the table outside that boundary and split the structure.
            if (
              !canNodeTypeReplaceBlockAt(
                state.doc,
                tr.selection.from,
                editor.schema.nodes.table
              )
            ) {
              return false;
            }

            const withHeaderRow = false;
            const tableNode = createTable(
              editor.schema,
              rows,
              cols,
              withHeaderRow
            );
            const node = tableNode.type.createChecked(
              {
                ...tableNode.attrs,
                noOfColumns: cols,
                [TABLE_STYLE_NAME_ATTRIBUTE]: DEFAULT_TABLE_STYLE_NAME,
              },
              tableNode.content,
              tableNode.marks
            );

            if (dispatch) {
              const offset = tr.selection.from + 1;

              tr.replaceSelectionWith(node)
                .scrollIntoView();
              applyTableStyle(
                state,
                tr,
                offset - 1,
                DEFAULT_TABLE_STYLE_NAME
              );
              tr.setSelection(TextSelection.near(tr.doc.resolve(offset)));
              insertParagraphAfterTable(editor.schema, tr);
            }

            return true;
          },
    };
  },
});
