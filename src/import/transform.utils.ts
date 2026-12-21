/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import type {
  LicitDocumentJSON,
  LicitElementJSON,
  LicitImageAttrsJSON,
  LicitTableJSON,
} from './licit-elements';
import { createObjectId } from '../plugins/object-id/create-object-id';
import { boldRunInLength } from '../plugins/custom-styles/boldRunIn';
import { isDefaultStyleName } from '../plugins/custom-styles/customStyle';
import type { Style } from '../plugins/custom-styles/StyleRuntime';

//Base 64  Images converted to png for Upload to GUI
export function base64ToFile(
  imgUrl64: string,
  fileName: string | number
): File {
  const base64 = imgUrl64.split(',')[1];
  const byteCharacters = atob(base64);
  const byteNumbers: number[] = new Array(byteCharacters.length);

  for (let i = 0; i < byteCharacters.length; i++) {
    byteNumbers[i] = byteCharacters.codePointAt(i);
  }

  const byteArray = new Uint8Array(byteNumbers);
  const type = imgUrl64.substring(
    imgUrl64.indexOf(':') + 1,
    imgUrl64.indexOf(';')
  );
  const blob = new Blob([byteArray], { type });
  const name = fileName + '.' + type.substring(type.indexOf('/') + 1);
  const file = new File([blob], name, {
    type,
  });

  return file;
}
export function getImageSizeFromBase64(
  this: void,
  base64: string,
  timeout = 5000
): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const timeoutId = setTimeout(
      () => reject(new Error('Image load timeout')),
      timeout
    );
    img.onload = () => {
      clearTimeout(timeoutId);
      resolve({ width: img.width, height: img.height });
    };
    img.onerror = (event) => {
      clearTimeout(timeoutId);
      reject(new Error(typeof event === 'string' ? event : 'Image load failed'));
    };
    img.src = base64;
  });
}

export async function applyImageSizes(this: void, dom: Document | Element) {
  const imgTags = dom.querySelectorAll('img');
  await Promise.all(Array.from(imgTags).map(applyImageSize));
}
export async function applyImageSize(this: void, img: HTMLImageElement) {
  const imgUrl64 = img?.getAttribute('src');
  if (!imgUrl64) {
    return;
  }
  const { width, height } = await getImageSizeFromBase64(imgUrl64);
  const maxWidth = 624;
  let finalWidth = width;
  let finalHeight = height;

  if (finalWidth > maxWidth) {
    const scale = maxWidth / finalWidth;
    finalWidth = maxWidth;
    finalHeight = Math.round(finalHeight * scale);
  }

  img.setAttribute('width', finalWidth.toString());
  img.setAttribute('height', finalHeight.toString());
}

export function removeEmptyParagraphFromJSON(
  this: void,
  json: LicitDocumentJSON
) {
  removeEmptyNodes(json);
  return json;
}

function removeEmptyNodes(
  this: void,
  json: LicitElementJSON
): LicitElementJSON | false {
  if (Array.isArray(json?.content)) {
    json.content = (json.content as LicitElementJSON[])
      .map((item) => removeEmptyNodes(item))
      .filter((x) => x !== false);
  }

  if (json?.type === 'text' && (json?.text as string) === '') {
    return false;
  }

  if (json?.type === 'paragraph') {
    const attrs = json.attrs as { id?: string; styleName?: string } | undefined;

    if (attrs?.id === 'chspace') {
      return json;
    }

    const titleRegex = /(TableTitle|FigureTitle)$/;
    if (attrs?.styleName && titleRegex.exec(attrs.styleName)) {
      return json;
    }

    if (!json.content || (json.content as LicitElementJSON[]).length === 0) {
      return false;
    }

    if (
      (json.content as LicitElementJSON[]).every(
        (item) =>
          item.type === 'text' && (item?.text as string)?.trim?.() === ''
      )
    ) {
      return false;
    }
  }

  return json;
}

