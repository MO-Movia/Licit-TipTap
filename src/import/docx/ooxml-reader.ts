/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { XMLParser } from 'fast-xml-parser';
import type { Message } from '../types';

/**
 * Intermediate document model mirroring the element tree the
 * @modusoperandi/mammoth fork produced, so the HTML converter can reproduce
 * its exact output contract.
 */
export interface DocElement {
  type: string;
  children?: DocElement[];
  value?: string;
  styleId?: string | null;
  styleName?: string | null;
  alignment?: string;
  numbering?: DocNumbering | null;
  indent?: DocIndent | null;
  attrs?: Record<string, string>;
  isBold?: boolean;
  isUnderline?: boolean;
  isItalic?: boolean;
  isStrikethrough?: boolean;
  isAllCaps?: boolean;
  isSmallCaps?: boolean;
  verticalAlignment?: string;
  font?: string | null;
  fontSize?: number | null;
  color?: string | null;
  isHighlight?: boolean | null;
  highlightColor?: string;
  href?: string;
  anchor?: string;
  targetFrame?: string;
  name?: string;
  noteType?: string;
  noteId?: string;
  noteBody?: DocElement[];
  isInfoIcon?: boolean;
  contentType?: string;
  altText?: string;
  imageData?: Uint8Array;
  colSpan?: number;
  rowSpan?: number;
  isHeader?: boolean;
  isCusTable?: boolean;
  isLogoImg?: boolean;
  textbox?: Record<string, string>;
  commentId?: string;
  authorInitials?: string;
  id?: string;
  breakType?: string;
  vMerge?: string;
  attributes?: Record<string, string>;
}

export interface DocNumbering {
  isOrdered: boolean;
  level: string;
  symbol?: string;
  font?: string;
  color?: string;
}

export interface DocIndent {
  start?: string;
  end?: string;
  firstLine?: string;
  hanging?: string;
}

export interface XmlNode {
  [key: string]: unknown;
}

export interface OoxmlParts {
  document: XmlNode;
  styles: Map<string, { name: string; numId?: string }>;
  numbering: NumberingIndex;
  relationships: Map<string, { target: string; type: string }>;
  media: Map<string, { contentType: string; data: Uint8Array }>;
  footnotes: Map<string, XmlNode[]>;
  endnotes: Map<string, XmlNode[]>;
  comments: Map<string, { authorInitials: string; children: XmlNode[] }>;
  messages: Message[];
}

interface NumberingLevel {
  numFmt: string;
  lvlText: string;
  font: string;
  color: string;
  paragraphStyleId?: string;
}

interface AbstractNum {
  levels: Map<string, NumberingLevel>;
}

interface NumberingIndex {
  nums: Map<string, { abstractNumId: string; overrides: Map<string, string> }>;
  abstractNums: Map<string, AbstractNum>;
}

const XML_OPTIONS = {
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  preserveOrder: true,
  parseTagValue: false,
  trimValues: false,
};

const IGNORED_CONTAINER_ELEMENTS = new Set([
  'w:ins',
  'w:smartTag',
  'w:sdtContent',
  'w:fldSimple',
  'w:proofErr',
  'w:bookmarkEnd',
  'w:lastRenderedPageBreak',
  'w:commentRangeStart',
  'w:commentRangeEnd',
  'w:del',
  'w:moveFrom',
  'w:sectPr',
  'w:footnoteRef',
  'w:endnoteRef',
  'w:annotationRef',
]);

/**
 * Parse raw OOXML parts (already unzipped) into the intermediate model.
 * @param parts - parsed XML parts and media extracted from the docx zip
 * @returns the root document element
 */
export function readOoxmlParts(parts: OoxmlParts): DocElement {
  const reader = new BodyReader(parts);
  const body = findFirst(parts.document, 'w:body');
  if (body) {
    rewriteChapterHeaders(body);
  }
  const children = body ? reader.readElements(childNodes(body)) : [];
  return { type: 'document', children };
}

/**
 * Fork of mo-chapter-header.js: mutates the body XML before reading.
 * 1. Paragraphs with a bottom border followed by text containing
 *    "Last Updated: " or "Last Reviewed: " get pStyle 'Chapter Header'.
 * 2. LC-ChapHeadLogo paragraphs carrying a VML group are replaced by a
 *    synthesized w:tbl (logo image row + image/textbox row).
 * @param body - the w:body XML node to rewrite in place
 */
