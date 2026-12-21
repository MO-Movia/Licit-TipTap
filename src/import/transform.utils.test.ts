/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { applyImageSize, getImageSizeFromBase64 } from './transform.utils';
import * as transformUtils from './transform.utils';

describe('getImageSizeFromBase64', () => {
  it('should resolve with width and height for valid base64 image', async () => {
    const base64 =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const mockImg = {
      width: 1,
      height: 1,
    } as HTMLImageElement;
    function mockImageCtor(): HTMLImageElement {
      return mockImg;
    }
    vi.spyOn(globalThis, 'Image').mockImplementation(mockImageCtor);
    const p = getImageSizeFromBase64(base64, 1);
    mockImg.onload(null!); // Simulate image load
    const result = await p;
    expect(result).toHaveProperty('width');
    expect(result).toHaveProperty('height');
    expect(typeof result.width).toBe('number');
    expect(typeof result.height).toBe('number');
  });

  it('should reject for invalid base64 string', async () => {
    const invalidBase64 = 'data:image/png;base64,invalid';
    await expect(getImageSizeFromBase64(invalidBase64, 1)).rejects.toThrow();
  });

  it('should reject for empty base64 string', async () => {
    await expect(getImageSizeFromBase64('', 1)).rejects.toThrow();
  });

  it('should handle malformed data URL', async () => {
    await expect(getImageSizeFromBase64('not-a-data-url', 1)).rejects.toThrow();
  });

  it('should handle empty applyImageSize', async () => {
    await expect(
      applyImageSize(document.createElement('img'))
    ).resolves.toBeUndefined();
  });
});