export function processAllTableWidths(
  this: void,
  node?:
    | LicitDocumentJSON
    | LicitElementJSON
    | LicitImageAttrsJSON
    | LicitTableJSON
) {
  if (node?.type === 'table') {
    processTableWidths(node);
  }

  const content = node?.content;
  if (Array.isArray(content)) {
    for (const child of content) {
      processAllTableWidths(child);
    }
  }
}

export function processTableWidths(
  this: void,
  node:
    | LicitDocumentJSON
    | LicitElementJSON
    | LicitImageAttrsJSON
    | LicitTableJSON
) {
  const tableWidths: number[] = [];
  const table = node as LicitTableJSON;
  const firstRow = table.content?.[0];
  if (firstRow?.content) {
    for (const cell of firstRow.content) {
      if (Array.isArray(cell.attrs?.colwidth)) {
        tableWidths.push(...cell.attrs.colwidth.map(Number));
      }
    }
    const scaledWidths = scaleWidthArray(tableWidths, 619);
    for (const row of table.content) {
      for (let i = 0; i < row?.content?.length; i++) {
        const cell = row.content[i];
        if (scaledWidths[i] != null) {
          cell.attrs.colwidth = [scaledWidths[i]];
        }
      }
    }
  }
}

function scaleWidthArray(
  this: void,
  rawWidths: number[],
  target: number
): number[] {
  const total = rawWidths.reduce((sum, w) => sum + w, 0);
  const scaled = rawWidths.map((w) => Math.floor((w / total) * target));
  let diff = target - scaled.reduce((sum, w) => sum + w, 0);

  // Distribute remaining pixels starting from the largest original width
  const indices = rawWidths
    .map((value, index) => ({ value, index }))
    .sort((a, b) => b.value - a.value)
    .map((item) => item.index);

  let i = 0;
  while (diff > 0) {
    scaled[indices[i % indices.length]]++;
    diff--;
    i++;
  }

  return scaled;
}
export async function updateImageSrc(
  file: File,
  img: HTMLImageElement,
  updateSrc: (src: File) => Promise<string>,
  fallback: string | Promise<string>
) {
  const readerPromise = updateSrc(file)
    .catch((error) => {
      console.error('Error uploading image:', error);
      return fallback;
    })
    .then((src) => {
      // Update the image node's src property with the new source
      // (New source will be URL from GUI)
      img.src = src;
      img.setAttribute('srcRelative', src); // This is needed for the image inside table to work
    });

  return readerPromise;
}

export async function updateSource(
  this: void,
  img: HTMLImageElement,
  name: string | number,
  updateSrc: (src: File) => Promise<string>
): Promise<void> {
  try {
    await applyImageSize(img);
  } catch (err) {
    console.warn('Could not extract image size', err);
  }
  const imgUrl64 = img?.getAttribute('src');
  if (imgUrl64) {
    // Convert to File and upload/update src
    const file = base64ToFile(imgUrl64, name);
    await updateImageSrc(file, img, (f) => updateSrc(f), imgUrl64);
  }
}

/** Name of the combined text-style mark in the current editor schema. */
const COMBINED_STYLE_MARK = 'combinedStyle';

/**
 * Legacy text-style marks the import pipeline emits that the current schema
 * replaced with flags on the `combinedStyle` mark.
 */
const LEGACY_MARK_FLAGS: Record<string, string> = {
  strong: 'bold',
  em: 'italic',
  underline: 'underline',
  strike: 'strike',
};

/**
 * Attr name legacy `addMarksToLine` stamps on style-generated run-in marks
 * when the writer's schema declares it. Upstream licit's `StrongMarkSpec`
 * does not (the attr is dropped on `create()`), so the attr rarely survives
 * serialization — but any mark carrying it is definitionally style output
 * and must not migrate as user formatting.
 */
const RUN_IN_MARK_ATTR = 'boldSentence';

/**
 * Legacy mark recording a user-disabled style flag — v1 writes
 * `override{strong:true}` (etc.) on text where the user turned a style-owned
 * flag off, e.g. un-bolding inside a "bold first" run-in or a bold style
 * paragraph. It must migrate as an explicit flag negation, not be dropped:
 * v2 re-renders style flags from `styleName`, so a dropped negation silently
 * resurrects formatting the user removed.
 */