export function rewriteChapterHeaders(body: XmlNode): void {
  const children = childNodes(body);
  for (let i = 0; i < children.length; i++) {
    const el = children[i];
    if (nodeName(el) !== 'w:p') {
      continue;
    }
    const pPr = first(el, 'w:pPr');
    if (!pPr) {
      continue;
    }
    const pBdr = first(pPr, 'w:pBdr');
    if (pBdr && first(pBdr, 'w:bottom')) {
      const next = children[i + 1] ?? children[i + 2];
      if (next && xmlTextContains(next, ['Last Updated: ', 'Last Reviewed: '])) {
        setParagraphStyle(el, 'Chapter Header');
      }
    }
    const styleId = firstAttr(first(pPr, 'w:pStyle'), 'w:val');
    if (styleId === 'LC-ChapHeadLogo') {
      const table = buildChapterLogoTable(el, pPr);
      if (table) {
        // replace the w:p node in place with the synthesized w:tbl node
        for (const key of Object.keys(el)) {
          delete el[key];
        }
        for (const [k, v] of Object.entries(table)) {
          el[k] = v;
        }
      }
    }
  }
}

function xmlTextContains(node: XmlNode, needles: string[]): boolean {
  const text = allText(node);
  return needles.some((n) => text.includes(n));
}

function setParagraphStyle(p: XmlNode, styleId: string): void {
  let pPr = first(p, 'w:pPr');
  if (!pPr) {
    pPr = {};
    childNodes(p).unshift({ 'w:pPr': [pPr] });
  }
  const pStyle = first(pPr, 'w:pStyle');
  if (pStyle) {
    pStyle[':@'] = { ...(pStyle[':@'] as object), '@_w:val': styleId };
  } else {
    childNodes(pPr).unshift({ 'w:pStyle': [], ':@': { '@_w:val': styleId } });
  }
}

function buildChapterLogoTable(p: XmlNode, pPr: XmlNode): Record<string, unknown> | null {
  // Locate the VML group inside the paragraph runs
  let group: XmlNode | null = null;
  for (const child of childNodes(p)) {
    if (nodeName(child) === 'w:r') {
      const pict = first(child, 'w:pict');
      const g = pict ? first(pict, 'v:group') : null;
      if (g) {
        group = g;
        break;
      }
    }
  }
  if (!group) {
    return null;
  }
  const imageShapes = filterShapes(group, 'v:imagedata');
  const textboxShapes = filterShapes(group, 'v:textbox');
  if (imageShapes.length < 2) {
    return null;
  }
  const img0 = first(imageShapes[0], 'v:imagedata');
  const img1 = first(imageShapes[1], 'v:imagedata');
  if (img0) {
    img0[':@'] = { ...(img0[':@'] as object), '@_id': 'LC-Image-1' };
  }
  if (img1) {
    img1[':@'] = { ...(img1[':@'] as object), '@_id': 'LC-Image-2' };
  }
  let textboxShape = textboxShapes[0];
  if (!textboxShape) {
    // fall back to pict-level search like the fork
    const pict = first(p, 'w:r') ? first(first(p, 'w:r') ?? {}, 'w:pict') : null;
    textboxShape = pict ? filterShapes(pict, 'v:textbox')[0] : null;
  }
  if (!textboxShape) {
    return null;
  }
  const tb = first(textboxShape, 'v:textbox');
  if (tb) {
    tb[':@'] = { ...(tb[':@'] as object), '@_id': 'LC-Center' };
    // force center alignment on the textbox paragraph
    const txbx = first(tb, 'w:txbxContent');
    const tp = txbx ? first(txbx, 'w:p') : null;
    const tpPr = tp ? first(tp, 'w:pPr') : null;
    const jc = tpPr ? first(tpPr, 'w:jc') : null;
    if (jc) {
      jc[':@'] = { '@_w:val': 'center' };
    }
  }
  // Synthesized w:tbl matching the fork's mo-chapter-header.js output.
  // Nodes use preserveOrder shape: {tagName: [childNodes], ':@': attrs}.
  const mkP = (runs: XmlNode[]): XmlNode => ({
    'w:p': [{ 'w:pPr': [pPr] }, ...runs],
    ':@': { '@_w:rsidR': '00E6731F', '@_w:rsidRDefault': '00E6731F' },
  });
  const tcW = (w: string): XmlNode => ({ 'w:tcW': [], ':@': { '@_w:w': w, '@_w:type': 'dxa' } });
  const wrapShapeRun = (shape: XmlNode): XmlNode => ({ 'w:r': [{ 'v:shape': [shape] }] });
  const tr1: XmlNode = {
    'w:tr': [
      { 'w:trPr': [{ 'w:trHeight': [], ':@': { '@_w:val': '1377' } }] },
      {
        'w:tc': [
          {
            'w:tcPr': [
              tcW('9420'),
              { 'w:gridSpan': [], ':@': { '@_w:val': '2' } },
            ],
            ':@': { '@_isLogoImg': 'true' },
          },
          mkP([wrapShapeRun(imageShapes[0])]),
        ],
      },
    ],
    ':@': { '@_w:rsidR': '00E6731F', '@_w:rsidTr': '00E6731F' },
  };
  const tr2: XmlNode = {
    'w:tr': [
      { 'w:trPr': [{ 'w:trHeight': [], ':@': { '@_w:val': '1300' } }] },
      {
        'w:tc': [
          { 'w:tcPr': [tcW('2263')], ':@': { '@_isLogoImg': 'true' } },
          mkP([wrapShapeRun(imageShapes[1])]),
        ],
      },
      {
        'w:tc': [
          { 'w:tcPr': [tcW('7157')] },
          mkP([wrapShapeRun(textboxShape)]),
        ],
      },
    ],
    ':@': { '@_w:rsidR': '00E6731F', '@_w:rsidTr': '00E6731F' },
  };
  return {
    'w:tbl': [
      {
        'w:tblPr': [
          { 'w:tblStyle': [], ':@': { '@_w:val': 'TableGrid', '@_isCusTbl': 'true' } },
          { 'w:tblW': [], ':@': { '@_w:w': '9420', '@_w:type': 'dxa' } },
          {
            'w:tblLook': [],
            ':@': {
              '@_w:val': '04A0',
              '@_w:firstRow': '1',
              '@_w:lastRow': '0',
              '@_w:firstColumn': '1',
              '@_w:lastColumn': '0',
              '@_w:noHBand': '0',
              '@_w:noVBand': '1',
            },
          },
        ],
      },
      {
        'w:tblGrid': [
          { 'w:gridCol': [], ':@': { '@_w:w': '2263' } },
          { 'w:gridCol': [], ':@': { '@_w:w': '7157' } },
        ],
      },
      tr1,
      tr2,
    ],
    ':@': { '@_isCusTbl': 'true' },
  };
}

