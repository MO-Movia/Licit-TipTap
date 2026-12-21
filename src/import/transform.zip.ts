/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import type JSZip from 'jszip';
import { openZip } from './zip.utils';
import { updateImageSrc } from './transform.utils';
import { findBorderedImagePadding } from './image-padding.utils';

interface HTMLFile {
  name: string;
  content: () => Promise<string>;
}

interface HTMLContent {
  files: HTMLFile[];
  styleFiles: HTMLFile[];
  imageFiles: ImjObj[];
}

interface ImjObj {
  name: string;
  fallback: Promise<string>;
  file: Promise<File>;
}

const EIC_FIGURE_TITLE_CLASSES = new Set([
  'attFigureTitle',
  'attFigureTitleCont',
  'chFigureTitle',
  'chFigureTitleCont',
]);

export async function parseFrameMakerHTM5Zip(
  this: void,
  file: File,
  updateSrc: (src: File) => Promise<string>
): Promise<Element[]> {
  if (!file) {
    throw new Error('No file provided for parsing.');
  }
  return loopHTMLFiles(await extractFiles(file), updateSrc);
}

//A method for extracting zip file and for getting the correct order of files from the toc file if any
async function extractFiles(this: void, file: File): Promise<HTMLContent> {
  let tocFiles: string[] = [];
  const zip = await openZip(file);
  //Checking if toc.js is present
  let tocFile: JSZip.JSZipObject[] = zip.file(/toc\.js$/gm);
  if (zip.files && tocFile.length === 1) {
    tocFiles = await getTocArray(tocFile[0], zip);
  } else {
    //Checking if toc.htm is present
    tocFile = zip.file(/toc\.htm$/gim);
    if (tocFile.length == 1) {
      tocFiles = await getTocHtmArray(tocFile[0]);
    }
  }
  const fileNames = Object.keys(zip.files);
  const content = filterFiles(zip.files, fileNames, tocFiles);

  if (!content?.files?.length) {
    throw new Error('No HTM files found in the ZIP archive.');
  }
  return content;
}

function filterFiles(
  this: void,
  zip: Record<string, JSZip.JSZipObject>,
  fileNames: string[],
  tocFiles: string[]
): HTMLContent {
  let htmlArray: JSZip.JSZipObject[] = [];
  const styleFiles: HTMLFile[] = [];
  const imageFiles: ImjObj[] = [];
  const regex = /\.(jpeg|jpg|gif|png)$/;
  for (const fileName of fileNames) {
    const match = regex.exec(fileName);
    if (match) {
      const blobp = zip[fileName].async('blob');
      imageFiles.push({
        name: fileName,
        fallback: blobp.then((b) => blobToBase64(b)),
        file: blobp.then(
          (blob) => new File([blob], fileName, { type: 'image/' + match[1] })
        ),
      });
    }

    if (fileName.endsWith('.htm')) {
      htmlArray.push(zip[fileName]);
    }
    if (/\.css$/i.test(fileName)) {
      styleFiles.push({
        name: fileName,
        content: () => zip[fileName].async('string'),
      });
    }
  }

  //If tocFile is available then filter and sort the html array as per the toc else send it as such
  if (tocFiles.length !== 0) {
    //Replacing htmlArray with the filtered and sorted array
    htmlArray = tocFiles
      .map((fileName) =>
        htmlArray.find((htmlFile) =>
          htmlFile.name.endsWith(fileName.split('/').pop() ?? '.')
        )
      )
      .filter((x) => !!x);
  }
  return {
    files: htmlArray.map((file) => ({
      name: file.name,
      content: () => file.async('string'),
    })),
    styleFiles,
    imageFiles: imageFiles,
  };
}