const OVERRIDE_MARK = 'override';

/** `override` mark attrs that map onto `combinedStyle` flag negations. */
const OVERRIDE_MARK_FLAGS: Record<string, string> = {
  strong: 'bold',
  em: 'italic',
  underline: 'underline',
  strike: 'strike',
};

/**
 * Marks that no longer exist in the schema and have no `combinedStyle`
 * equivalent — hanging indent is style-driven in the current editor, and
 * `spacer` is a v1-only runtime mark (`override` is handled separately —
 * see {@link OVERRIDE_MARK_FLAGS}). `mark-text-selection` and
 * `mark-presence` are transient collab/selection state that should never
 * be meaningful in stored content.
 */
const DROPPED_MARKS = new Set([
  'mark-hanging-indent',
  'spacer',
  'mark-text-selection',
  'mark-presence',
]);

/**
 * Node attrs that are transient or recomputed — never meaningful in a
 * stored v2 document:
 * - `numberingLabel` — list labels are computed on demand.
 * - `isDeco`/`isTag`/`isComment`/`isSlice` — gutter-icon flags the
 *   floating-menu plugins re-stamp from the slice/comment/tag stores at
 *   view init.
 * - `selectionId` — selection-placeholder bookkeeping.
 * - `dirty` — edited-paragraph marker set by the object-id plugin.
 */
const TRANSIENT_NODE_ATTRS = new Set([
  'numberingLabel',
  'isDeco',
  'isTag',
  'isComment',
  'isSlice',
  'selectionId',
  'dirty',
]);

/** Doc-level attrs that are recomputed at load — safe to drop. */
const TRANSIENT_DOC_ATTRS = new Set(['counterFlags', 'numberingLabel']);

/**
 * Legacy paragraph override attr groups. Each `[flag, value, target]`
 * entry folds a v1 `overriddenX`/`overriddenXValue` pair into the single
 * attr the v2 schema keeps (`align`/`lineSpacing`/`indent`). The flag is
 * truthy (`true` or the serialized `'true'`) when the user overrode the
 * style — the recorded value becomes the plain override attr. When falsy
 * the value was style-owned materialization, so the rendered attr is
 * dropped and the paragraph's `styleName` governs.
 */
const OVERRIDE_ATTR_GROUPS: readonly (readonly [
  flag: string,
  value: string,
  target: string,
])[] = [
  ['overriddenAlign', 'overriddenAlignValue', 'align'],
  ['overriddenLineSpacing', 'overriddenLineSpacingValue', 'lineSpacing'],
  ['overriddenIndent', 'overriddenIndentValue', 'indent'],
];

/**
 * Alternate spellings v1 documents carry for `overriddenLineSpacingValue`.
 * The legacy misspelling `overriddenLineSpaceingValue` was emitted by some
 * writers — check it as a fallback source for the spacing value.
 */
const LINESPACING_VALUE_VARIANTS = [
  'overriddenLineSpacingValue',
  'overriddenLineSpaceingValue',
] as const;

/** Name of the citation mark in the current editor schema. */
const CITATION_MARK = 'citation';

/**
 * Legacy node type renames the current schema doesn't handle elsewhere —
 * `iframe` is the legacy name for the `video` node (identical attrs), and
 * `code_block` degrades to a paragraph since the current schema disables
 * `codeBlock`. Table/break/HR renames live in `repairDoc`.
 */
const RENAMED_NODES: Record<string, string> = {
  iframe: 'video',
  code_block: 'paragraph',
};