function filterShapes(group: XmlNode, childName: string): XmlNode[] {
  const shapes = childNodes(group).filter((c) => nodeName(c) === 'v:shape');
  return shapes.filter((s) => first(s, childName));
}

function warning(message: string): Message {
  return { type: 'warning', message };
}

function childNodes(node: XmlNode): XmlNode[] {
  const children = node[nodeName(node)];
  return Array.isArray(children) ? (children as XmlNode[]) : [];
}

function nodeName(node: XmlNode): string {
  for (const k of Object.keys(node)) {
    if (k !== ':@') {
      return k;
    }
  }
  return '';
}

function attrs(node: XmlNode): Record<string, string> {
  const a = node[':@'] as Record<string, string> | undefined;
  const out: Record<string, string> = {};
  if (a) {
    for (const [k, v] of Object.entries(a)) {
      out[k.startsWith('@_') ? k.slice(2) : k] = v;
    }
  }
  return out;
}

function first(node: XmlNode, name: string): XmlNode | null {
  for (const child of childNodes(node)) {
    if (nodeName(child) === name) {
      return child;
    }
  }
  return null;
}

function findFirst(node: XmlNode, name: string): XmlNode | null {
  const children = childNodes(node);
  for (const child of children) {
    if (nodeName(child) === name) {
      return child;
    }
    const found = findFirst(child, name);
    if (found) {
      return found;
    }
  }
  return null;
}

function twipToPoint(val: string): string {
  const num = parseFloat(val);
  if (!Number.isNaN(num)) {
    return `${num / 20}pt`;
  }
  if (val?.includes('pt')) {
    return val;
  }
  return val;
}

function textContent(node: XmlNode): string {
  const name = nodeName(node);
  const children = node[name];
  if (typeof children === 'string') {
    return children;
  }
  if (Array.isArray(children)) {
    return children
      .map((c) =>
        nodeName(c as XmlNode) === '#text'
          ? ((c as XmlNode)['#text'] as string)
          : textContent(c as XmlNode)
      )
      .join('');
  }
  return '';
}

function firstAttr(node: XmlNode | null, name: string): string | undefined {
  return node ? attrs(node)[name] : undefined;
}

function allText(node: XmlNode): string {
  const name = nodeName(node);
  if (name === '#text') {
    return (node['#text'] as string) ?? '';
  }
  let text = '';
  for (const child of childNodes(node)) {
    text += allText(child);
  }
  return text;
}

class BodyReader {
  constructor(private readonly parts: OoxmlParts) {}

  readElements(nodes: XmlNode[]): DocElement[] {
    const out: DocElement[] = [];
    for (const node of nodes) {
      const el = this.readElement(node);
      if (el) {
        if (Array.isArray(el)) {
          out.push(...el);
        } else {
          out.push(el);
        }
      }
    }
    return out;
  }

  private readElement(node: XmlNode): DocElement | DocElement[] | null {
    const name = nodeName(node);
    switch (name) {
      case 'w:p':
        return this.readParagraph(node);
      case 'w:tbl':
        return this.readTable(node);
      case 'w:r':
        return this.readRun(node);
      case 'w:hyperlink':
        return this.readHyperlink(node);
      case 'w:bookmarkStart':
        return {
          type: 'bookmarkStart',
          name: firstAttr(node, 'w:name') ?? '',
        };
      case 'w:sdt': {
        const content = first(node, 'w:sdtContent');
        return content ? this.readElements(childNodes(content)) : null;
      }
      default:
        if (IGNORED_CONTAINER_ELEMENTS.has(name)) {
          return this.readElements(childNodes(node));
        }
        return null;
    }
  }

