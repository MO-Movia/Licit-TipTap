/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import type { LicitNode, LicitDocument } from '../models/licit-document';
import { createObjectId } from '../../plugins/object-id/create-object-id';
import { blankNode, textNode } from './licit-gen-json';
import { getDefaultStyleName } from '../../plugins/custom-styles/customStyle';

/**
 * Node type names for the Enhanced Table-Figure (EIC) plugin. Used by
 * {@link repairEicBodies} to migrate legacy EIC body structure before
 * the document is loaded into ProseMirror.
 */
const EIC_FIGURE = 'enhanced_table_figure';
const EIC_BODY = 'enhanced_table_figure_body';
const EIC_TABLE = 'enhanced_table_figure_table';
const EIC_IMAGE = 'enhanced_table_figure_image';
const EIC_NOTES = 'enhanced_table_figure_notes';

/**
 * Repairs simple errors in a licit document and applies cheap 1:1
 * legacy-snake → current node type renames plus sanity fixes.
 *
 * Structural format migration (legacy marks → `combinedStyle`,
 * `overridden*` paragraph attrs, `citationnote` → `citation` mark, …)
 * is NOT done here — legacy-format conversion is the consuming
 * application's responsibility and must run BEFORE this function.
 * @param docJson document to repair/update.
 * @returns a valid version of the Licit document.
 */
export function repairDoc(docJson: LicitDocument): LicitDocument {
  const clonedJSON = structuredClone(docJson);
  for (const node of clonedJSON?.content ?? []) {
    processNodeContent(node);
  }
  // Migrate legacy EIC body structure. This must happen after
  // processNodeContent so node type names are already migrated.
  repairEicBodies(clonedJSON);
  // Object ids are unique by convention — the object-id plugin keeps an
  // existing id only on cut -> first-paste and in-document moves, so a
  // document that already contains duplicates must be deduplicated
  // here, before it is loaded.
  dedupeObjectIds(clonedJSON);
  return clonedJSON;
}

/**
 * Remints every duplicated `objectId` in the document so all ids are
 * unique. The first occurrence of an id in document order keeps it —
 * downstream consumers treat that one as the canonical node.
 *
 * @param doc the document to deduplicate (mutated in place)
 */
function dedupeObjectIds(doc: LicitDocument): void {
  const seen = new Set<string>();
  const visit = (node: LicitNode): void => {
    const objectId = node.attrs?.objectId;
    if (typeof objectId === 'string' && objectId) {
      if (seen.has(objectId)) {
        node.attrs.objectId = createObjectId();
      } else {
        seen.add(objectId);
      }
    }
    for (const child of node.content ?? []) {
      if (child) {
        visit(child);
      }
    }
  };
  visit(doc);
}

function processNodeContent(this: void, node: LicitNode): void {
  switch (node?.type) {
    case 'text':
      repairTextNode(node);
      break;
    case 'table_cell':
      node.type = 'tableCell'; // legacy format to tiptap type
      repairTableCellNode(node);
      break;
    case 'tableCell':
      repairTableCellNode(node);
      break;
    case 'table_header':
      node.type = 'tableHeader'; // legacy format to tiptap type
      repairTableCellNode(node);
      break;
    case 'tableHeader':
      repairTableCellNode(node);
      break;
    case 'table_row':
      node.type = 'tableRow'; // legacy format to tiptap type
      repairTableRowNode(node);
      break;
    case 'tableRow':
      repairTableRowNode(node);
      break;
    case 'table':
      repairTableNode(node);
      break;
    case 'hard_break':
      node.type = 'hardBreak'; // legacy format to tiptap type
      break;
    case 'horizontal_rule':
      node.type = 'horizontalRule'; // legacy format to tiptap type
      break;
  }
  for (const child of node.content ?? []) {
    if (child) {
      processNodeContent(child);
    }
  }
}

/**
 * Migrates legacy EIC (Enhanced Table-Figure) body structure in the
 * raw JSON before the document is loaded into ProseMirror.
 *
 * The EIC body's content spec is
 * `(enhanced_table_figure_table | enhanced_table_figure_image)`
 * (exactly one payload wrapper). Legacy documents have bare `table` or
 * `image` nodes directly inside the body. Without this migration, the
 * block-control plugin's `appendTransaction` normalizer would fix the
 * structure, but ObjectIdPlugin's `appendTransaction` runs first and
 * calls `setNodeMarkup` on the body, which validates content and throws
 * `Invalid content for node enhanced_table_figure_body` before the
 * block-control normalizer gets a chance to run.
 *
 * This function walks all `enhanced_table_figure` nodes and:
 * 1. Wraps bare `table` children in `enhanced_table_figure_table`
 * 2. Wraps bare `image` or `paragraph > image` children in
 *    `enhanced_table_figure_image`
 * 3. Moves extra paragraphs (displaced notes) into a
 *    `enhanced_table_figure_notes` sibling if one doesn't already exist,
 *    or appends them to the existing notes node.
 *
 * @param doc - The document JSON to repair (mutated in place).
 */
