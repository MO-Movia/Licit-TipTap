/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import type { LicitDocumentJSON } from './licit-elements';
import {
  asTransformConfig,
  LicitConverter,
  type StyleInfo,
} from './licit-transform';
import { DocxTransformer } from './transform.docx';
import { parseFrameMakerHTM5Zip } from './transform.zip';
import { applyImageSize, updateSource } from './transform.utils';
import type { MessageSink } from './types';

export interface ImportOptions {
  /**
   * Source-document classification (e.g. 'LCSP', 'Non Specific'). Drives the
   * AFDP bullet policy in the DOCX transform. Defaults to 'Non Specific'.
   */
  docType?: string;
  /** Custom styles merged into the converter (same as TransformConfig). */
  customStyles?: StyleInfo[];
  /** Base URL for imported class styles (same as TransformConfig). */
  customStylesUrl?: string;
  /** Character replacements applied while converting. */
  replacementChars?: { find: string; replace: string }[];
  /** Enables replacementChars substitution. */
  replaceCharacters?: boolean;
  /** Strips leading section numbers from headings. */
  stripSectionNumbers?: boolean;
  /** Text patterns converted into links. */
  replaceWithLinks?: { find: string; href: string }[];
  /**
   * Uploads an extracted image file and returns its stored URL. When omitted,
   * images are embedded as data URIs.
   */
  imageUploadHandler?: (file: File) => Promise<string>;
  /** Receives warnings/errors surfaced during conversion. */
  onMessage?: MessageSink;
}

function toTransformConfig(options: ImportOptions) {
  return asTransformConfig({
    customStyles: options.customStyles ?? [],
    customStylesUrl: options.customStylesUrl,
    replacementChars: options.replacementChars,
    replaceCharacters: options.replaceCharacters,
    stripSectionNumbers: options.stripSectionNumbers,
    replaceWithLinks: options.replaceWithLinks,
    messageSink: options.onMessage,
  });
}

/**
 * Convert a DOCX file to a licit-tiptap document JSON (current schema names),
 * loadable directly via createLicitEditor's `data` prop.
 * @param file - the .docx file to import
 * @param options - import behavior configuration
 * @returns converted document JSON
 */
export async function importDocx(
  file: File,
  options: ImportOptions = {}
): Promise<LicitDocumentJSON> {
  const docType = options.docType ?? 'Non Specific';
  const dom = await new DocxTransformer(docType, options.onMessage).transform(
    await file.arrayBuffer()
  );
  const imgTags = Array.from(dom.querySelectorAll('img'));
  if (options.imageUploadHandler) {
    const handler = options.imageUploadHandler;
    for (let i = 0; i < imgTags.length; i++) {
      await updateSource(imgTags[i], i + 1, handler);
    }
  } else {
    for (const img of imgTags) {
      await applyImageSize(img).catch(() => undefined);
    }
  }
  return new LicitConverter(toTransformConfig(options)).parseHTML(
    dom,
    true,
    docType
  );
}

/**
 * Convert a FrameMaker HTM5 ZIP export to a licit-tiptap document JSON.
 * @param file - the FrameMaker ZIP export
 * @param options - import behavior configuration
 * @returns converted document JSON (undefined when no content is found)
 */
export async function importFrameMaker(
  file: File,
  options: ImportOptions = {}
): Promise<LicitDocumentJSON | undefined> {
  const handler =
    options.imageUploadHandler ??
    (async (f: File) => {
      const buf = new Uint8Array(await f.arrayBuffer());
      let binary = '';
      for (let i = 0; i < buf.length; i += 0x8000) {
        binary += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      }
      return `data:${f.type || 'image/png'};base64,${btoa(binary)}`;
    });
  const elements = await parseFrameMakerHTM5Zip(file, handler);
  return new LicitConverter(toTransformConfig(options)).parseFrameMakerHTML5(
    elements
  );
}

/**
 * Read a licit JSON file unchanged (passthrough import).
 * @param file - the licit JSON file
 * @returns the parsed document JSON
 */
export async function importJson(file: File): Promise<LicitDocumentJSON> {
  return JSON.parse(await file.text()) as LicitDocumentJSON;
}