/**
 * Migrates legacy mark names and node types emitted by the converters to
 * the current schema: `strong`/`em`/`underline`/`strike` merge into a
 * single `combinedStyle` mark per node (merged with any existing
 * `combinedStyle` attrs), removed marks are dropped, `citationnote`
 * inline nodes become `citation` marks on their text content, `math`
 * nodes degrade to their `latex` text, and `iframe`/`code_block` nodes
 * are renamed to their surviving equivalents. Required because
 * `repairDoc` deliberately leaves legacy-format migration to the
 * consumer — without it the editor rejects the document (`no mark type
 * strong in this schema` / `no node type citationnote`) and renders
 * empty.
 * @param doc the converted document JSON (mutated in place)
 * @param styles the document's style list, when the caller has it —
 * resolves `styleName` so positional "bold first" run-in marks (a
 * serialized shape otherwise indistinguishable from user bold) can be
 * dropped as style output
 * @returns the same document
 */
export function migrateImportedMarks(
  doc: LicitDocumentJSON,
  styles?: Style[],
): LicitDocumentJSON {
  const docAttrs = doc?.attrs as Record<string, unknown> | undefined;
  if (docAttrs) {
    for (const key of TRANSIENT_DOC_ATTRS) {
      delete docAttrs[key];
    }
    if (!Object.keys(docAttrs).length) {
      delete doc.attrs;
    }
  }
  doc.content = migrateChildren(
    (doc?.content) ?? [],
  );
  for (const node of doc.content) {
    migrateNode(node, styles);
  }
  return doc;
}

/**
 * Rewrites a node's marks and children in place, then recurses.
 * @param node the document node to migrate
 * @param styles the document's style list for `styleName` resolution
 */
function migrateNode(node: LicitElementJSON, styles?: Style[]): void {
  const renamed = RENAMED_NODES[node?.type as string];
  if (renamed) {
    node.type = renamed;
  }
  migrateNodeMarks(node);
  migrateNodeAttrs(node);
  const content = node?.content as LicitElementJSON[] | undefined;
  if (!Array.isArray(content)) {
    return;
  }
  node.content = migrateChildren(content);
  dropStyleRunInMarks(node, styles);
  for (const child of node.content as LicitElementJSON[]) {
    migrateNode(child, styles);
  }
}

/**
 * Normalizes a node's `attrs` in place: consolidates the legacy
 * `overridden*` paragraph-attr groups into the plain `align`/
 * `lineSpacing`/`indent` attrs the v2 schema keeps, drops transient attrs,
 * and removes the `attrs` key entirely when nothing is left.
 * @param node the document node whose attrs to migrate
 */
function migrateNodeAttrs(node: LicitElementJSON): void {
  const attrs = node?.attrs as Record<string, unknown> | undefined;
  if (!attrs) {
    return;
  }
  for (const [flag, value, target] of OVERRIDE_ATTR_GROUPS) {
    const valueKeys =
      value === 'overriddenLineSpacingValue'
        ? LINESPACING_VALUE_VARIANTS
        : ([value] as const);
    const present =
      flag in attrs || valueKeys.some((key) => key in attrs);
    if (!present) {
      continue;
    }
    const overrideValue = valueKeys
      .map((key) => attrs[key])
      .find((v) => v !== undefined && v !== null && v !== '');
    if (flag in attrs && !attrs[flag]) {
      // Flag present and falsy => the attr was style-owned
      // materialization; drop it so `styleName` governs.
      delete attrs[target];
    } else if (overrideValue !== undefined) {
      // Flag truthy, or a bare value with no flag at all — treat the
      // recorded value as a user override.
      attrs[target] = overrideValue;
    }
    delete attrs[flag];
    for (const key of valueKeys) {
      delete attrs[key];
    }
  }
  for (const key of TRANSIENT_NODE_ATTRS) {
    delete attrs[key];
  }
  if (!Object.keys(attrs).length) {
    delete node.attrs;
  }
}

/**
 * Replaces inline nodes that have no schema equivalent with their
 * migrated form: `citationnote` becomes `citation`-marked text and
 * `math` becomes its `latex` text. Block-level renames are handled by
 * {@link RENAMED_NODES} inside {@link migrateNode}.
 * @param children the content array to migrate
 * @returns the migrated children
 */