function repairEicBodies(doc: LicitDocument): void {
  const visit = (node: LicitNode): void => {
    if (node.type === EIC_FIGURE) {
      repairEicFigure(node);
    }
    for (const child of node.content ?? []) {
      if (child) {
        visit(child);
      }
    }
  };
  for (const node of doc.content ?? []) {
    if (node) {
      visit(node);
    }
  }
}

/**
 * Repairs a single EIC figure node's body structure.
 *
 * @param figure - The `enhanced_table_figure` node to repair.
 */
function repairEicFigure(figure: LicitNode): void {
  if (!figure.content?.length) return;

  const children = figure.content;
  const bodyIdx = children.findIndex((c) => c?.type === EIC_BODY);
  if (bodyIdx < 0) return;

  const body = children[bodyIdx];
  if (!body.content?.length) return;

  const isWrapper = (child: LicitNode | undefined): boolean =>
    child?.type === EIC_TABLE || child?.type === EIC_IMAGE;

  // The body accepts exactly one payload wrapper. Wrap the first bare
  // payload child when none exists; a body that still ends up with more
  // than one child is left as-is so the schema reports the violation
  // rather than silently dropping content.
  const newBodyContent: LicitNode[] = [];
  const recoveredNotes: LicitNode[] = [];
  let foundPayload = false;

  for (const child of body.content) {
    if (!child) continue;

    if (isWrapper(child)) {
      newBodyContent.push(child);
      foundPayload = true;
    } else if (!foundPayload && child.type === 'table') {
      // Wrap bare table in enhanced_table_figure_table.
      newBodyContent.push({
        type: EIC_TABLE,
        attrs: {},
        content: [child],
      });
      foundPayload = true;
    } else if (!foundPayload && child.type === 'image') {
      // Wrap bare inline image in enhanced_table_figure_image.
      newBodyContent.push({
        type: EIC_IMAGE,
        attrs: {},
        content: [child],
      });
      foundPayload = true;
    } else if (
      !foundPayload &&
      child.type === 'paragraph' &&
      child.content?.length === 1 &&
      child.content[0]?.type === 'image'
    ) {
      // Wrap paragraph > image in enhanced_table_figure_image.
      newBodyContent.push({
        type: EIC_IMAGE,
        attrs: {},
        content: [child.content[0]],
      });
      foundPayload = true;
    } else if (foundPayload && child.type === 'paragraph') {
      // Extra paragraph after the payload — treat as displaced notes.
      // paragraph(image) is also a valid notes paragraph.
      const hasContent =
        child.content?.some(
          (c) => c?.type === 'text' && (c.text ?? '').trim(),
        ) ?? false;
      if (hasContent || child.content?.some((c) => c?.type === 'image')) {
        recoveredNotes.push(child);
      }
    } else {
      // Unknown content — keep it as-is (may cause a schema error later,
      // but we don't want to silently drop content).
      newBodyContent.push(child);
    }
  }

  body.content = newBodyContent;

  // If we recovered notes, add them to the existing notes node or
  // create a new one.
  if (recoveredNotes.length > 0) {
    const notesIdx = children.findIndex((c) => c?.type === EIC_NOTES);
    if (notesIdx >= 0) {
      const notes = children[notesIdx];
      notes.content = [...(notes.content ?? []), ...recoveredNotes];
    } else {
      // Insert a notes node after the body.
      const notesNode: LicitNode = {
        type: EIC_NOTES,
        attrs: { styleName: getDefaultStyleName() },
        content: recoveredNotes,
      };
      children.splice(bodyIdx + 1, 0, notesNode);
    }
  }
}

function repairTextNode(content: LicitNode): void {
  content.text ??= ' ';
}

function repairTableCellNode(content: LicitNode): void {
  if (
    Array.isArray(content.attrs?.colwidth) &&
    content.attrs.colwidth[0] == null
  ) {
    content.attrs.colwidth = null;
  }
  if (content?.attrs?.background) {
    // prefer tiptap style if present
    content.attrs.backgroundColor ??= content.attrs.background;
    delete content.attrs.background;
  }
  if (!content.content?.length) {
    content.content = [
      {
        ...blankNode('paragraph'),
        content: [textNode()],
      },
    ];
  }
}

/**
 * The schema requires at least one cell per row — fill an empty row with a
 * blank cell.
 */
function repairTableRowNode(row: LicitNode): void {
  if (!row.content?.length) {
    row.content = [
      {
        type: 'tableCell',
        attrs: {},
        content: [
          {
            ...blankNode('paragraph'),
            content: [textNode()],
          },
        ],
      },
    ];
  }
}

/**
 * The schema requires at least one row per table — fill an empty table with
 * a blank row.
 */
function repairTableNode(table: LicitNode): void {
  if (!table.content?.length) {
    table.content = [{ type: 'tableRow', attrs: {} }];
    repairTableRowNode(table.content[0]);
  }
}