function blobToBase64(this: void, blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

async function getTocArray(
  this: void,
  tocFile: JSZip.JSZipObject,
  zipFiles: JSZip
) {
  const htmUrlsWithOffsets: string[] = [];
  const tocContent = await tocFile.async('string');
  const startIndx = tocContent.indexOf('<?xml');
  const endIndx = tocContent.length - 2;
  const xmlStr = tocContent.substring(startIndx, endIndx);
  const xmlString = xmlStr.replaceAll('\\', '');
  let currentIndex = 0;
  while (currentIndex < xmlString.length) {
    const urlIndex = xmlString.indexOf('url="', currentIndex);
    if (urlIndex === -1) {
      break; // No more "url=" attributes
    }
    const startOfUrl = urlIndex + 5; // Length of 'url="'
    const endOfUrl = xmlString.indexOf('"', startOfUrl);
    if (endOfUrl === -1) {
      break;
    }
    const url = xmlString.substring(startOfUrl, endOfUrl);
    //Check if the URL is an .htm file
    if (url.includes('.htm')) {
      htmUrlsWithOffsets.push(url);
    }
    currentIndex = endOfUrl + 1;
  }

  const htmUrlsWithoutOffsets: string[] = htmUrlsWithOffsets.map((url) => {
    return url.split('#')[0];
  });
  let uniqueHtmUrls: string[] = [];
  let previousUrl = '';
  for (const url of htmUrlsWithoutOffsets) {
    if (url !== previousUrl) {
      uniqueHtmUrls.push(url);
      previousUrl = url;
    }
  }
  if (uniqueHtmUrls.length > 0) {
    const firstUrlSegment = uniqueHtmUrls[0].split('/')[0];
    const parentDirectory = Object.keys(zipFiles.files)[0].split('/')[0];
    if (firstUrlSegment != parentDirectory) {
      uniqueHtmUrls = uniqueHtmUrls.map((url) => parentDirectory + '/' + url);
    }
  }
  return uniqueHtmUrls;
}
async function getTocHtmArray(this: void, tocHtmFile: JSZip.JSZipObject) {
  const htmlContent = await tocHtmFile.async('string');
  const domCollection = new DOMParser().parseFromString(
    htmlContent,
    'text/html'
  );
  const chTextTOCElements = Array.from(
    domCollection.getElementsByClassName('chTextTOC')
  );
  const attTextTOCElements = Array.from(
    domCollection.getElementsByClassName('attTextTOC')
  );
  const tocNodeList = [...chTextTOCElements, ...attTextTOCElements];
  return getHrefValues(tocNodeList);
}

function getHrefValues(tocNodes: Element[]) {
  const hrefArray: string[] = [];
  for (const element of tocNodes) {
    const anchorTags = element.querySelectorAll('a');
    for (const anchorTag of Array.from(anchorTags)) {
      const href = anchorTag.href;
      if (href) {
        const lastSlashIndex = href.lastIndexOf('/');
        let extractedHref = decodeURIComponent(href.slice(lastSlashIndex + 1));
        const hashIndex = extractedHref.indexOf('#');
        if (hashIndex !== -1) {
          extractedHref = extractedHref.slice(0, hashIndex);
        }
        // Remove '_NEWC' from the file name
        if (extractedHref.endsWith('_NEWC.htm')) {
          extractedHref = extractedHref.replace('_NEWC.htm', '.htm');
        }
        hrefArray.push(extractedHref);
      }
    }
  }
  return hrefArray;
}

async function loopHTMLFiles(
  this: void,
  htmlFiles: HTMLContent,
  updateSrc: (src: File) => Promise<string>
): Promise<Element[]> {
  const processedHtmlContents: Element[][] = (
    await Promise.all(
      htmlFiles.files
        .filter((htmlFile) => !!htmlFile)
        .map((f) =>
          processFile(f, htmlFiles.styleFiles, htmlFiles.imageFiles, updateSrc)
        )
    )
  ).filter((x) => x?.length);
  if (processedHtmlContents.length === 0 && htmlFiles.files.length > 0) {
    throw new Error(`File contents are empty`);
  }
  return sortedNodeList(processedHtmlContents);
}

async function processFile(
  file: HTMLFile,
  styleFiles: HTMLFile[],
  imageFiles: ImjObj[],
  updateSrc: (src: File) => Promise<string>
): Promise<Element[]> {
  const htmlContent = await file.content();
  const htmlFileName = file.name ?? 'Unknown file';

  // Reject files with zero bytes
  if (!htmlContent?.length) {
    throw new Error(`File ${htmlFileName} has zero bytes`);
  }

  // Get content before <head> (first 1000 chars should be enough)
  const beforeHead = htmlContent.substring(0, 1000);

  // Reject old DOCTYPE declarations
  if (beforeHead.includes('<!DOCTYPE HTML PUBLIC')) {
    throw new Error(
      `Incorrect file format (was "!DOCTYPE HTML PUBLIC"): ${htmlFileName}`
    );
  }

  // Reject XML declarations (XHTML format)
  if (beforeHead.trimStart().startsWith('<?xml')) {
    throw new Error(`Incorrect file format (was "XHTML"): ${htmlFileName}`);
  }

  // Must have <html lang="...">
  // Option A: Exact match for en-US
  if (!beforeHead.includes('<html lang="en-US">')) {
    throw new Error(
      `Incorrect file format (missing "<html lang=..."): ${htmlFileName}`
    );
  }
  const domCollection = new DOMParser().parseFromString(
    htmlContent,
    'text/html'
  );
  await applyLinkedStyleSheets(domCollection, file.name, styleFiles);
  //Get the title text
  const titleElement = domCollection.querySelector('title');
  const titleText = titleElement?.textContent?.trim();
  //Get the chapterTitle element and text
  const chapterTitleElement = domCollection.querySelector('.chapterTitle');
  const chapterText = chapterTitleElement?.textContent;
  // If title exists and chapterTitle is empty
  if (
    titleText &&
    chapterTitleElement &&
    !chapterText?.replaceAll('&nbsp;', '').trim()
  ) {
    chapterTitleElement.textContent = titleText;
  }
  const imgTags = Array.from(domCollection.querySelectorAll('img'));
  await processImages(imgTags, imageFiles, updateSrc);

  const nodes = domCollection.querySelectorAll('body > *');
  const nodeArray = Array.from(nodes).filter(
    (node) => !(node instanceof HTMLScriptElement)
  );
  return nodeArray;
}

const LICIT_CLASS_STYLE_ATTRIBUTE = 'data-licit-class-style';

async function applyLinkedStyleSheets(
  importedDocument: Document,
  htmlFileName: string,
  styleFiles: HTMLFile[]
): Promise<void> {
  const styleFilesByPath = new Map(
    styleFiles.map((styleFile) => [
      normalizeZipPath(styleFile.name).toLowerCase(),
      styleFile,
    ])
  );
  const styleSources = Array.from(
    importedDocument.querySelectorAll<HTMLLinkElement | HTMLStyleElement>(
      'link[rel~="stylesheet"][href], style'
    )
  );

  for (const source of styleSources) {
    let cssText = '';
    if (source.tagName.toLowerCase() === 'style') {
      cssText = source.textContent ?? '';
    } else {
      const resolvedPath = resolveZipPath(
        htmlFileName,
        source.getAttribute('href') ?? ''
      );
      const styleFile = resolvedPath
        ? styleFilesByPath.get(resolvedPath.toLowerCase())
        : undefined;
      cssText = styleFile ? await styleFile.content() : '';
    }

    if (cssText) {
      materializeClassStyles(importedDocument, cssText);
    }
  }
}

function materializeClassStyles(
  importedDocument: Document,
  cssText: string
): void {
  // A document returned by DOMParser is detached, so a style element added to
  // it has no CSSStyleSheet in several browsers and in JSDOM. Parse the rules
  // in the active document, while disabling the sheet so it cannot affect the
  // editor UI, then apply the declarations to the imported document.
  const hostDocument = globalThis.document;
  if (!hostDocument?.head) {
    return;
  }

  const styleElement = hostDocument.createElement('style');
  styleElement.media = 'not all';
  styleElement.textContent = cssText;
  hostDocument.head.appendChild(styleElement);

  const applyRules = (rules: CSSRuleList): void => {
    for (const rule of Array.from(rules)) {
      if ('selectorText' in rule && 'style' in rule) {
        const styleRule = rule as CSSStyleRule;
        let matchingElements: NodeListOf<Element>;
        try {
          matchingElements = importedDocument.querySelectorAll(
            styleRule.selectorText
          );
        } catch {
          continue;
        }
        for (const element of Array.from(matchingElements)) {
          mergeMaterializedStyle(element, styleRule.style);
        }
      } else if ('cssRules' in rule) {
        applyRules((rule as CSSGroupingRule).cssRules);
      }
    }
  };

  try {
    if (styleElement.sheet) {
      applyRules(styleElement.sheet.cssRules);
    }
  } catch {
    // A malformed or inaccessible rule must not abort the document import.
  } finally {
    styleElement.remove();
  }
}

function mergeMaterializedStyle(
  element: Element,
  declaration: CSSStyleDeclaration
): void {
  const values = new Map<string, string>();
  const existing = element.getAttribute(LICIT_CLASS_STYLE_ATTRIBUTE) ?? '';
  for (const entry of existing.split(';')) {
    const separatorIndex = entry.indexOf(':');
    if (separatorIndex > 0) {
      values.set(
        entry.slice(0, separatorIndex).trim().toLowerCase(),
        entry.slice(separatorIndex + 1).trim()
      );
    }
  }
  for (let index = 0; index < declaration.length; index++) {
    const property = (
      declaration.item?.(index) ?? declaration[index]
    )?.toLowerCase();
    if (!property) {
      continue;
    }
    values.set(property, declaration.getPropertyValue(property).trim());
  }
  element.setAttribute(
    LICIT_CLASS_STYLE_ATTRIBUTE,
    Array.from(values, ([property, value]) => `${property}: ${value}`).join('; ')
  );
}

function resolveZipPath(htmlFileName: string, href: string): string | null {
  let decodedHref: string;
  try {
    decodedHref = decodeURIComponent(href.split(/[?#]/)[0]);
  } catch {
    return null;
  }
  const cleanHref = decodedHref.replaceAll('\\', '/');
  if (!cleanHref || /^(?:[a-z]+:)?\/\//i.test(cleanHref) || cleanHref.startsWith('data:')) {
    return null;
  }
  const basePath = htmlFileName.replaceAll('\\', '/').split('/').slice(0, -1);
  return normalizeZipPath([...basePath, ...cleanHref.split('/')].join('/'));
}

function normalizeZipPath(path: string): string {
  const normalized: string[] = [];
  for (const segment of path.replaceAll('\\', '/').split('/')) {
    if (!segment || segment === '.') {
      continue;
    }
    if (segment === '..') {
      normalized.pop();
    } else {
      normalized.push(segment);
    }
  }
  return normalized.join('/');
}

// Fix for file order
function sortedNodeList(this: void, processedHtmlContents: Element[][]) {
  let nodeListArray: Element[] = [];
  processedHtmlContents ??= [];
  for (const element of processedHtmlContents) {
    if (element) {
      nodeListArray = nodeListArray.concat(element);
    }
  }
  return nodeListArray;
}

async function processImages(
  this: void,
  imgArray: HTMLImageElement[],
  imageFiles: ImjObj[],
  updateSrc: (src: File) => Promise<string>
) {
  for (const img of imgArray) {
    const imgUrl = img.getAttribute('src');
    const parts = imgUrl?.split('/');
    if (!parts?.length) {
      continue;
    }

    const targetFileName = parts.at(-1);
    const file = imageFiles.find(
      (f) => extractFileName(f.name) === targetFileName
    );

    if (!file) {
      const errorMessage = `${targetFileName} missing from doc`;
      console.warn(errorMessage);

      img.src = '';
      img.alt = `WARNING! File ${targetFileName} was missing during import!`;
      continue;
    }
    try {
      const originalFile = await file.file; // Wait for file resolution
      let f = originalFile;
      if (isEnhancedFigureImage(img)) {
        try {
          f = await trimBorderedImagePadding(originalFile);
        } catch (error) {
          console.warn(`Unable to trim ${targetFileName}:`, error);
        }
      }
      const fallback =
        f === originalFile
          ? file.fallback
          : readFileAsDataURL(f).catch(() => file.fallback);

      await updateImageSize(f, targetFileName, img);

      await updateImageSrc(f, img, updateSrc, fallback);
    } catch (error) {
      console.error(`Error processing ${targetFileName}:`, error);
    }
  }
}

function extractFileName(this: void, fullPath: string): string | undefined {
  return fullPath.split('/').pop();
}

function isEnhancedFigureImage(this: void, img: HTMLImageElement): boolean {
  const parentClasses = img.parentElement?.classList;
  return (
    img.width > 200 &&
    !!parentClasses &&
    [...EIC_FIGURE_TITLE_CLASSES].some((name) =>
      parentClasses.contains(name)
    )
  );
}

function loadImageFile(this: void, file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };
    image.onerror = (error) => {
      URL.revokeObjectURL(objectUrl);
      reject(
        new Error('Unable to load the image for border trimming', {
          cause: error,
        })
      );
    };
    image.src = objectUrl;
  });
}

function canvasToBlob(
  this: void,
  canvas: HTMLCanvasElement,
  type: string
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type));
}

