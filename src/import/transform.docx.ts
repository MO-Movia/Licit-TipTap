/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import type { Message, MessageSink } from './types';
import {
  parseXml,
  readNoteChildren,
  type DocElement,
  readComments,
  readNotes,
  readNumbering,
  readOoxmlParts,
  readRelationships,
  readStyles,
} from './docx/ooxml-reader';
import { documentToHtml } from './docx/html-converter';

interface DocumentElement {
  type: string;
  children?: DocumentElement[];
  value?: string;
  numbering?: {
    isOrdered: boolean;
    symbol?: string;
  } | null;
  indent?: null;
  styleId?: string;
  styleName?: string;
}

const SpecialCharacters =
  /[\u{1f300}-\u{1f5ff}\u{1f900}-\u{1f9ff}\u{1f600}-\u{1f64f}\u{1f680}-\u{1f6ff}\u{2600}-\u{26ff}\u{2700}-\u{27bf}\u{1f191}-\u{1f251}\u{1f004}\u{1f0cf}\u{1f170}-\u{1f171}\u{1f17e}-\u{1f17f}\u{1f18e}\u{3030}\u{2b50}\u{2b55}\u{2934}-\u{2935}\u{2b05}-\u{2b07}\u{2b1b}-\u{2b1c}\u{3297}\u{3299}\u{303d}\u{00a9}\u{00ae}\u{2122}\u{23f3}\u{24c2}\u{23e9}-\u{23ef}\u{25b6}\u{23f8}-\u{23fa}]/gu;

const CONTENT_TYPES: Record<string, string> = {
  png: 'image/png',
  gif: 'image/gif',
  jpeg: 'image/jpeg',
  jpg: 'image/jpeg',
  svg: 'image/svg+xml',
  tiff: 'image/tiff',
  tif: 'image/tiff',
  bmp: 'image/x-bmp',
  emf: 'image/x-emf',
  wmf: 'image/x-wmf',
};

export class DocxTransformer {
  constructor(
    private readonly docType: string,
    public readonly messagesSink?: MessageSink
  ) {}

  public async transform(arrayBuffer: ArrayBuffer): Promise<Document> {
    // JSZip is large — load it only when needed.
    const { default: JSZip } = await import('jszip');
    // Wrap in a Uint8Array so callers from another realm (e.g. node:buffer
    // File under jsdom) still satisfy JSZip's instanceof type checks.
    const zip = await JSZip.loadAsync(new Uint8Array(arrayBuffer));

    const readPart = async (path: string): Promise<string | null> => {
      const file = zip.file(path);
      return file ? file.async('string') : null;
    };

    const relsXml = await readPart('word/_rels/document.xml.rels');
    const relationships = readRelationships(relsXml ? parseXml(relsXml) : null);

    // Media parts: resolve via relationships targeting word/media/*
    const media = new Map<string, { contentType: string; data: Uint8Array }>();
    for (const [id, rel] of relationships) {
      if (rel.type.endsWith('/image')) {
        const path = rel.target.startsWith('/')
          ? rel.target.slice(1)
          : `word/${rel.target}`;
        const file = zip.file(path);
        if (file) {
          const ext = path.split('.').pop()?.toLowerCase() ?? '';
          media.set(id, {
            contentType: CONTENT_TYPES[ext] ?? 'image/png',
            data: await file.async('uint8array'),
          });
        }
      }
    }

    const docXml = await readPart('word/document.xml');
    if (!docXml) {
      throw new Error('word/document.xml not found in docx');
    }
    const stylesXml = await readPart('word/styles.xml');
    const numberingXml = await readPart('word/numbering.xml');
    const footnotesXml = await readPart('word/footnotes.xml');
    const endnotesXml = await readPart('word/endnotes.xml');
    const commentsXml = await readPart('word/comments.xml');

    const messages: Message[] = [];
    const footnotes = readNotes(footnotesXml ? parseXml(footnotesXml) : null, 'w:footnote');
    const endnotes = readNotes(endnotesXml ? parseXml(endnotesXml) : null, 'w:endnote');
    const comments = readComments(commentsXml ? parseXml(commentsXml) : null);

    const parts = {
      document: parseXml(docXml),
      styles: readStyles(stylesXml ? parseXml(stylesXml) : null),
      numbering: readNumbering(numberingXml ? parseXml(numberingXml) : null),
      relationships,
      media,
      footnotes,
      endnotes,
      comments,
      messages,
    };

    const model = readOoxmlParts(parts);
    const transformed = this.transformElement(
      model as unknown as DocumentElement
    ) as unknown as DocElement;

    const { html, messages: htmlMessages } = documentToHtml(
      transformed,
      (noteType, noteId) => {
        const source = noteType === 'footnote' ? footnotes : endnotes;
        const nodes = source.get(noteId);
        return nodes ? readNoteChildren(nodes, parts) : null;
      },
      (commentId) => {
        const comment = comments.get(commentId);
        return comment
          ? {
              commentId,
              authorInitials: comment.authorInitials,
              body: readNoteChildren(comment.children, parts),
            }
          : null;
      }
    );

    for (const m of [...messages, ...htmlMessages]) {
      this.messagesSink?.(m.type, m.message);
    }

    return new DOMParser().parseFromString(html, 'text/html');
  }