describe('transform.utils coverage additions', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('base64ToFile converts base64 image to File', () => {
    const data = 'data:image/png;base64,QUJD';
    const file = transformUtils.base64ToFile(data, 'sample');

    expect(file.name).toBe('sample.png');
    expect(file.type).toBe('image/png');
  });

  it('applyImageSizes applies width and height attributes to all img tags', async () => {
    function mockImageCtor(): HTMLImageElement {
      let onloadHandler: null | ((value: unknown) => void) = null;
      let onerrorHandler: null | ((value: unknown) => void) = null;
      const image = {
        width: 1200,
        height: 600,
        set src(_value: string) {
          setTimeout(() => onloadHandler?.(null), 0);
        },
        get onload() {
          return onloadHandler;
        },
        set onload(handler: null | ((value: unknown) => void)) {
          onloadHandler = handler;
        },
        get onerror() {
          return onerrorHandler;
        },
        set onerror(handler: null | ((value: unknown) => void)) {
          onerrorHandler = handler;
        },
      };
      return image as unknown as HTMLImageElement;
    }
    vi.spyOn(globalThis, 'Image').mockImplementation(mockImageCtor);

    const dom = new DOMParser().parseFromString(
      '<div><img src="data:image/png;base64,QUJD" /><img src="data:image/png;base64,QUJD" /></div>',
      'text/html'
    );

    await transformUtils.applyImageSizes(dom);
    const imgs = dom.querySelectorAll('img');
    expect(imgs[0].getAttribute('width')).toBe('624');
    expect(imgs[0].getAttribute('height')).toBe('312');
    expect(imgs[1].getAttribute('width')).toBe('624');
  });

  it('removeEmptyParagraphFromJSON drops empty text/paragraph nodes and keeps allowed paragraph styles', () => {
    const json = {
      type: 'doc',
      content: [
        { type: 'text', text: '' },
        { type: 'paragraph', attrs: { id: 'chspace' }, content: [] },
        { type: 'paragraph', attrs: { styleName: 'TableTitle' }, content: [] },
        {
          type: 'paragraph',
          content: [{ type: 'text', text: '   ' }],
        },
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'kept' }],
        },
      ],
    };

    const result = transformUtils.removeEmptyParagraphFromJSON(json as never);
    const content = result.content as Array<Record<string, unknown>>;

    expect(content).toHaveLength(3);
    expect((content[0].attrs as { id?: string }).id).toBe('chspace');
    expect((content[1].attrs as { styleName?: string }).styleName).toBe('TableTitle');
    expect(((content[2].content as Array<Record<string, unknown>>)[0].text)).toBe(
      'kept'
    );
  });

  it('processTableWidths scales first-row widths and applies to all rows', () => {
    const table = {
      type: 'table',
      content: [
        {
          content: [
            { attrs: { colwidth: [100] } },
            { attrs: { colwidth: [200] } },
          ],
        },
        {
          content: [
            { attrs: { colwidth: [1] } },
            { attrs: { colwidth: [1] } },
          ],
        },
      ],
    };

    transformUtils.processTableWidths(table);

    const first = table.content[0].content.map((cell) => cell.attrs.colwidth[0]);
    const second = table.content[1].content.map((cell) => cell.attrs.colwidth[0]);

    expect(first[0] + first[1]).toBe(619);
    expect(second).toEqual(first);
  });

  it('processAllTableWidths walks nested content and updates nested table widths', () => {
    const nestedTable = {
      type: 'table',
      content: [
        {
          content: [
            { attrs: { colwidth: [50] } },
            { attrs: { colwidth: [50] } },
          ],
        },
      ],
    };

    const json = {
      type: 'doc',
      content: [{ type: 'section', content: [nestedTable] }],
    };

    transformUtils.processAllTableWidths(json);
    expect(nestedTable.content[0].content[0].attrs.colwidth[0]).toBeGreaterThan(0);
    expect(nestedTable.content[0].content[1].attrs.colwidth[0]).toBeGreaterThan(0);
  });

  it('updateImageSrc uses fallback and sets src/srcRelative when upload fails', async () => {
    const img = document.createElement('img');
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    await transformUtils.updateImageSrc(
      new File(['x'], 'a.png', { type: 'image/png' }),
      img,
      () => Promise.reject(new Error('upload-failed')),
      Promise.resolve('fallback-src')
    );

    expect(errorSpy).toHaveBeenCalled();
    expect(img.src).toContain('fallback-src');
    expect(img.getAttribute('srcRelative')).toBe('fallback-src');
  });

  it('updateSource warns on image-size extraction failure and still uploads', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const img = document.createElement('img');

    img.setAttribute('src', 'data:image/png;base64,QUJD');

    let onloadHandler: null | ((value: unknown) => void) = null;
    let onerrorHandler: null | ((value: unknown) => void) = null;
    const mockImage = {
      set src(_value: string) {
        setTimeout(() => onerrorHandler?.(new Error('bad-image')), 0);
      },
      get onload() {
        return onloadHandler;
      },
      set onload(handler: null | ((value: unknown) => void)) {
        onloadHandler = handler;
      },
      get onerror() {
        return onerrorHandler;
      },
      set onerror(handler: null | ((value: unknown) => void)) {
        onerrorHandler = handler;
      },
      width: 0,
      height: 0,
    };
    function mockImageCtor(): HTMLImageElement {
      return mockImage as unknown as HTMLImageElement;
    }
    vi.spyOn(globalThis, 'Image').mockImplementation(mockImageCtor);

    const updateSrc = vi.fn().mockResolvedValue('https://example.com/new.png');
    await transformUtils.updateSource(img, 'img-1', updateSrc);

    expect(warnSpy).toHaveBeenCalledWith(
      'Could not extract image size',
      expect.any(Error)
    );
    expect(updateSrc).toHaveBeenCalledTimes(1);
    expect(img.getAttribute('srcRelative')).toBe('https://example.com/new.png');
  });

  it('applyImageSize does not scale if width <= maxWidth', async () => {
    const img = document.createElement('img');
    img.setAttribute('src', 'data:image/png;base64,QUJD');

    let onloadHandler: null | ((value: unknown) => void) = null;
    const mockImage = {
      width: 300,
      height: 200,
      set src(_value: string) {
        setTimeout(() => onloadHandler?.(null), 0);
      },
      get onload() {
        return onloadHandler;
      },
      set onload(handler: null | ((value: unknown) => void)) {
        onloadHandler = handler;
      },
    };
    function mockImageCtor(): HTMLImageElement {
      return mockImage as unknown as HTMLImageElement;
    }
    vi.spyOn(globalThis, 'Image').mockImplementation(mockImageCtor);

    await transformUtils.applyImageSize(img);

    expect(img.getAttribute('width')).toBe('300');
    expect(img.getAttribute('height')).toBe('200');
  });

  it('processTableWidths handles table with no first row content', () => {
    const table = {
      type: 'table',
      content: [
        {
          content: [],
        },
      ],
    };

    transformUtils.processTableWidths(table);

    // Should not throw, and content remains unchanged
    expect(table.content[0].content).toEqual([]);
  });

  it('updateSource does nothing if img has no src', async () => {
    const img = document.createElement('img');
    const updateSrc = vi.fn();

    await transformUtils.updateSource(img, 'img-1', updateSrc);

    expect(updateSrc).not.toHaveBeenCalled();
  });

  it('getImageSizeFromBase64 times out if image does not load', async () => {
    const base64 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const mockImg = {
      width: 1,
      height: 1,
    } as HTMLImageElement;
    function mockImageCtor(): HTMLImageElement {
      return mockImg;
    }
    vi.spyOn(globalThis, 'Image').mockImplementation(mockImageCtor);
    // Don't call onload, so it times out

    await expect(getImageSizeFromBase64(base64, 1)).rejects.toThrow('Image load timeout');
  });
});