async function trimBorderedImagePadding(
  this: void,
  file: File
): Promise<File> {
  const imageType = file.type.toLowerCase();
  if (imageType !== 'image/png') {
    return file;
  }

  const image = await loadImageFile(file);
  const sourceCanvas = document.createElement('canvas');
  sourceCanvas.width = image.naturalWidth || image.width;
  sourceCanvas.height = image.naturalHeight || image.height;
  const sourceContext = sourceCanvas.getContext('2d', {
    willReadFrequently: true,
  });
  if (!sourceContext || !sourceCanvas.width || !sourceCanvas.height) {
    return file;
  }

  sourceContext.drawImage(image, 0, 0);
  const imageData = sourceContext.getImageData(
    0,
    0,
    sourceCanvas.width,
    sourceCanvas.height
  );
  const padding = findBorderedImagePadding(
    imageData.data,
    sourceCanvas.width,
    sourceCanvas.height
  );
  if (!padding) {
    return file;
  }

  const width = sourceCanvas.width - padding.left - padding.right;
  const height = sourceCanvas.height - padding.top - padding.bottom;
  const croppedCanvas = document.createElement('canvas');
  croppedCanvas.width = width;
  croppedCanvas.height = height;
  const croppedContext = croppedCanvas.getContext('2d');
  if (!croppedContext) {
    return file;
  }
  croppedContext.drawImage(
    sourceCanvas,
    padding.left,
    padding.top,
    width,
    height,
    0,
    0,
    width,
    height
  );
  const blob = await canvasToBlob(croppedCanvas, imageType);
  return blob
    ? new File([blob], file.name, {
        type: imageType,
        lastModified: file.lastModified,
      })
    : file;
}