  private readParagraph(node: XmlNode): DocElement {
    const pPr = first(node, 'w:pPr');
    const styleId = firstAttr(pPr ? first(pPr, 'w:pStyle') : null, 'w:val');
    const style = styleId ? this.parts.styles.get(styleId) : undefined;
    if (styleId && !style) {
      this.parts.messages.push(
        warning(
          `paragraph style with ID ${styleId} was referenced but not defined in the document`
        )
      );
    }
    const children = this.readElements(childNodes(node));
    return {
      type: 'paragraph',
      styleId: styleId ?? null,
      styleName: style?.name ?? null,
      alignment: firstAttr(pPr ? first(pPr, 'w:jc') : null, 'w:val'),
      numbering: this.readNumbering(styleId, pPr),
      indent: this.readIndent(pPr ? first(pPr, 'w:ind') : null),
      attrs: this.readBottomBorder(pPr),
      children,
    };
  }

  private readIndent(ind: XmlNode | null): DocIndent | null {
    if (!ind) {
      return null;
    }
    const a = attrs(ind);
    return {
      start: a['w:start'] ?? a['w:left'],
      end: a['w:end'] ?? a['w:right'],
      firstLine: a['w:firstLine'],
      hanging: a['w:hanging'],
    };
  }

  private readBottomBorder(pPr: XmlNode | null): Record<string, string> | undefined {
    const pBdr = pPr ? first(pPr, 'w:pBdr') : null;
    if (!pBdr) {
      return undefined;
    }
    const bottom = first(pBdr, 'w:bottom');
    return bottom ? attrs(bottom) : undefined;
  }

  private readNumbering(
    styleId: string | undefined,
    pPr: XmlNode | null
  ): DocNumbering | null {
    const numPr = pPr ? first(pPr, 'w:numPr') : null;
    const numId = numPr
      ? firstAttr(first(numPr, 'w:numId'), 'w:val')
      : undefined;
    const ilvl = numPr ? firstAttr(first(numPr, 'w:ilvl'), 'w:val') : undefined;
    if (numId !== undefined) {
      return this.findLevel(numId, ilvl ?? '0', new Set());
    }
    if (styleId) {
      const level = this.findLevelByParagraphStyleId(styleId);
      if (level) {
        return level;
      }
    }
    if (numId !== undefined) {
      return this.findLevel(numId, '0', new Set());
    }
    return null;
  }

  private findLevel(
    numId: string,
    level: string,
    seen: Set<string>
  ): DocNumbering | null {
    if (seen.has(numId)) {
      return null;
    }
    seen.add(numId);
    const num = this.parts.numbering.nums.get(numId);
    if (!num) {
      return null;
    }
    const effectiveLevel = num.overrides.get(level) ?? level;
    const abstractNum = this.parts.numbering.abstractNums.get(num.abstractNumId);
    if (!abstractNum) {
      return null;
    }
    const lvl = abstractNum.levels.get(effectiveLevel);
    if (!lvl) {
      return null;
    }
    return {
      isOrdered: lvl.numFmt !== 'bullet' && lvl.numFmt !== 'none',
      level: effectiveLevel,
      symbol: lvl.lvlText,
      font: lvl.font,
      color: lvl.color ? `#${lvl.color}` : '',
    };
  }

  private findLevelByParagraphStyleId(styleId: string): DocNumbering | null {
    for (const abstractNum of this.parts.numbering.abstractNums.values()) {
      for (const [level, lvl] of abstractNum.levels) {
        if (lvl.paragraphStyleId === styleId) {
          const numId = this.findNumIdForAbstract(abstractNum);
          if (numId) {
            return this.findLevel(numId, level, new Set());
          }
        }
      }
    }
    return null;
  }

  private findNumIdForAbstract(target: AbstractNum): string | null {
    for (const [numId, num] of this.parts.numbering.nums) {
      if (this.parts.numbering.abstractNums.get(num.abstractNumId) === target) {
        return numId;
      }
    }
    return null;
  }

  private readRun(node: XmlNode): DocElement | null {
    const rPr = first(node, 'w:rPr');
    const children: DocElement[] = [];
    for (const child of childNodes(node)) {
      const name = nodeName(child);
      if (name === 'w:rPr') {
        continue;
      }
      const el = this.readRunChild(child);
      if (el) {
        children.push(...(Array.isArray(el) ? el : [el]));
      }
    }
    const props = this.readRunProperties(rPr, children);
    if (children.length === 0 && !props.styleId) {
      return null;
    }
    return { type: 'run', ...props, children };
  }