describe('migrateImportedMarks', () => {
  const para = (marks?: { type: string; attrs?: Record<string, unknown> }[]) => ({
    type: 'paragraph',
    attrs: {},
    content: [
      { type: 'text', text: 'hello', ...(marks ? { marks } : {}) },
    ],
  });

  it('merges strong/em/underline into a single combinedStyle mark', () => {
    const doc = {
      type: 'doc',
      attrs: {},
      content: [
        para([
          { type: 'strong' },
          { type: 'em' },
          { type: 'underline' },
          { type: 'mark-font-size', attrs: { pt: 12 } },
        ]),
      ],
    } as never;
    const result = transformUtils.migrateImportedMarks(doc);
    const marks = result.content[0].content[0].marks as {
      type: string;
      attrs?: Record<string, unknown>;
    }[];
    expect(marks).toHaveLength(2);
    expect(marks[0].type).toBe('mark-font-size');
    expect(marks[1]).toEqual({
      type: 'combinedStyle',
      attrs: { bold: true, italic: true, underline: true },
    });
  });

  it('merges legacy flags into an existing combinedStyle mark', () => {
    const doc = {
      type: 'doc',
      attrs: {},
      content: [
        para([
          { type: 'combinedStyle', attrs: { strike: true } },
          { type: 'strong' },
        ]),
      ],
    } as never;
    const result = transformUtils.migrateImportedMarks(doc);
    const marks = result.content[0].content[0].marks as {
      type: string;
      attrs?: Record<string, unknown>;
    }[];
    expect(marks).toEqual([
      { type: 'combinedStyle', attrs: { strike: true, bold: true } },
    ]);
  });

  it('drops mark-hanging-indent', () => {
    const doc = {
      type: 'doc',
      attrs: {},
      content: [
        para([
          { type: 'mark-hanging-indent', attrs: { hangingindent: true } },
          { type: 'link', attrs: { href: 'x' } },
        ]),
      ],
    } as never;
    const result = transformUtils.migrateImportedMarks(doc);
    const marks = result.content[0].content[0].marks as { type: string }[];
    expect(marks).toEqual([{ type: 'link', attrs: { href: 'x' } }]);
  });

  it('maps strike to a combinedStyle flag and drops v1-only marks', () => {
    const doc = {
      type: 'doc',
      attrs: {},
      content: [
        para([
          { type: 'strike' },
          { type: 'override' },
          { type: 'spacer' },
        ]),
      ],
    } as never;
    const result = transformUtils.migrateImportedMarks(doc);
    expect(result.content[0].content[0].marks).toEqual([
      { type: 'combinedStyle', attrs: { strike: true } },
    ]);
  });

  it('maps override{strong:true} to a bold negation', () => {
    const doc = {
      type: 'doc',
      attrs: {},
      content: [
        para([{ type: 'override', attrs: { strong: true } }]),
      ],
    } as never;
    const result = transformUtils.migrateImportedMarks(doc);
    expect(result.content[0].content[0].marks).toEqual([
      { type: 'combinedStyle', attrs: { bold: false } },
    ]);
  });

  it('maps multi-flag override marks to combinedStyle negations', () => {
    const doc = {
      type: 'doc',
      attrs: {},
      content: [
        para([
          {
            type: 'override',
            attrs: { strong: true, em: true, underline: 'true' },
          },
        ]),
      ],
    } as never;
    const result = transformUtils.migrateImportedMarks(doc);
    expect(result.content[0].content[0].marks).toEqual([
      {
        type: 'combinedStyle',
        attrs: { bold: false, italic: false, underline: false },
      },
    ]);
  });

  it('lets a surviving flag mark win over an override negation', () => {
    const doc = {
      type: 'doc',
      attrs: {},
      content: [
        para([
          { type: 'strong', attrs: { overridden: true } },
          { type: 'override', attrs: { strong: true } },
        ]),
      ],
    } as never;
    const result = transformUtils.migrateImportedMarks(doc);
    expect(result.content[0].content[0].marks).toEqual([
      { type: 'combinedStyle', attrs: { bold: true } },
    ]);
  });

  it('drops marks carrying the run-in signature attr', () => {
    const doc = {
      type: 'doc',
      attrs: {},
      content: [
        para([
          { type: 'strong', attrs: { boldSentence: true } },
          { type: 'mark-text-color', attrs: { color: '#fff' } },
        ]),
      ],
    } as never;
    const result = transformUtils.migrateImportedMarks(doc);
    expect(result.content[0].content[0].marks).toEqual([
      { type: 'mark-text-color', attrs: { color: '#fff' } },
    ]);
  });

  it('drops run-in strong marks matching the resolved style boundary', () => {
    const doc = {
      type: 'doc',
      attrs: {},
      content: [
        {
          type: 'paragraph',
          attrs: { styleName: 'RunInWord' },
          content: [
            {
              type: 'text',
              text: 'Hello',
              marks: [{ type: 'strong' }],
            },
            { type: 'text', text: ' world rest' },
          ],
        },
      ],
    } as never;
    const styles = [
      { styleName: 'RunInWord', styles: { boldPartial: true } },
    ] as never;
    const result = transformUtils.migrateImportedMarks(doc, styles);
    expect(result.content[0].content[0]).toEqual({
      type: 'text',
      text: 'Hello',
    });
  });

  it('drops run-in strong marks split across sibling text nodes', () => {
    const doc = {
      type: 'doc',
      attrs: {},
      content: [
        {
          type: 'paragraph',
          attrs: { styleName: 'RunInSentence' },
          content: [
            { type: 'text', text: 'Stop ', marks: [{ type: 'strong' }] },
            { type: 'text', text: 'here.', marks: [{ type: 'strong' }] },
            { type: 'text', text: ' Continue.' },
          ],
        },
      ],
    } as never;
    const styles = [
      {
        styleName: 'RunInSentence',
        styles: { boldPartial: true, boldSentence: true },
      },
    ] as never;
    const result = transformUtils.migrateImportedMarks(doc, styles);
    const children = result.content[0].content;
    expect(children[0].marks).toBeUndefined();
    expect(children[1].marks).toBeUndefined();
    expect(children[2].marks).toBeUndefined();
  });

  it('keeps ambiguous strong marks overshooting the run-in boundary', () => {
    const doc = {
      type: 'doc',
      attrs: {},
      content: [
        {
          type: 'paragraph',
          attrs: { styleName: 'RunInWord' },
          content: [
            {
              type: 'text',
              text: 'Hello ',
              marks: [{ type: 'strong' }],
            },
            { type: 'text', text: 'world rest' },
          ],
        },
      ],
    } as never;
    const styles = [
      { styleName: 'RunInWord', styles: { boldPartial: true } },
    ] as never;
    const result = transformUtils.migrateImportedMarks(doc, styles);
    expect(result.content[0].content[0].marks).toEqual([
      { type: 'combinedStyle', attrs: { bold: true } },
    ]);
  });

  it('keeps ambiguous strong marks without a full run-in prefix', () => {
    const doc = {
      type: 'doc',
      attrs: {},
      content: [
        {
          type: 'paragraph',
          attrs: { styleName: 'RunInWord' },
          content: [
            { type: 'text', text: 'He' },
            { type: 'text', text: 'llo', marks: [{ type: 'strong' }] },
            { type: 'text', text: ' world' },
          ],
        },
      ],
    } as never;
    const styles = [
      { styleName: 'RunInWord', styles: { boldPartial: true } },
    ] as never;
    const result = transformUtils.migrateImportedMarks(doc, styles);
    expect(result.content[0].content[1].marks).toEqual([
      { type: 'combinedStyle', attrs: { bold: true } },
    ]);
  });

  it('keeps overridden strong marks inside a run-in paragraph', () => {
    const doc = {
      type: 'doc',
      attrs: {},
      content: [
        {
          type: 'paragraph',
          attrs: { styleName: 'RunInWord' },
          content: [
            {
              type: 'text',
              text: 'Hello',
              marks: [{ type: 'strong', attrs: { overridden: true } }],
            },
            { type: 'text', text: ' world' },
          ],
        },
      ],
    } as never;
    const styles = [
      { styleName: 'RunInWord', styles: { boldPartial: true } },
    ] as never;
    const result = transformUtils.migrateImportedMarks(doc, styles);
    expect(result.content[0].content[0].marks).toEqual([
      { type: 'combinedStyle', attrs: { bold: true } },
    ]);
  });

  it('keeps ambiguous run-in-shaped marks when styles are not provided', () => {
    const doc = {
      type: 'doc',
      attrs: {},
      content: [
        {
          type: 'paragraph',
          attrs: { styleName: 'RunInWord' },
          content: [
            {
              type: 'text',
              text: 'Hello',
              marks: [{ type: 'strong' }],
            },
            { type: 'text', text: ' world rest' },
          ],
        },
      ],
    } as never;
    const result = transformUtils.migrateImportedMarks(doc);
    expect(result.content[0].content[0].marks).toEqual([
      { type: 'combinedStyle', attrs: { bold: true } },
    ]);
  });

  it('leaves schema-native marks untouched', () => {
    const doc = {
      type: 'doc',
      attrs: {},
      content: [
        para([
          { type: 'super' },
          { type: 'mark-text-color', attrs: { color: '#fff' } },
        ]),
      ],
    } as never;
    const result = transformUtils.migrateImportedMarks(doc);
    expect(result.content[0].content[0].marks).toEqual([
      { type: 'super' },
      { type: 'mark-text-color', attrs: { color: '#fff' } },
    ]);
  });

  it('migrates marks on nested content', () => {
    const doc = {
      type: 'doc',
      attrs: {},
      content: [
        {
          type: 'table',
          attrs: {},
          content: [
            {
              type: 'tableRow',
              attrs: {},
              content: [
                {
                  type: 'tableCell',
                  attrs: {},
                  content: [para([{ type: 'em' }])],
                },
              ],
            },
          ],
        },
      ],
    } as never;
    const result = transformUtils.migrateImportedMarks(doc);
    const cell =
      result.content[0].content[0].content[0];
    const marks = cell.content[0].content[0].marks as {
      type: string;
      attrs?: Record<string, unknown>;
    }[];
    expect(marks).toEqual([
      { type: 'combinedStyle', attrs: { italic: true } },
    ]);
  });

  it('flattens citationnote nodes into citation-marked text', () => {
    const doc = {
      type: 'doc',
      attrs: {},
      content: [
        {
          type: 'paragraph',
          attrs: {},
          content: [
            { type: 'text', text: 'see ' },
            {
              type: 'citationnote',
              attrs: { referenceId: 'ref-42', dirty: null },
              content: [{ type: 'text', text: '[1]' }],
            },
          ],
        },
      ],
    } as never;
    const result = transformUtils.migrateImportedMarks(doc);
    const children = result.content[0].content;
    expect(children).toHaveLength(2);
    expect(children[0]).toEqual({ type: 'text', text: 'see ' });
    expect(children[1].type).toBe('text');
    expect(children[1].text).toBe('[1]');
    const marks = children[1].marks as {
      type: string;
      attrs: { entries: { id: string; referenceId: string | null }[] };
    }[];
    expect(marks).toHaveLength(1);
    expect(marks[0].type).toBe('citation');
    expect(marks[0].attrs.entries).toHaveLength(1);
    expect(marks[0].attrs.entries[0].referenceId).toBe('ref-42');
    expect(marks[0].attrs.entries[0].id).toBeTruthy();
  });

  it('drops an empty citationnote node', () => {
    const doc = {
      type: 'doc',
      attrs: {},
      content: [
        {
          type: 'paragraph',
          attrs: {},
          content: [
            { type: 'text', text: 'a' },
            { type: 'citationnote', attrs: { referenceId: 'r' } },
            { type: 'text', text: 'b' },
          ],
        },
      ],
    } as never;
    const result = transformUtils.migrateImportedMarks(doc);
    expect(result.content[0].content).toEqual([
      { type: 'text', text: 'a' },
      { type: 'text', text: 'b' },
    ]);
  });

  it('renames iframe and code_block nodes to schema types', () => {
    const doc = {
      type: 'doc',
      attrs: {},
      content: [
        {
          type: 'paragraph',
          attrs: {},
          content: [
            { type: 'iframe', attrs: { src: 'http://x' } },
            { type: 'text', text: 't' },
          ],
        },
        {
          type: 'code_block',
          attrs: {},
          content: [{ type: 'text', text: 'code' }],
        },
      ],
    } as never;
    const result = transformUtils.migrateImportedMarks(doc);
    expect(result.content[0].content[0].type).toBe('video');
    expect(result.content[0].content[0].attrs.src).toBe('http://x');
    expect(result.content[1].type).toBe('paragraph');
    expect(result.content[1].content[0].text).toBe('code');
  });

  it('degrades math nodes to their latex text', () => {
    const doc = {
      type: 'doc',
      attrs: {},
      content: [
        {
          type: 'paragraph',
          attrs: {},
          content: [
            { type: 'math', attrs: { latex: 'x^2', align: null } },
          ],
        },
      ],
    } as never;
    const result = transformUtils.migrateImportedMarks(doc);
    expect(result.content[0].content).toEqual([
      { type: 'text', text: 'x^2' },
    ]);
  });

  it('drops style-owned marks flagged overridden:false', () => {
    const doc = {
      type: 'doc',
      attrs: {},
      content: [
        para([
          { type: 'strong', attrs: { overridden: false } },
          { type: 'mark-font-size', attrs: { pt: 12, overridden: false } },
          { type: 'mark-text-color', attrs: { color: '#fff' } },
        ]),
      ],
    } as never;
    const result = transformUtils.migrateImportedMarks(doc);
    expect(result.content[0].content[0].marks).toEqual([
      { type: 'mark-text-color', attrs: { color: '#fff' } },
    ]);
  });

  it('drops style-owned marks carrying the string form of the flag', () => {
    const doc = {
      type: 'doc',
      attrs: {},
      content: [para([{ type: 'em', attrs: { overridden: 'false' } }])],
    } as never;
    const result = transformUtils.migrateImportedMarks(doc);
    expect(result.content[0].content[0].marks).toBeUndefined();
  });

  it('strips the overridden flag from surviving user marks', () => {
    const doc = {
      type: 'doc',
      attrs: {},
      content: [
        para([
          { type: 'strong', attrs: { overridden: true } },
          { type: 'mark-text-color', attrs: { color: '#fff', overridden: true } },
        ]),
      ],
    } as never;
    const result = transformUtils.migrateImportedMarks(doc);
    expect(result.content[0].content[0].marks).toEqual([
      { type: 'mark-text-color', attrs: { color: '#fff' } },
      { type: 'combinedStyle', attrs: { bold: true } },
    ]);
  });

  it('keeps combinedStyle negations as explicit user intent', () => {
    const doc = {
      type: 'doc',
      attrs: {},
      content: [
        para([{ type: 'combinedStyle', attrs: { bold: false } }]),
      ],
    } as never;
    const result = transformUtils.migrateImportedMarks(doc);
    expect(result.content[0].content[0].marks).toEqual([
      { type: 'combinedStyle', attrs: { bold: false } },
    ]);
  });

  it('drops marks entirely when nothing survives', () => {
    const doc = {
      type: 'doc',
      attrs: {},
      content: [
        para([
          { type: 'mark-text-selection', attrs: { expanded: true } },
          { type: 'mark-presence' },
        ]),
      ],
    } as never;
    const result = transformUtils.migrateImportedMarks(doc);
    expect(result.content[0].content[0].marks).toBeUndefined();
  });

  it('consolidates overridden* paragraph attrs onto the plain attrs when the flag is truthy', () => {
    const doc = {
      type: 'doc',
      attrs: {},
      content: [
        {
          type: 'paragraph',
          attrs: {
            styleName: 'Heading 1',
            overriddenAlign: 'true',
            overriddenAlignValue: 'center',
            overriddenLineSpacing: 'true',
            overriddenLineSpacingValue: '125%',
            overriddenIndent: 'true',
            overriddenIndentValue: 1,
          },
          content: [{ type: 'text', text: 'hello' }],
        },
      ],
    } as never;
    const result = transformUtils.migrateImportedMarks(doc);
    expect(result.content[0].attrs).toEqual({
      styleName: 'Heading 1',
      align: 'center',
      lineSpacing: '125%',
      indent: 1,
    });
  });

  it('reads the misspelled overriddenLineSpaceingValue variant', () => {
    const doc = {
      type: 'doc',
      attrs: {},
      content: [
        {
          type: 'paragraph',
          attrs: {
            overriddenLineSpacing: 'true',
            overriddenLineSpaceingValue: '150%',
          },
          content: [{ type: 'text', text: 'hello' }],
        },
      ],
    } as never;
    const result = transformUtils.migrateImportedMarks(doc);
    expect(result.content[0].attrs).toEqual({ lineSpacing: '150%' });
  });

  it('drops style-owned overrides when the flag is falsy', () => {
    const doc = {
      type: 'doc',
      attrs: {},
      content: [
        {
          type: 'paragraph',
          attrs: {
            styleName: 'Normal',
            overriddenAlign: '',
            overriddenAlignValue: 'center',
            overriddenIndent: false,
            overriddenIndentValue: 2,
          },
          content: [{ type: 'text', text: 'hello' }],
        },
      ],
    } as never;
    const result = transformUtils.migrateImportedMarks(doc);
    expect(result.content[0].attrs).toEqual({ styleName: 'Normal' });
  });

  it('treats a bare override value with no flag as a user override', () => {
    const doc = {
      type: 'doc',
      attrs: {},
      content: [
        {
          type: 'paragraph',
          attrs: { overriddenAlignValue: 'right' },
          content: [{ type: 'text', text: 'hello' }],
        },
      ],
    } as never;
    const result = transformUtils.migrateImportedMarks(doc);
    expect(result.content[0].attrs).toEqual({ align: 'right' });
  });

  it('lets an override value take precedence over an existing align attr', () => {
    const doc = {
      type: 'doc',
      attrs: {},
      content: [
        {
          type: 'paragraph',
          attrs: {
            align: 'left',
            overriddenAlign: 'true',
            overriddenAlignValue: 'center',
          },
          content: [{ type: 'text', text: 'hello' }],
        },
      ],
    } as never;
    const result = transformUtils.migrateImportedMarks(doc);
    expect(result.content[0].attrs).toEqual({ align: 'center' });
  });

  it('prunes transient node attrs and removes empty attrs objects', () => {
    const doc = {
      type: 'doc',
      attrs: {},
      content: [
        {
          type: 'paragraph',
          attrs: {
            isDeco: { tag: 1 },
            isComment: true,
            isSlice: true,
            selectionId: null,
            dirty: null,
          },
          content: [{ type: 'text', text: 'hello' }],
        },
        {
          type: 'ordered_list',
          attrs: { numberingLabel: '1.', indent: 0 },
          content: [
            {
              type: 'list_item',
              attrs: {},
              content: [
                {
                  type: 'paragraph',
                  attrs: { id: 'p1', dirty: true },
                  content: [{ type: 'text', text: 'hi' }],
                },
              ],
            },
          ],
        },
      ],
    } as never;
    const result = transformUtils.migrateImportedMarks(doc);
    expect(result.content[0].attrs).toBeUndefined();
    expect(result.content[1].attrs).toEqual({ indent: 0 });
    expect(result.content[1].content[0].content[0].attrs).toEqual({
      id: 'p1',
    });
  });

  it('prunes transient doc attrs and empty doc attrs', () => {
    const doc = {
      type: 'doc',
      attrs: { counterFlags: 'x', numberingLabel: 'y' },
      content: [para()],
    } as never;
    const result = transformUtils.migrateImportedMarks(doc);
    expect(result.attrs).toBeUndefined();
  });
});