  private transformElement(element: DocumentElement): DocumentElement {
    if (
      element.numbering &&
      'isOrdered' in element.numbering &&
      !element.numbering.isOrdered
    ) {
      if ('Non Specific' === this.docType) {
        element = this.transformNonAFDPBullets(element);
      } else {
        element = this.transformBullets(element);
      }
    }

    if (element.type === 'paragraph') {
      if ('Non Specific' !== this.docType) {
        element = this.transSubBullets(element);
      }
    }

    const elementChildren = element.children ?? [];
    if (elementChildren.length > 0) {
      const docElements = elementChildren.filter(
        (c): c is DocumentElement => 'type' in c
      );
      if (docElements.length > 0) {
        const children = docElements.map((c) => this.transformElement(c));
        element = { ...element, children };
      }
    }

    return element;
  }

  /* Method to transform bullets */
  private transformBullets(element: DocumentElement): DocumentElement {
    const undefinedCharacter = '?';

    element = {
      ...element,
      indent: null,
      numbering: null,
      styleId: 'AFDP Bullet',
      styleName: 'AFDP Bullet',
    };

    if (
      element.children &&
      element.children.length > 0 &&
      element.children[0] &&
      'type' in element.children[0] &&
      element.children[0].children &&
      element.children[0].children.length > 0
    ) {
      const childCharcter = element.children[0].children[0];
      if (
        'value' in childCharcter &&
        childCharcter.value &&
        (SpecialCharacters.test(childCharcter.value) ||
          undefinedCharacter === childCharcter.value.trim())
      ) {
        element.children.splice(0, 1);
        element = {
          ...element,
          indent: null,
          numbering: null,
          styleId: 'AFDP Sub-bullet',
          styleName: 'AFDP Sub-bullet',
        };
      }
    }

    return element;
  }

  /* Method to transform Non AFDP bullets */
  private transformNonAFDPBullets(element: DocumentElement): DocumentElement {
    const undefinedCharacter = '?';

    element = {
      ...element,
      numbering: {
        isOrdered: element.numbering?.isOrdered ?? false,
        symbol: '',
      },
    };

    if (element?.children?.[0]?.children?.[0]) {
      const childCharcter = element.children[0].children[0];
      if (
        childCharcter?.value &&
        (SpecialCharacters.test(childCharcter.value) ||
          undefinedCharacter === childCharcter.value.trim())
      ) {
        element.children.splice(0, 1);
        element = {
          ...element,
          numbering: {
            isOrdered: element.numbering?.isOrdered ?? false,
            symbol: '',
          },
        };
      }
    }

    return element;
  }

  /* Method to transform Sub bullets */
  private transSubBullets(element: DocumentElement): DocumentElement {
    element.children ??= [];
    for (const child of element.children) {
      if ('type' in child && child.type === 'run') {
        child.children ??= [];
        for (const textChild of child.children) {
          if ('value' in textChild) {
            // Ensure it's a TextElement
            this.getElement(element, textChild);
          }
        }
      }
    }

    return element;
  }

  getElement(
    element: DocumentElement,
    textChild: DocumentElement
  ): void {
    const undefinedCharacters = ['✪', '', '', '✪✪'];
    const bulletLimit = element.numbering ? 1 : 2;
    let bulletsCount = 0;

    const trimmedValue = textChild.value?.trim() ?? '';
    if (undefinedCharacters.includes(trimmedValue)) {
      bulletsCount += trimmedValue.length;
      element.styleId =
        element.styleId === 'AFDP Bullet' ||
        element.styleId === 'AFDP Sub-bullet' ||
        trimmedValue.length === 2
          ? 'AFDP Sub-bullet'
          : 'AFDP Bullet';
      element.styleName = element.styleId;
      textChild.value = '';
      if (bulletsCount > bulletLimit) {
        element.styleId = 'Normal';
        this.messagesSink?.('Warning', 'More than 2 bullet format detected.');
      }
    }
  }
}