  private readRunChild(node: XmlNode): DocElement | DocElement[] | null {
    const name = nodeName(node);
    switch (name) {
      case 'w:t':
        return { type: 'text', value: textContent(node) };
      case 'w:tab':
        return { type: 'tab' };
      case 'w:br':
        return { type: 'break', breakType: firstAttr(node, 'w:type') };
      case 'w:drawing':
        return this.readDrawing(node);
      case 'w:pict':
        return this.readVmlChildren(node);
      case 'v:group':
      case 'v:rect':
      case 'v:oval':
        return this.readVmlChildren(node);
      case 'v:roundrect':
        return this.readVignette(node);
      case 'v:shape':
        return this.readVmlShape(node);
      case 'v:imagedata':
        return this.readImageData(node);
      case 'v:textbox':
        return this.readVmlTextbox(node);
      case 'w:txbxContent':
        return this.readElements(childNodes(node));
      case 'w:footnoteReference':
        return {
          type: 'noteReference',
          noteType: 'footnote',
          noteId: firstAttr(node, 'w:id') ?? '',
        };
      case 'w:endnoteReference':
        return {
          type: 'noteReference',
          noteType: 'endnote',
          noteId: firstAttr(node, 'w:id') ?? '',
        };
      case 'w:commentReference':
        return {
          type: 'commentReference',
          commentId: firstAttr(node, 'w:id') ?? '',
        };
      case 'w:noBreakHyphen':
        return { type: 'text', value: '‑' };
      case 'w:softHyphen':
        return { type: 'text', value: '­' };
      case 'w:sym': {
        const char = firstAttr(node, 'w:char');
        return char ? { type: 'text', value: String.fromCharCode(parseInt(char, 16)) } : null;
      }
      case 'w:fldChar':
      case 'w:instrText':
        return null;
      default:
        return null;
    }
  }

  private readRunProperties(
    rPr: XmlNode | null,
    children: DocElement[]
  ): Partial<DocElement> {
    const rStyle = rPr ? first(rPr, 'w:rStyle') : null;
    const styleId = firstAttr(rStyle, 'w:val');
    const style = styleId ? this.parts.styles.get(styleId) : undefined;
    if (styleId && !style) {
      this.parts.messages.push(
        warning(
          `run style with ID ${styleId} was referenced but not defined in the document`
        )
      );
    }
    const bool = (el: XmlNode | null): boolean => {
      if (!el) {
        return false;
      }
      const v = attrs(el)['w:val'];
      return v !== 'false' && v !== '0';
    };
    const sz = rPr ? first(rPr, 'w:sz') : null;
    const szVal = firstAttr(sz, 'w:val');
    const fontSize = szVal && /^\d+$/.test(szVal) ? parseInt(szVal, 10) / 2 : null;
    const props: Partial<DocElement> = {
      styleId: styleId ?? null,
      styleName: style?.name ?? null,
      verticalAlignment: firstAttr(rPr ? first(rPr, 'w:vertAlign') : null, 'w:val'),
      font: firstAttr(rPr ? first(rPr, 'w:rFonts') : null, 'w:ascii') ?? null,
      fontSize,
      isBold: bool(rPr ? first(rPr, 'w:b') : null),
      isUnderline: this.readUnderline(rPr ? first(rPr, 'w:u') : null),
      isItalic: bool(rPr ? first(rPr, 'w:i') : null),
      isStrikethrough: bool(rPr ? first(rPr, 'w:strike') : null),
      isAllCaps: bool(rPr ? first(rPr, 'w:caps') : null),
      isSmallCaps: bool(rPr ? first(rPr, 'w:smallCaps') : null),
      color: firstAttr(rPr ? first(rPr, 'w:color') : null, 'w:val') ?? null,
      isHighlight: bool(rPr ? first(rPr, 'w:highlight') : null),
      highlightColor: firstAttr(rPr ? first(rPr, 'w:highlight') : null, 'w:val'),
    };
    // Fork: reset run properties when the run is a lone image
    if (children.length <= 1 && children[0]?.type === 'image') {
      props.font = null;
      props.fontSize = null;
      props.isBold = false;
      props.isUnderline = false;
      props.isItalic = false;
      props.isStrikethrough = false;
      props.isAllCaps = false;
      props.isSmallCaps = false;
      props.color = null;
      props.isHighlight = null;
    }
    return props;
  }

  private readUnderline(u: XmlNode | null): boolean {
    if (!u) {
      return false;
    }
    const v = attrs(u)['w:val'];
    return v !== 'none' && v !== 'false' && v !== '0';
  }

  private readHyperlink(node: XmlNode): DocElement {
    const anchor = firstAttr(node, 'w:anchor');
    const relId = firstAttr(node, 'r:id');
    const rel = relId ? this.parts.relationships.get(relId) : undefined;
    const children = this.readElements(childNodes(node));
    return {
      type: 'hyperlink',
      href: rel?.target,
      anchor,
      targetFrame: firstAttr(node, 'w:tgtFrame'),
      children,
    };
  }