function migrateChildren(children: LicitElementJSON[]): LicitElementJSON[] {
  const migrated: LicitElementJSON[] = [];
  for (const child of children) {
    if (!child) {
      continue;
    }
    if (child.type === 'citationnote') {
      migrated.push(...citationNoteToMarkedText(child));
    } else if (child.type === 'math') {
      migrated.push(...mathToText(child));
    } else {
      migrated.push(child);
    }
  }
  return migrated;
}

/**
 * Flattens a legacy `citationnote` inline node into its text children,
 * each marked with a thin `citation` entry. The rich citation metadata
 * lives in the provider keyed by `referenceId`, so only that (plus a
 * fresh entry id) survives.
 * @param node the `citationnote` node
 * @returns marked text children, or nothing when the note had no text
 */
function citationNoteToMarkedText(node: LicitElementJSON): LicitElementJSON[] {
  const referenceId = (node?.attrs?.referenceId as string) ?? null;
  const children = (node?.content as LicitElementJSON[] | undefined) ?? [];
  const text = children.filter((child) => child?.type === 'text');
  for (const child of text) {
    const marks = (child.marks ??= []) as LicitElementJSON[];
    marks.push({
      type: CITATION_MARK,
      attrs: {
        entries: [{ id: createObjectId(), referenceId }],
      },
    });
  }
  return text;
}

/**
 * Degrades a legacy `math` inline node to a text node carrying its
 * `latex` source — the current schema has no math node, and the source
 * text is a better fallback than dropping the content.
 * @param node the `math` node
 * @returns a text node, or nothing when the node has no latex
 */
function mathToText(node: LicitElementJSON): LicitElementJSON[] {
  const latex = (node?.attrs?.latex as string) ?? '';
  return latex ? [{ type: 'text', text: latex }] : [];
}

/**
 * Rewrites a node's `marks` array in place. In v2 every mark is explicit
 * user formatting — styles render from the paragraph's `styleName` and its
 * resolved CSS — so a mark a v1 writer flagged as style-owned
 * (`overridden: false`) is dropped outright, the now-meaningless
 * `overridden` attr is stripped from survivors, legacy text-style marks
 * merge into `combinedStyle` flags, and schema-dropped marks are removed.
 * Marks with no `overridden` attr are kept: the flag was written reliably
 * by v1's style and command paths, so an absent flag means a pre-flag-era
 * mark that could be real user formatting.
 * @param node the document node whose marks to migrate
 */
function migrateNodeMarks(node: LicitElementJSON): void {
  const marks = node?.marks as
    | { type: string; attrs?: Record<string, unknown> }[]
    | undefined;
  if (!Array.isArray(marks)) {
    return;
  }
  const kept: { type: string; attrs?: Record<string, unknown> }[] = [];
  const flags: Record<string, unknown> = {};
  const negations: Record<string, unknown> = {};
  for (const mark of marks) {
    if (!mark) {
      continue;
    }
    if (mark.type === OVERRIDE_MARK) {
      for (const [attr, flag] of Object.entries(OVERRIDE_MARK_FLAGS)) {
        const value = mark.attrs?.[attr];
        if (value === true || value === 'true') {
          negations[flag] = false;
        }
      }
      continue;
    }
    if (DROPPED_MARKS.has(mark.type)) {
      continue;
    }
    if (mark.attrs?.[RUN_IN_MARK_ATTR] !== undefined) {
      // Run-in signature — see RUN_IN_MARK_ATTR.
      continue;
    }
    if (mark.attrs?.overridden === false || mark.attrs?.overridden === 'false') {
      // Style-owned materialization — the style re-renders it via
      // `styleName`, and clear-format must not touch it.
      continue;
    }
    const attrs = { ...(mark.attrs ?? {}) };
    delete attrs.overridden;
    const flag = LEGACY_MARK_FLAGS[mark.type];
    if (flag) {
      flags[flag] = true;
      continue;
    }
    if (mark.type === COMBINED_STYLE_MARK) {
      Object.assign(flags, attrs);
      continue;
    }
    kept.push(
      Object.keys(attrs).length
        ? { type: mark.type, attrs }
        : { type: mark.type }
    );
  }
  // Positive flags win over negations for the same key: a physically
  // present mark renders in v1 while `override` only blocks re-adding it.
  const combined = { ...negations, ...flags };
  if (Object.keys(combined).length) {
    kept.push({ type: COMBINED_STYLE_MARK, attrs: combined });
  }
  if (kept.length) {
    node.marks = kept;
  } else {
    delete node.marks;
  }
}

