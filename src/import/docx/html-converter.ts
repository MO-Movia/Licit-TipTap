/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import type { DocElement } from './ooxml-reader';
import type { Message } from '../types';

/** Paragraph styleNames dropped entirely (mammoth styleMap `=> !`). */
const DROPPED_STYLES = new Set([
  'toc 1',
  'toc 2',
  'TOC 1',
  'TOC 2',
  'TOC 3',
  'TOC Heading',
]);

/** Paragraph styleNames remapped to a fixed class (mammoth styleMap). */
const CLASS_REMAP: Record<string, string> = {
  Default: 'Normal',
  'List Paragraph': 'List-style',
};

const NOTE_ORDER: Record<string, number> = { footnote: 0, endnote: 1 };

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function attrsToString(attributes: Record<string, string>): string {
  return Object.entries(attributes)
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => ` ${k}="${escapeHtml(v)}"`)
    .join('');
}

interface Note {
  noteType: string;
  noteId: string;
  body: DocElement[];
}

interface Comment {
  commentId: string;
  authorInitials: string;
  body: DocElement[];
}

export interface HtmlConversionResult {
  html: string;
  messages: Message[];
}

/**
 * Convert the intermediate document model into the HTML string contract the
 * @modusoperandi/mammoth fork produced (and LicitConverter consumes).
 * @param doc - root document element from readOoxmlParts
 * @param resolveNotes - resolves a note reference to its body elements
 * @param resolveComment - resolves a comment reference to its body elements
 * @returns html string + collected warning messages
 */