  private readVmlChildren(node: XmlNode): DocElement[] {
    const out: DocElement[] = [];
    for (const child of childNodes(node)) {
      const el = this.readRunChild(child);
      if (el) {
        out.push(...(Array.isArray(el) ? el : [el]));
      }
    }
    return out;
  }

  private readVmlShape(node: XmlNode): DocElement[] {
    // Fork: propagate shape attrs onto the contained v:textbox as `textbox`
    const shapeAttrs = attrs(node);
    const textbox = first(node, 'v:textbox');
    if (textbox) {
      const existing = textbox[':@'] as Record<string, unknown> | undefined;
      textbox[':@'] = {
        ...(existing ?? {}),
        '@_textbox': shapeAttrs,
      };
    }
    const children = this.readVmlChildren(node);
    const id = shapeAttrs['id'] ?? '';
    if (id.includes('Pic')) {
      const style = shapeAttrs['style'] ?? '';
      let width = '';
      let height = '';
      for (const part of style.split(';')) {
        if (part.startsWith('width')) {
          width = `width:${twipToPoint(part.split(':')[1])};`;
        } else if (part.startsWith('height')) {
          height = `height:${twipToPoint(part.split(':')[1])};`;
        }
      }
      for (const child of children) {
        if (child.type === 'image') {
          child.attributes = {
            ...(child.attributes ?? {}),
            style: width + height,
          };
        }
      }
      return [
        {
          type: 'paragraph',
          children,
          attributes: { style: width + height },
        },
      ];
    }
    return children;
  }

  private readVmlTextbox(node: XmlNode): DocElement[] {
    const tbAttrs = attrs(node);
    const parentAttrs = tbAttrs['textbox'] as unknown as Record<string, string> | undefined;
    const children = this.readVmlChildren(node);
    if (parentAttrs) {
      let txtBoxStyle = '';
      if (parentAttrs['fillcolor']) {
        txtBoxStyle = `background-color:${parentAttrs['fillcolor'].split(' ')[0]};`;
      }
      if (parentAttrs['strokeweight']) {
        const strokeColor = (parentAttrs['strokecolor'] ?? 'black').split(' ')[0];
        txtBoxStyle += `border:${parentAttrs['strokeweight']} solid ${strokeColor};`;
      }
      const style =
        txtBoxStyle !== ''
          ? `display:inline-block;${txtBoxStyle}`
          : 'border: 1px solid black;display:inline-block;';
      return [
        {
          type: 'paragraph',
          children,
          attributes: { style },
        },
      ];
    }
    return children;
  }

  private readVignette(node: XmlNode): DocElement {
    const a = attrs(node);
    let fillcolor = a['fillcolor'] ?? '#DCE6F2';
    const bracketIndex = fillcolor.indexOf('[');
    fillcolor = (bracketIndex !== -1 ? fillcolor.substring(0, bracketIndex) : fillcolor).trim();
    const arcsize = a['arcsize'] ?? '0.0967592592592593';
    const stroke = first(node, 'v:stroke');
    const strokeAttrs = stroke ? attrs(stroke) : {};
    const strokeWeight = strokeAttrs['weight'] ?? '1pt';
    const strokeColor = strokeAttrs['color'] ?? '#17375E';
    const fill = first(node, 'v:fill');
    const fillOn = fill ? attrs(fill)['on'] !== 'f' : true;
    let width = '';
    let height = '';
    for (const part of (a['style'] ?? '').split(';')) {
      if (part.startsWith('width')) {
        width = part.split(':')[1]?.trim() ?? '';
      } else if (part.startsWith('height')) {
        height = part.split(':')[1]?.trim() ?? '';
      }
    }
    let vignetteStyle = '';
    if (fillOn && fillcolor !== 'none') {
      vignetteStyle += `background-color:${fillcolor};`;
    }
    if (strokeWeight !== '0pt') {
      vignetteStyle += `border:${strokeWeight} solid ${strokeColor};`;
    }
    let borderRadiusValue = '15px';
    const arcsizeNum = parseFloat(arcsize);
    if (!Number.isNaN(arcsizeNum) && arcsizeNum > 0) {
      borderRadiusValue = `${Math.round(arcsizeNum * 200)}px`;
    }
    vignetteStyle += `border-radius:${borderRadiusValue};`;
    if (width) {
      vignetteStyle += `width:${width};`;
    }
    if (height) {
      vignetteStyle += `min-height:${height};`;
    }
    vignetteStyle += 'padding:15px;margin:10px 0;display:block;box-sizing:border-box;';
    return {
      type: 'paragraph',
      children: this.readVmlChildren(node),
      styleId: null,
      styleName: 'vignette',
      numbering: null,
      attributes: { style: vignetteStyle, class: 'vignette-box' },
    };
  }