function readFileAsDataURL(this: void, file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === 'string'
        ? resolve(reader.result)
        : reject(new Error('Unable to encode the cropped image'));
    reader.onerror = () =>
      reject(
        new Error('Unable to read the cropped image', {
          cause: reader.error,
        })
      );
    reader.readAsDataURL(file);
  });
}

async function updateImageSize(
  this: void,
  f: File,
  targetFileName: string | undefined,
  img: HTMLImageElement
) {
  let aspectRatio: number | undefined;
  try {
    aspectRatio = await getImageAspectRatio(f);
  } catch (e) {
    console.warn(`Could not determine aspect ratio for ${targetFileName}`, e);
  }

  let width: number | undefined;
  let height: number | undefined;

  // Prefer explicit attributes if present
  const widthAttr = img.style.getPropertyValue('width');
  const heightAttr = img.style.getPropertyValue('height');

  if (widthAttr) {
    width = Number.parseFloat(widthAttr);
  } else if (img.width) {
    width = img.width;
  }

  if (heightAttr) {
    height = Number.parseFloat(heightAttr);
  } else if (img.height) {
    height = img.height;
  }

  if (aspectRatio && width && !height) {
    height = width / aspectRatio;
  } else if (aspectRatio && height && !width) {
    width = height * aspectRatio;
  }
  if (width) {
    width = Math.round(width);
    img.width = width;
    img.style.setProperty('width', String(width));
  }
  if (height) {
    height = Math.round(height);
    img.height = height;
    img.style.setProperty('height', String(height));
  }
}

async function getImageAspectRatio(this: void, file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      const aspectRatio = img.width / img.height;
      URL.revokeObjectURL(url);
      resolve(aspectRatio);
    };

    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(
        new Error('Failed to load image for aspect ratio calculation', {
          cause: err,
        })
      );
    };

    img.src = url;
  });
}