export function documentToHtml(
  doc: DocElement,
  resolveNotes: (noteType: string, noteId: string) => DocElement[] | null,
  resolveComment: (commentId: string) => Comment | null
): HtmlConversionResult {
  const messages: Message[] = [];
  const noteReferences: { noteType: string; noteId: string }[] = [];
  const referencedComments: { label: string; comment: Comment }[] = [];
  let noteNumber = 1;

  const warn = (message: string): void => {
    messages.push({ type: 'warning', message });
  };

  const convertElements = (elements: DocElement[], context: { isTableHeader: boolean }): string => {
    return elements.map((el) => convertElement(el, context)).join('');
  };

  const convertElement = (
    element: DocElement,
    context: { isTableHeader: boolean }
  ): string => {
    switch (element.type) {
      case 'paragraph':
        return convertParagraph(element, context);
      case 'run':
        return convertRun(element, context);
      case 'text':
        return escapeHtml(element.value ?? '');
      case 'tab':
        return '\t';
      case 'break':
        return element.breakType === 'textWrapping' || element.breakType === undefined
          ? '<br>'
          : '';
      case 'hyperlink': {
        const href = element.anchor ? `#${element.anchor}` : element.href;
        const attributes: Record<string, string> = {};
        if (href) {
          attributes.href = href;
        }
        if (element.color) {
          attributes.color = element.color;
        }
        if (element.targetFrame != null) {
          attributes.target = element.targetFrame;
        }
        return `<a${attrsToString(attributes)}>${convertElements(
          element.children ?? [],
          context
        )}</a>`;
      }
      case 'checkbox': {
        const checked = element.value === 'true' ? ' checked="checked"' : '';
        return `<input type="checkbox"${checked}>`;
      }
      case 'bookmarkStart':
        return `<a id="${escapeHtml(element.name ?? '')}"></a>`;
      case 'noteReference': {
        noteReferences.push({ noteType: element.noteType ?? '', noteId: element.noteId ?? '' });
        const num = noteNumber++;
        const refAttrs: Record<string, string> = { id: `${element.noteType}-${element.noteId}` };
        const supAttrs = element.noteType === 'footnote' ? ` id="infoIcon"` : '';
        return `<sup${supAttrs}><span${attrsToString(refAttrs)}>[${num}]</span></sup>`;
      }
      case 'image': {
        const base64 = element.imageData ? toBase64(element.imageData) : '';
        const src = `data:${element.contentType};base64,${base64}`;
        const attributes: Record<string, string> = { src };
        if (element.id) {
          attributes.id = element.id;
        }
        if (element.altText) {
          attributes.alt = element.altText;
        }
        if (element.attributes?.['style']) {
          attributes.style = element.attributes['style'];
        }
        return `<img${attrsToString(attributes)}>`;
      }
      case 'table':
        return convertTable(element, context);
      case 'tableRow':
        return `<tr>${convertElements(element.children ?? [], context)}</tr>`;
      case 'tableCell': {
        if (element.rowSpan === 0) {
          return '';
        }
        const tagName = context.isTableHeader ? 'th' : 'td';
        const attributes: Record<string, string> = {};
        if ((element.colSpan ?? 1) !== 1) {
          attributes.colspan = String(element.colSpan);
        }
        if ((element.rowSpan ?? 1) > 1) {
          attributes.rowspan = String(element.rowSpan);
        }
        if (element.isLogoImg) {
          attributes.style = 'mix-blend-mode: multiply;';
        }
        if (element.id) {
          attributes.id = element.id;
        }
        return `<${tagName}${attrsToString(attributes)}>${convertElements(
          element.children ?? [],
          context
        )}</${tagName}>`;
      }
      case 'commentReference': {
        const comment = resolveComment(element.commentId ?? '');
        if (!comment) {
          return '';
        }
        const count = referencedComments.length + 1;
        const label = `[${comment.authorInitials}${count}]`;
        referencedComments.push({ label, comment });
        return `<sup><a href="#comment-${escapeHtml(element.commentId ?? '')}">${escapeHtml(
          label
        )}</a></sup>`;
      }
      default:
        return convertElements(element.children ?? [], context);
    }
  };

  const convertParagraph = (
    element: DocElement,
    context: { isTableHeader: boolean }
  ): string => {
    const styleName = element.styleName;
    if (styleName && DROPPED_STYLES.has(styleName)) {
      return '';
    }
    // Numbering symbol injection (moInjectNumberingSymbol)
    const children = [...(element.children ?? [])];
    if (element.numbering && !element.numbering.isOrdered) {
      children.unshift({
        type: 'run',
        children: [{ type: 'text', value: element.numbering.symbol ?? '' }],
        font: element.numbering.font,
        color: element.numbering.color,
      });
    }
    const content = convertElements(children, context);
    if (content === '') {
      return ''; // ignoreEmptyParagraphs
    }
    // styleMap: Default→p.Normal, List Paragraph→p.List-style
    let classAttr = styleName ? CLASS_REMAP[styleName] : undefined;
    const tagAttributes: Record<string, string> = {};
    // ListParagraph indent attrs (moAdjustParagraphTag)
    if (
      element.styleId === 'ListParagraph' &&
      element.numbering &&
      element.numbering.level !== undefined
    ) {
      const level = parseInt(element.numbering.level, 10);
      tagAttributes['data-indent'] = String(level);
      tagAttributes['list-style-level'] = String(level + 1);
    }
    if (element.alignment) {
      tagAttributes.align = element.alignment;
    }
    let effectiveStyleName = styleName;
    if (element.styleId === 'Chapter Header') {
      effectiveStyleName = 'Chapter Header';
    }
    if (effectiveStyleName) {
      if (effectiveStyleName === 'heading 1') {
        classAttr = 'Chapter Header';
      } else if (element.styleId === 'Heading2') {
        classAttr = 'Header 2';
      } else if (element.styleId === 'ListParagraph') {
        classAttr = 'List-style';
      } else {
        classAttr = classAttr ?? effectiveStyleName;
      }
      tagAttributes['classname'] = effectiveStyleName;
      if (element.styleId === 'Heading2') {
        tagAttributes['classname'] = 'Header 2';
      } else if (element.styleId === 'ListParagraph') {
        tagAttributes['classname'] = 'List-style';
      }
    }
    if (classAttr) {
      tagAttributes['class'] = classAttr;
    }
    // Heading styleIds emit heading tags
    let tag = 'p';
    const headingMatch = element.styleId?.match(/^Heading([1-6])$/);
    if (headingMatch) {
      tag = `h${headingMatch[1]}`;
    }
    // attributes.style → span wrapper, attributes.name === 'group' → div
    if (element.attributes && element.attributes['style']) {
      return `<span${attrsToString(element.attributes)}>${content}</span>`;
    }
    if (element.attributes && element.attributes['name'] === 'group') {
      return `<div${attrsToString(element.attributes)}>${content}</div>`;
    }
    let out = `<${tag}${attrsToString(tagAttributes)}>${content}</${tag}>`;
    // Bottom border → trailing hr (moParagraphSuffix)
    if (element.attrs && children.length > 0) {
      const hrColor = element.attrs['w:color'] === 'auto' || !element.attrs['w:color']
        ? '#000000'
        : element.attrs['w:color'];
      out += `<hr color="${escapeHtml(hrColor)}">`;
    }
    return out;
  };

  const convertRun = (
    run: DocElement,
    context: { isTableHeader: boolean }
  ): string => {
    // Propagate run color to contained hyperlinks (moPropagateRunColor)
    for (const child of run.children ?? []) {
      if (child.type === 'hyperlink' && run.color) {
        child.color = run.color;
      }
    }
    let inner = (): string => convertElements(run.children ?? [], context);
    const wrap = (tag: string): void => {
      const prev = inner;
      inner = () => `<${tag}>${prev()}</${tag}>`;
    };
    // Order matches the fork: smallCaps, allCaps (dropped — no default tag),
    // strikethrough, underline, subscript, superscript, italic, bold, highlight
    if (run.isStrikethrough) {
      wrap('s');
    }
    if (run.isUnderline) {
      wrap('u');
    }
    if (run.verticalAlignment === 'subscript') {
      wrap('sub');
    }
    if (
      run.verticalAlignment === 'superscript' &&
      run.children?.[0]?.type === 'text'
    ) {
      wrap('sup');
    }
    if (run.isItalic) {
      wrap('em');
    }
    if (run.isBold) {
      wrap('strong');
    }
    if (run.isHighlight || run.color) {
      const prev = inner;
      const color = run.color ?? '#000';
      inner = () =>
        `<mark-text-highlight highlight-color="${escapeHtml(
          run.highlightColor ?? ''
        )}" color="${escapeHtml(color)}">${prev()}</mark-text-highlight>`;
    }
    if (run.styleId) {
      warn(`Unrecognised run style: '${run.styleName ?? ''}' (Style ID: ${run.styleId})`);
    }
    return inner();
  };

  const convertTable = (
    element: DocElement,
    _context: { isTableHeader: boolean }
  ): string => {
    const rows = element.children ?? [];
    const bodyIndex = rows.findIndex((row) => !row.isHeader);
    const tableAttrs: Record<string, string> = {
      style: element.isCusTable
        ? 'border-collapse:collapse;background-color:#d8d8d8;'
        : 'border-collapse:collapse',
      border: '1px solid #000000',
    };
    let inner: string;
    if (bodyIndex <= 0) {
      inner = convertElements(rows, { isTableHeader: false });
    } else {
      const headRows = convertElements(rows.slice(0, bodyIndex), { isTableHeader: true });
      const bodyRows = convertElements(rows.slice(bodyIndex), { isTableHeader: false });
      inner = `<thead>${headRows}</thead><tbody>${bodyRows}</tbody>`;
    }
    return `<table${attrsToString(tableAttrs)}>${inner}</table>`;
  };

  const convertNote = (note: Note): string => {
    const body = convertElements(note.body, { isTableHeader: false });
    return `<li id="${escapeHtml(`${note.noteType}-${note.noteId}`)}">${body}<p> </p></li>`;
  };

  const children = convertElements(doc.children ?? [], { isTableHeader: false });

  // Resolve notes (footnotes → ol#infoIcon, endnotes → ol#endNotes)
  const sortedRefs = [...noteReferences].sort(
    (a, b) => (NOTE_ORDER[a.noteType] ?? 2) - (NOTE_ORDER[b.noteType] ?? 2)
  );
  const footnotesHtml: string[] = [];
  const endnotesHtml: string[] = [];
  for (const ref of sortedRefs) {
    const body = resolveNotes(ref.noteType, ref.noteId);
    if (!body) {
      continue;
    }
    const html = convertNote({ noteType: ref.noteType, noteId: ref.noteId, body });
    if (ref.noteType === 'footnote') {
      footnotesHtml.push(html);
    } else {
      endnotesHtml.push(html);
    }
  }

  const commentsHtml = referencedComments
    .map(
      ({ label, comment }) =>
        `<dt>${escapeHtml(label)}</dt><dd><a id="comment-${escapeHtml(
          comment.commentId
        )}"></a>${convertElements(comment.body, { isTableHeader: false })}</dd>`
    )
    .join('');

  const html =
    children +
    `<ol id="infoIcon">${footnotesHtml.join('')}</ol>` +
    `<ol id="endNotes">${endnotesHtml.join('')}</ol>` +
    `<dl>${commentsHtml}</dl>`;

  return { html, messages };
}

function toBase64(data: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(data).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < data.length; i += chunkSize) {
    binary += String.fromCharCode(...data.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}