  private readDrawing(node: XmlNode): DocElement | null {
    const blip = findFirst(node, 'a:blip');
    const relId = blip ? firstAttr(blip, 'r:embed') ?? firstAttr(blip, 'r:link') : undefined;
    const docPr = findFirst(node, 'wp:docPr');
    const descr = docPr ? firstAttr(docPr, 'descr') : undefined;
    const title = docPr ? firstAttr(docPr, 'title') : undefined;
    const altText = descr && descr.trim() !== '' ? descr : title;
    if (!relId) {
      return null;
    }
    return this.lookupImage(relId, altText);
  }

  private readImageData(node: XmlNode): DocElement | null {
    const relId = firstAttr(node, 'r:id') ?? firstAttr(node, 'o:relid');
    if (!relId) {
      this.parts.messages.push(
        warning('A v:imagedata element without a relationship ID was ignored')
      );
      return null;
    }
    const img = this.lookupImage(relId, firstAttr(node, 'o:title'));
    if (img) {
      const imgId = attrs(node)['id'];
      if (imgId) {
        img.id = imgId;
      }
      const style = attrs(node)['style'];
      if (style) {
        img.attributes = { ...(img.attributes ?? {}), style };
      }
    }
    return img;
  }

  private lookupImage(relId: string, altText?: string): DocElement | null {
    const media = this.parts.media.get(relId);
    if (!media) {
      this.parts.messages.push(
        warning(`Image with relationship id ${relId} was not found in the document`)
      );
      return null;
    }
    return {
      type: 'image',
      contentType: media.contentType,
      altText,
      imageData: media.data,
    };
  }

  private readTable(node: XmlNode): DocElement {
    const tblPr = first(node, 'w:tblPr');
    const isCusTable =
      attrs(node)['isCusTbl'] === 'true' ||
      (tblPr ? attrs(first(tblPr, 'w:tblStyle') ?? {})['isCusTbl'] : undefined) === 'true';
    const rows: DocElement[] = [];
    for (const child of childNodes(node)) {
      if (nodeName(child) === 'w:tr') {
        rows.push(this.readTableRow(child));
      }
    }
    this.resolveVerticalMerges(rows);
    return { type: 'table', isCusTable, children: rows };
  }

  private readTableRow(node: XmlNode): DocElement {
    const trPr = first(node, 'w:trPr');
    const isHeader = !!first(trPr ?? {}, 'w:tblHeader');
    const cells: DocElement[] = [];
    for (const child of childNodes(node)) {
      if (nodeName(child) === 'w:tc') {
        cells.push(this.readTableCell(child));
      }
    }
    return { type: 'tableRow', isHeader, children: cells };
  }

  private readTableCell(node: XmlNode): DocElement {
    const tcPr = first(node, 'w:tcPr');
    const gridSpan = tcPr ? first(tcPr, 'w:gridSpan') : null;
    const vMerge = tcPr ? first(tcPr, 'w:vMerge') : null;
    const isLogoImg = tcPr ? attrs(tcPr)['isLogoImg'] === 'true' : false;
    const vMergeVal = vMerge ? attrs(vMerge)['w:val'] ?? 'continue' : undefined;
    const children = this.readElements(childNodes(node));
    // LC-Center id propagates from the contained textbox shape
    let cellId: string | undefined;
    const tb = findFirst(node, 'v:textbox');
    if (tb && attrs(tb)['id'] === 'LC-Center') {
      cellId = 'LC-Center';
    }
    return {
      type: 'tableCell',
      colSpan: parseInt(firstAttr(gridSpan, 'w:val') ?? '1', 10),
      rowSpan: 1,
      isLogoImg,
      id: cellId,
      vMerge: vMergeVal,
      children,
    };
  }

  private resolveVerticalMerges(rows: DocElement[]): void {
    const origins = new Map<number, DocElement>();
    for (const row of rows) {
      let gridCol = 0;
      for (const cell of row.children ?? []) {
        const span = cell.colSpan ?? 1;
        if (cell.vMerge === 'continue') {
          const origin = origins.get(gridCol);
          if (origin) {
            origin.rowSpan = (origin.rowSpan ?? 1) + 1;
            cell.rowSpan = 0; // converter skips it
          }
        } else {
          for (let g = gridCol; g < gridCol + span; g++) {
            origins.set(g, cell);
          }
        }
        gridCol += span;
      }
    }
  }

}

export function parseXml(xml: string): XmlNode {
  const parser = new XMLParser(XML_OPTIONS);
  // preserveOrder yields {tagName: children, ':@': attrs} nodes; wrap the
  // root list in a synthetic element so findFirst/childNodes stay uniform.
  return { '#root': parser.parse(xml) as XmlNode[] };
}