/**
 * Whether a mark is the one serialized shape that could be either a
 * pre-flag-era style-generated run-in or real user bold: a legacy bold mark
 * carrying neither the style-owned `overridden` flag (user marks always
 * serialize `overridden: true`, style marks `false`) nor the run-in
 * signature attr {@link RUN_IN_MARK_ATTR}.
 * @param mark the serialized mark to classify
 * @returns true when the mark's provenance is ambiguous
 */
function isAmbiguousBoldMark(mark: {
  type: string;
  attrs?: Record<string, unknown>;
}): boolean {
  return (
    LEGACY_MARK_FLAGS[mark.type] === 'bold' &&
    mark.attrs?.overridden === undefined &&
    mark.attrs?.[RUN_IN_MARK_ATTR] === undefined
  );
}

/**
 * Whether a text node's marks include an ambiguous bold mark — see
 * {@link isAmbiguousBoldMark}.
 * @param node the serialized node to inspect
 * @returns true when a marks entry is an ambiguous bold mark
 */
function hasAmbiguousBoldMark(node: LicitElementJSON): boolean {
  const marks = node?.marks as
    | { type: string; attrs?: Record<string, unknown> }[]
    | undefined;
  return Array.isArray(marks) && marks.some(isAmbiguousBoldMark);
}

/**
 * Drops positional "bold first" run-in marks that serialize as bare
 * `strong` marks — the only shape that can be either a pre-flag-era style
 * mark or real user bold. When `node`'s resolved style enables a run-in and
 * the contiguous ambiguously-marked prefix covers exactly the computed
 * run-in length, the marks are v1 `addMarksToLine` output: v2 re-renders
 * the run-in from `styleName`, so they are dropped. Partial coverage or
 * coverage overshooting the boundary stays — an inexact shape could be real
 * user bold.
 * @param node the document node whose inline children to clean
 * @param styles the document's style list for `styleName` resolution
 */
function dropStyleRunInMarks(
  node: LicitElementJSON,
  styles?: Style[]
): void {
  if (!styles?.length) {
    return;
  }
  const styleName = (node?.attrs as Record<string, unknown> | undefined)?.[
    'styleName'
  ] as string | undefined;
  if (!styleName || isDefaultStyleName(styleName)) {
    return;
  }
  const content = node?.content as LicitElementJSON[] | undefined;
  if (!Array.isArray(content)) {
    return;
  }
  const style = styles.find((item) => item?.styleName === styleName);
  let text = '';
  for (const child of content) {
    if (typeof child?.text === 'string') {
      text += child.text;
    }
  }
  const runInLen = boldRunInLength(
    text,
    style?.styles?.boldSentence,
    style?.styles?.boldPartial
  );
  if (!runInLen) {
    return;
  }
  let covered = 0;
  let offset = 0;
  for (const child of content) {
    const len = typeof child?.text === 'string' ? child.text.length : 0;
    if (len && offset <= covered && hasAmbiguousBoldMark(child)) {
      covered = Math.max(covered, offset + len);
    }
    offset += len;
  }
  if (covered !== runInLen) {
    return;
  }
  offset = 0;
  for (const child of content) {
    const len = typeof child?.text === 'string' ? child.text.length : 0;
    if (len && offset + len <= runInLen && hasAmbiguousBoldMark(child)) {
      const childMarks = child.marks as
        | { type: string; attrs?: Record<string, unknown> }[]
        | undefined;
      const remaining = childMarks?.filter(
        (mark) => !isAmbiguousBoldMark(mark)
      );
      if (remaining?.length) {
        child.marks = remaining;
      } else {
        delete child.marks;
      }
    }
    offset += len;
  }
}