export function readStyles(stylesXml: XmlNode | null): Map<string, { name: string; numId?: string }> {
  const styles = new Map<string, { name: string; numId?: string }>();
  if (!stylesXml) {
    return styles;
  }
  const root = findFirst(stylesXml, 'w:styles');
  if (!root) {
    return styles;
  }
  for (const child of childNodes(root)) {
    if (nodeName(child) !== 'w:style') {
      continue;
    }
    const styleId = attrs(child)['w:styleId'];
    const name = firstAttr(first(child, 'w:name'), 'w:val');
    if (styleId) {
      styles.set(styleId, { name: name ?? styleId });
    }
  }
  return styles;
}

export function readNumbering(numberingXml: XmlNode | null): NumberingIndex {
  const index: NumberingIndex = {
    nums: new Map(),
    abstractNums: new Map(),
  };
  if (!numberingXml) {
    return index;
  }
  const root = findFirst(numberingXml, 'w:numbering');
  if (!root) {
    return index;
  }
  for (const child of childNodes(root)) {
    const name = nodeName(child);
    if (name === 'w:abstractNum') {
      const id = attrs(child)['w:abstractNumId'];
      const levels = new Map<string, NumberingLevel>();
      for (const lvl of childNodes(child)) {
        if (nodeName(lvl) !== 'w:lvl') {
          continue;
        }
        const ilvl = attrs(lvl)['w:ilvl'] ?? '0';
        const rPr = first(lvl, 'w:rPr');
        levels.set(ilvl, {
          numFmt: firstAttr(first(lvl, 'w:numFmt'), 'w:val') ?? 'decimal',
          lvlText: firstAttr(first(lvl, 'w:lvlText'), 'w:val') ?? '',
          font: firstAttr(rPr ? first(rPr, 'w:rFonts') : null, 'w:ascii') ?? '',
          color: firstAttr(rPr ? first(rPr, 'w:color') : null, 'w:val') ?? '',
          paragraphStyleId: firstAttr(first(lvl, 'w:pStyle'), 'w:val'),
        });
      }
      if (id) {
        index.abstractNums.set(id, { levels });
      }
    } else if (name === 'w:num') {
      const numId = attrs(child)['w:numId'];
      const abstractNumId = firstAttr(first(child, 'w:abstractNumId'), 'w:val');
      const overrides = new Map<string, string>();
      for (const o of childNodes(child)) {
        if (nodeName(o) === 'w:lvlOverride') {
          const ilvl = attrs(o)['w:ilvl'];
          const lvl = first(o, 'w:lvl');
          if (ilvl && lvl) {
            overrides.set(ilvl, ilvl);
          }
        }
      }
      if (numId && abstractNumId) {
        index.nums.set(numId, { abstractNumId, overrides });
      }
    }
  }
  return index;
}

export function readRelationships(
  relsXml: XmlNode | null
): Map<string, { target: string; type: string }> {
  const rels = new Map<string, { target: string; type: string }>();
  if (!relsXml) {
    return rels;
  }
  const walk = (node: XmlNode): void => {
    for (const child of childNodes(node)) {
      const a = attrs(child);
      if (a['Id'] && a['Target']) {
        rels.set(a['Id'], { target: a['Target'], type: a['Type'] ?? '' });
      }
      walk(child);
    }
  };
  walk(relsXml);
  return rels;
}

export function readNotes(
  notesXml: XmlNode | null,
  tagName: string
): Map<string, XmlNode[]> {
  const notes = new Map<string, XmlNode[]>();
  if (!notesXml) {
    return notes;
  }
  const root =
    findFirst(notesXml, 'w:footnotes') ?? findFirst(notesXml, 'w:endnotes');
  if (!root) {
    return notes;
  }
  for (const child of childNodes(root)) {
    if (nodeName(child) === tagName) {
      const id = attrs(child)['w:id'];
      if (id && parseInt(id, 10) >= 0) {
        notes.set(id, childNodes(child));
      }
    }
  }
  return notes;
}

export function readComments(
  commentsXml: XmlNode | null
): Map<string, { authorInitials: string; children: XmlNode[] }> {
  const comments = new Map<string, { authorInitials: string; children: XmlNode[] }>();
  if (!commentsXml) {
    return comments;
  }
  const root = findFirst(commentsXml, 'w:comments');
  if (!root) {
    return comments;
  }
  for (const child of childNodes(root)) {
    if (nodeName(child) === 'w:comment') {
      const a = attrs(child);
      const id = a['w:id'];
      if (id) {
        comments.set(id, {
          authorInitials: a['w:initials'] ?? '',
          children: childNodes(child),
        });
      }
    }
  }
  return comments;
}

/**
 * Convert the XML children of a w:footnote/w:endnote/w:comment element into
 * the intermediate element model (shares the same BodyReader rules).
 * @param nodes - XML child nodes of the note element
 * @param parts - the same OoxmlParts bag used for the main document
 * @returns element array for the note body
 */
export function readNoteChildren(nodes: XmlNode[], parts: OoxmlParts): DocElement[] {
  const reader = new BodyReader(parts);
  return reader.readElements(nodes);
}
