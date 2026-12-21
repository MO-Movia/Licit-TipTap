/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {
  toCustomStyleDOM,
  getCustomStyleAttrs,
  getDetailsBullet,
} from './CustomStyleNodeSpec';
import * as customstyle from './customStyle';
import { Node, DOMOutputSpec } from '@tiptap/pm/model';

describe('getAttrs', () => {
  const base = () => {
    return { attrs: { styleName: '' } };
  };
  const dom = document.createElement('div');
  dom.setAttribute('styleName', 'test_styles');

  vi.spyOn(document, 'getElementById').mockReturnValue(dom);
  it('should handle getAttrs', () => {
    expect(getCustomStyleAttrs(base, dom)).toStrictEqual({
      attrs: {
        styleName: '',
      },
      styleName: 'test_styles',
    });
  });

  it('should not read DOM paragraph margins (margin attrs were removed)', () => {
    const marginDom = document.createElement('div');
    marginDom.setAttribute('styleName', 'CellHeading');
    marginDom.style.marginTop = '0pt';
    marginDom.style.marginBottom = '0pt';
    marginDom.style.marginLeft = '1pt';
    marginDom.style.marginRight = '2pt';

    const attrs = getCustomStyleAttrs(base, marginDom);
    expect(attrs).toStrictEqual({
      attrs: {
        styleName: '',
      },
      styleName: 'CellHeading',
    });
  });

  it('should return base attrs unchanged apart from styleName', () => {
    const rawMarginDom = document.createElement('div');
    rawMarginDom.setAttribute('styleName', 'CellHeading');
    rawMarginDom.setAttribute(
      'style',
      'MARGIN-TOP : 0.00pt ; margin-bottom : 0.00pt ; margin-left: 1.00pt; MARGIN-RIGHT : 2.00pt;'
    );
    const baseWithEmptyMargins = () => ({
      attrs: { styleName: '' },
      marginTop: '',
      marginBottom: '',
      marginLeft: '',
      marginRight: '',
    });

    const attrs = getCustomStyleAttrs(baseWithEmptyMargins, rawMarginDom);
    expect(attrs).toStrictEqual({
      attrs: {
        styleName: '',
      },
      marginTop: '',
      marginBottom: '',
      marginLeft: '',
      marginRight: '',
      styleName: 'CellHeading',
    });
  });

  it('should read data-style-name as well as the legacy styleName attr', () => {
    const rawMarginDom = document.createElement('div');
    rawMarginDom.setAttribute('data-style-name', 'CellHeading');
    rawMarginDom.setAttribute('margin-left', '1.50pt');
    const baseWithEmptyMargin = () => ({
      attrs: { styleName: '' },
      marginLeft: '',
    });

    expect(
      getCustomStyleAttrs(baseWithEmptyMargin, rawMarginDom)
    ).toMatchObject({
      styleName: 'CellHeading',
    });
  });
});
describe('toCustomStyleDOM', () => {
  const base = () => {
    return ['span', { styleName: '' }] as unknown as DOMOutputSpec;
  };

  it('should handle toCustomStyleDOM', () => {
    vi.spyOn(customstyle, 'getCustomStyleByName').mockReturnValue({
      styles: {
        hasBullet: true,
        bulletLevel: '25CF',
        styleLevel: 1,
        paragraphSpacingBefore: '10',
        paragraphSpacingAfter: '10',
        strong: true,
        boldNumbering: true,
        em: true,
        color: 'blue',
        fontSize: '10',
        fontName: 'Tahoma',
        indent: '10',
        hasNumbering: true,
        isList: true,
        indentPosition: '1.5',
        isHangingIndentapplied: true,
      },
      styleName: '',
    });
    //const base = undefined

    const node = {
      type: 'paragraph',
      attrs: {
        align: 'right',
        color: null,
        id: null,
        indent: null,
        lineSpacing: '16pt',
        paddingBottom: null,
        paddingTop: null,
        capco: null,
        styleName: 'FS_B01',
      },
      content: [
        {
          type: 'text',
          marks: [
            { type: 'mark-font-size', attrs: { pt: 11, overridden: false } },
            {
              type: 'mark-font-type',
              attrs: { name: 'Arial', overridden: false },
            },
            {
              type: 'mark-text-color',
              attrs: { color: '#3b0df2', overridden: false },
            },
          ],
          text: 'g',
        },
      ],
    };
    expect(toCustomStyleDOM(base, node as unknown as Node)).toStrictEqual([
      'span',
      {
        'data-bullet-color': '#000000',
        'data-bullet-symbol': '● ',
        'data-indent': '10',
        'data-show-bullet': true,
        'data-style-bold': 'true',
        'data-style-italic': 'true',
        'data-style-name': 'FS_B01',
        'list-style-level': 1,
        style:
          'text-align: right;line-height: 16pt;--ltt-content-line-height: 16pt;font-weight: bold;font-style: italic; --ltt-counter-bold: bold;color: blue;font-size: 10pt;font-family: Tahoma;padding-left: 144px;text-indent: -144px;--hangingIndentMargin: 144px;margin-top: 10pt;margin-bottom: 10pt;counter-increment: L1;counter-reset: L2 L3 L4 L5 L6 L7 L8 L9 L10 F1 D1;',
        styleName: '',
      },
    ]);
  });
  it.each(['left', 'Left'])(
    'should let the style align win over an explicit %s align attr',
    (align) => {
      vi.spyOn(customstyle, 'getCustomStyleByName').mockReturnValue({
        styles: { align: 'center' },
        styleName: 'Centered',
      });
      const node = {
        type: 'paragraph',
        attrs: { align, styleName: 'Centered' },
        content: [{ type: 'text', text: 'g' }],
      };
      const output = toCustomStyleDOM(base, node as unknown as Node) as [
        string,
        Record<string, string>,
      ];
      expect(output[1].style).toContain('text-align: center;');
    }
  );

  it('should emit no text-align when align attr is left and the style sets none', () => {
    vi.spyOn(customstyle, 'getCustomStyleByName').mockReturnValue({
      styles: {},
      styleName: 'Normal',
    });
    const node = {
      type: 'paragraph',
      attrs: { align: 'left', styleName: 'Normal' },
      content: [{ type: 'text', text: 'g' }],
    };
    const output = toCustomStyleDOM(base, node as unknown as Node) as [
      string,
      Record<string, string>,
    ];
    expect(output[1].style ?? '').not.toContain('text-align');
  });

  it('should keep a non-left paragraph align override over the style align', () => {
    vi.spyOn(customstyle, 'getCustomStyleByName').mockReturnValue({
      styles: { align: 'center' },
      styleName: 'Centered',
    });
    const node = {
      type: 'paragraph',
      attrs: { align: 'right', styleName: 'Centered' },
      content: [{ type: 'text', text: 'g' }],
    };
    const output = toCustomStyleDOM(base, node as unknown as Node) as [
      string,
      Record<string, string>,
    ];
    expect(output[1].style).toContain('text-align: right;');
    expect(output[1].style).not.toContain('text-align: center;');
  });

  it('should handle toCustomStyleDOM when hasnumbering false', () => {
    vi.spyOn(customstyle, 'getCustomStyleByName').mockReturnValue({
      styles: {
        hasBullet: true,
        bulletLevel: '25CF',
        styleLevel: 1,
        paragraphSpacingBefore: '10',
        paragraphSpacingAfter: '10',
        strong: true,
        boldNumbering: true,
        em: true,
        color: 'blue',
        fontSize: '10',
        fontName: 'Tahoma',
        indent: '10',
        hasNumbering: false,
      },
      styleName: '',
    });
    const node = {
      type: 'paragraph',
      attrs: {
        align: 'right',
        color: null,
        id: null,
        indent: null,
        lineSpacing: '16pt',
        paddingBottom: null,
        paddingTop: null,
        capco: null,
        styleName: 'FS_B01',
      },
      content: [
        {
          type: 'text',
          marks: [
            { type: 'mark-font-size', attrs: { pt: 11, overridden: false } },
            {
              type: 'mark-font-type',
              attrs: { name: 'Arial', overridden: false },
            },
            {
              type: 'mark-text-color',
              attrs: { color: '#3b0df2', overridden: false },
            },
          ],
          text: 'g',
        },
      ],
    };
    expect(toCustomStyleDOM(base, node as unknown as Node)).toStrictEqual([
      'span',
      {
        'data-bullet-color': '#000000',
        'data-bullet-symbol': '● ',
        'data-indent': '10',
        'data-show-bullet': true,
        'data-style-bold': 'true',
        'data-style-italic': 'true',
        'data-style-name': 'FS_B01',
        style:
          'text-align: right;line-height: 16pt;--ltt-content-line-height: 16pt;font-weight: bold;font-style: italic; --ltt-counter-bold: bold;color: blue;font-size: 10pt;font-family: Tahoma;margin-top: 10pt;margin-bottom: 10pt;',
        styleName: '',
      },
    ]);
  });
  it('should handle toCustomStyleDOM when styleName includes(RESERVED_STYLE_NONE_NUMBERING)', () => {
    const node = {
      type: 'paragraph',
      attrs: {
        align: 'right',
        color: null,
        id: null,
        indent: null,
        lineSpacing: '16pt',
        paddingBottom: null,
        paddingTop: null,
        capco: null,
        styleName: '10Normal-@#$-10',
      },
      content: [
        {
          type: 'text',
          marks: [
            { type: 'mark-font-size', attrs: { pt: 11, overridden: false } },
            {
              type: 'mark-font-type',
              attrs: { name: 'Arial', overridden: false },
            },
            {
              type: 'mark-text-color',
              attrs: { color: '#3b0df2', overridden: false },
            },
          ],
          text: 'g',
        },
      ],
    };
    expect(toCustomStyleDOM(base, node as unknown as Node)).toStrictEqual([
      'span',
      {
        'data-bullet-color': '#000000',
        'data-bullet-symbol': '● ',
        'data-indent': '10',
        'data-show-bullet': true,
        'data-style-bold': 'true',
        'data-style-italic': 'true',
        'data-style-name': '10Normal-@#$-10',
        style:
          'text-align: right;line-height: 16pt;--ltt-content-line-height: 16pt;font-weight: bold;font-style: italic; --ltt-counter-bold: bold;color: blue;font-size: 10pt;font-family: Tahoma;margin-top: 10pt;margin-bottom: 10pt;',
        styleName: '',
      },
    ]);
  });
  it('should handle toCustomStyleDOM when  hasBullet: false', () => {
    vi.spyOn(customstyle, 'getCustomStyleByName').mockReturnValue({
      styles: {
        hasBullet: false,
        bulletLevel: '25CF',
        styleLevel: 1,
        paragraphSpacingBefore: 'null',
        paragraphSpacingAfter: 'null',
        strong: true,
        boldNumbering: true,
        em: true,
        color: 'null',
        fontSize: 'null',
        fontName: 'null',
        indent: 'null',
        hasNumbering: true,
        align: 'null',
      },
      styleName: '',
    });
    const node = {
      type: 'paragraph',
      attrs: {
        align: null,
        color: null,
        id: null,
        indent: null,
        lineSpacing: '16pt',
        paddingBottom: null,
        paddingTop: null,
        capco: null,
        styleName: 'FS_B01',
      },
      content: [
        {
          type: 'text',
          marks: [
            { type: 'mark-font-size', attrs: { pt: 11, overridden: false } },
            {
              type: 'mark-font-type',
              attrs: { name: 'Arial', overridden: false },
            },
            {
              type: 'mark-text-color',
              attrs: { color: '#3b0df2', overridden: false },
            },
          ],
          text: 'g',
        },
      ],
    };
    expect(toCustomStyleDOM(base, node as unknown as Node)).toStrictEqual([
      'span',
      {
        'data-indent': 'null',
        'data-style-bold': 'true',
        'data-style-italic': 'true',
        'data-style-level': '1',
        'data-style-name': 'FS_B01',
        'hide-style-level': false,
        style:
          'text-align: null;line-height: 16pt;--ltt-content-line-height: 16pt;font-weight: bold;font-style: italic; --ltt-counter-bold: bold;color: null;font-size: nullpt;font-family: null;margin-top: nullpt;margin-bottom: nullpt;counter-increment: C1;counter-reset: C2 C3 C4 C5 C6 C7 C8 C9 C10 F1 D1;',
        styleName: '',
      },
    ]);
  });

  it('should handle toCustomStyleDOM when  hasBullet: false (case 2)', () => {
    vi.spyOn(customstyle, 'getCustomStyleByName').mockReturnValue({
      styles: {
        hasBullet: true,
        bulletLevel: '25CF1',
        styleLevel: 1,
        paragraphSpacingBefore: 'null',
        paragraphSpacingAfter: 'null',
        strong: true,
        boldNumbering: true,
        em: true,
        color: 'null',
        fontSize: 'null',
        fontName: 'null',
        indent: 'null',
        hasNumbering: true,
        align: 'null',
      },
      styleName: '',
    });
    const node = {
      type: 'paragraph',
      attrs: {
        align: null,
        color: null,
        id: null,
        indent: null,
        lineSpacing: '16pt',
        paddingBottom: null,
        paddingTop: null,
        capco: null,
        styleName: 'FS_B01',
      },
      content: [
        {
          type: 'text',
          marks: [
            { type: 'mark-font-size', attrs: { pt: 11, overridden: false } },
            {
              type: 'mark-font-type',
              attrs: { name: 'Arial', overridden: false },
            },
            {
              type: 'mark-text-color',
              attrs: { color: '#3b0df2', overridden: false },
            },
          ],
          text: 'g',
        },
      ],
    };
    expect(toCustomStyleDOM(base, node as unknown as Node)).toStrictEqual([
      'span',
      {
        'data-indent': 'null',
        'data-style-bold': 'true',
        'data-style-italic': 'true',
        'data-style-level': '1',
        'data-style-name': 'FS_B01',
        'hide-style-level': false,
        style:
          'text-align: null;line-height: 16pt;--ltt-content-line-height: 16pt;font-weight: bold;font-style: italic; --ltt-counter-bold: bold;color: null;font-size: nullpt;font-family: null;margin-top: nullpt;margin-bottom: nullpt;counter-increment: C1;counter-reset: C2 C3 C4 C5 C6 C7 C8 C9 C10 F1 D1;',
        styleName: '',
      },
    ]);
  });
  it('should handle toCustomStyleDOM when  styleLevel: null', () => {
    vi.spyOn(customstyle, 'getCustomStyleByName').mockReturnValue({
      styles: {
        hasBullet: false,
        bulletLevel: '25CF',
        styleLevel: 10,
        paragraphSpacingBefore: 'null',
        paragraphSpacingAfter: 'null',
        strong: true,
        boldNumbering: true,
        em: true,
        color: 'null',
        fontSize: 'null',
        fontName: 'null',
        indent: 'null',
        hasNumbering: true,
        align: 'null',
      },
      styleName: '',
    });
    const node = {
      type: 'paragraph',
      attrs: {
        align: null,
        color: null,
        id: null,
        indent: null,
        lineSpacing: '16pt',
        paddingBottom: null,
        paddingTop: null,
        capco: null,
        styleName: null,
      },
      content: [
        {
          type: 'text',
          marks: [
            { type: 'mark-font-size', attrs: { pt: 11, overridden: false } },
            {
              type: 'mark-font-type',
              attrs: { name: 'Arial', overridden: false },
            },
            {
              type: 'mark-text-color',
              attrs: { color: '#3b0df2', overridden: false },
            },
          ],
          text: 'g',
        },
      ],
    };
    expect(toCustomStyleDOM(base, node as unknown as Node)).toStrictEqual([
      'span',
      {
        style: 'line-height: 16pt;--ltt-content-line-height: 16pt;',
        styleName: '',
      },
    ]);
  });
  it('should handle toCustomStyleDOM when  styleName: test', () => {
    vi.spyOn(customstyle, 'getCustomStyleByName').mockReturnValue({
      styles: {
        hasBullet: false,
        bulletLevel: '25CF',
        styleLevel: 10,
        paragraphSpacingBefore: 'null',
        paragraphSpacingAfter: 'null',
        strong: true,
        boldNumbering: true,
        em: true,
        color: 'null',
        fontSize: 'null',
        fontName: 'null',
        indent: 'null',
        hasNumbering: true,
        align: 'null',
      },
      styleName: '',
    });
    const node = {
      type: 'paragraph',
      attrs: {
        align: null,
        color: null,
        id: null,
        indent: null,
        lineSpacing: '16pt',
        paddingBottom: null,
        paddingTop: null,
        capco: null,
        styleName: 'test',
      },
      content: [
        {
          type: 'text',
          marks: [
            { type: 'mark-font-size', attrs: { pt: 11, overridden: false } },
            {
              type: 'mark-font-type',
              attrs: { name: 'Arial', overridden: false },
            },
            {
              type: 'mark-text-color',
              attrs: { color: '#3b0df2', overridden: false },
            },
          ],
          text: 'g',
        },
      ],
    };
    expect(toCustomStyleDOM(base, node as unknown as Node)).toStrictEqual([
      'span',
      {
        'data-indent': 'null',
        'data-style-bold': 'true',
        'data-style-italic': 'true',
        'data-style-level': '10',
        'data-style-name': 'test',
        'hide-style-level': false,
        style:
          'text-align: null;line-height: 16pt;--ltt-content-line-height: 16pt;font-weight: bold;font-style: italic; --ltt-counter-bold: bold;color: null;font-size: nullpt;font-family: null;margin-top: nullpt;margin-bottom: nullpt;counter-increment: C10;',
        styleName: '',
      },
    ]);
  });
  it('should handle toCustomStyleDOM when  styleprops null', () => {
    const node = {
      type: 'paragraph',
      attrs: {
        align: null,
        color: null,
        id: null,
        indent: null,
        lineSpacing: '16pt',
        paddingBottom: null,
        paddingTop: null,
        capco: null,
        styleName: 'test',
      },
      content: [
        {
          type: 'text',
          marks: [
            { type: 'mark-font-size', attrs: { pt: 11, overridden: false } },
            {
              type: 'mark-font-type',
              attrs: { name: 'Arial', overridden: false },
            },
            {
              type: 'mark-text-color',
              attrs: { color: '#3b0df2', overridden: false },
            },
          ],
          text: 'g',
        },
      ],
    };
    expect(toCustomStyleDOM(base, node as unknown as Node)).toStrictEqual([
      'span',
      {
        'data-indent': 'null',
        'data-style-bold': 'true',
        'data-style-italic': 'true',
        'data-style-level': '10',
        'data-style-name': 'test',
        'hide-style-level': false,
        style:
          'text-align: null;line-height: 16pt;--ltt-content-line-height: 16pt;font-weight: bold;font-style: italic; --ltt-counter-bold: bold;color: null;font-size: nullpt;font-family: null;margin-top: nullpt;margin-bottom: nullpt;counter-increment: C10;',
        styleName: '',
      },
    ]);
  });
  it('should handle toCustomStyleDOM when  styleprops null and stylename has reservedStylenumbering and no styleLvel', () => {
    const node = {
      type: 'paragraph',
      attrs: {
        align: null,
        color: null,
        id: null,
        indent: null,
        lineSpacing: '16pt',
        paddingBottom: null,
        paddingTop: null,
        capco: null,
        styleName: '10Normal-@#$-',
      },
      content: [
        {
          type: 'text',
          marks: [
            { type: 'mark-font-size', attrs: { pt: 11, overridden: false } },
            {
              type: 'mark-font-type',
              attrs: { name: 'Arial', overridden: false },
            },
            {
              type: 'mark-text-color',
              attrs: { color: '#3b0df2', overridden: false },
            },
          ],
          text: 'g',
        },
      ],
    };
    expect(toCustomStyleDOM(base, node as unknown as Node)).toStrictEqual([
      'span',
      {
        'data-indent': 'null',
        'data-style-bold': 'true',
        'data-style-italic': 'true',
        'data-style-level': '10',
        'data-style-name': '10Normal-@#$-',
        'hide-style-level': false,
        style:
          'text-align: null;line-height: 16pt;--ltt-content-line-height: 16pt;font-weight: bold;font-style: italic; --ltt-counter-bold: bold;color: null;font-size: nullpt;font-family: null;margin-top: nullpt;margin-bottom: nullpt;counter-increment: C10;',
        styleName: '',
      },
    ]);
  });
  it('should handle toCustomStyleDOM when  styleprops null and stylename has reservedStylenumbering and no styleLvel and 2 not equal to indices.length', () => {
    const node = {
      type: 'paragraph',
      attrs: {
        align: null,
        color: null,
        id: null,
        indent: null,
        lineSpacing: '16pt',
        paddingBottom: null,
        paddingTop: null,
        capco: null,
        styleName: 'None-@#$-Normal-@#$-Normal-@#$-',
      },
      content: [
        {
          type: 'text',
          marks: [
            { type: 'mark-font-size', attrs: { pt: 11, overridden: false } },
            {
              type: 'mark-font-type',
              attrs: { name: 'Arial', overridden: false },
            },
            {
              type: 'mark-text-color',
              attrs: { color: '#3b0df2', overridden: false },
            },
          ],
          text: 'g',
        },
      ],
    };
    expect(toCustomStyleDOM(base, node as unknown as Node)).toStrictEqual([
      'span',
      {
        'data-indent': 'null',
        'data-style-bold': 'true',
        'data-style-italic': 'true',
        'data-style-level': '10',
        'data-style-name': 'None-@#$-Normal-@#$-Normal-@#$-',
        'hide-style-level': false,
        style:
          'text-align: null;line-height: 16pt;--ltt-content-line-height: 16pt;font-weight: bold;font-style: italic; --ltt-counter-bold: bold;color: null;font-size: nullpt;font-family: null;margin-top: nullpt;margin-bottom: nullpt;counter-increment: C10;',
        styleName: '',
      },
    ]);
  });
  it('should handle toCustomStyleDOM when lineSpacing is null', () => {
    vi.spyOn(customstyle, 'getCustomStyleByName').mockReturnValue({
      styles: {
        hasBullet: true,
        bulletLevel: '25CF',
        styleLevel: 1,
        paragraphSpacingBefore: '10',
        paragraphSpacingAfter: '10',
        strong: true,
        boldNumbering: true,
        em: true,
        color: 'blue',
        fontSize: '10',
        fontName: 'Tahoma',
        indent: '10',
        hasNumbering: true,
      },
      styleName: '',
    });
    const node = {
      type: 'paragraph',
      attrs: {
        align: 'right',
        color: null,
        id: null,
        indent: null,
        lineSpacing: null,
        paddingBottom: null,
        paddingTop: null,
        capco: null,
        styleName: 'FS_B01',
      },
      content: [
        {
          type: 'text',
          marks: [
            { type: 'mark-font-size', attrs: { pt: 11, overridden: false } },
            {
              type: 'mark-font-type',
              attrs: { name: 'Arial', overridden: false },
            },
            {
              type: 'mark-text-color',
              attrs: { color: '#3b0df2', overridden: false },
            },
          ],
          text: 'g',
        },
      ],
    };
    expect(toCustomStyleDOM(base, node as unknown as Node)).toStrictEqual([
      'span',
      {
        'data-bullet-color': '#000000',
        'data-bullet-symbol': '● ',
        'data-indent': '10',
        'data-show-bullet': true,
        'data-style-bold': 'true',
        'data-style-italic': 'true',
        'data-style-level': '1',
        'data-style-name': 'FS_B01',
        'hide-style-level': false,
        style:
          'text-align: right;font-weight: bold;font-style: italic; --ltt-counter-bold: bold;color: blue;font-size: 10pt;font-family: Tahoma;margin-top: 10pt;margin-bottom: 10pt;counter-increment: C1;counter-reset: C2 C3 C4 C5 C6 C7 C8 C9 C10 F1 D1;',
        styleName: '',
      },
    ]);
  });
  it('should handle toCustomStyleDOM when align null', () => {
    vi.spyOn(customstyle, 'getCustomStyleByName').mockReturnValue({
      styles: {
        hasBullet: true,
        bulletLevel: '25CF',
        styleLevel: 1,
        paragraphSpacingBefore: '10',
        paragraphSpacingAfter: '10',
        strong: true,
        boldNumbering: true,
        em: true,
        color: 'blue',
        fontSize: '10',
        fontName: 'Tahoma',
        indent: '10',
        hasNumbering: true,
        align: 'left',
      },
      styleName: '',
    });
    const node = {
      type: 'paragraph',
      attrs: {
        align: null,
        color: null,
        id: null,
        indent: null,
        lineSpacing: '16pt',
        paddingBottom: null,
        paddingTop: null,
        capco: null,
        styleName: 'FS_B01',
      },
      content: [
        {
          type: 'text',
          marks: [
            { type: 'mark-font-size', attrs: { pt: 11, overridden: false } },
            {
              type: 'mark-font-type',
              attrs: { name: 'Arial', overridden: false },
            },
            {
              type: 'mark-text-color',
              attrs: { color: '#3b0df2', overridden: false },
            },
          ],
          text: 'g',
        },
      ],
    };
    expect(toCustomStyleDOM(base, node as unknown as Node)).toStrictEqual([
      'span',
      {
        'data-bullet-color': '#000000',
        'data-bullet-symbol': '● ',
        'data-indent': '10',
        'data-show-bullet': true,
        'data-style-bold': 'true',
        'data-style-italic': 'true',
        'data-style-level': '1',
        'data-style-name': 'FS_B01',
        'hide-style-level': false,
        style:
          'line-height: 16pt;--ltt-content-line-height: 16pt;font-weight: bold;font-style: italic; --ltt-counter-bold: bold;color: blue;font-size: 10pt;font-family: Tahoma;margin-top: 10pt;margin-bottom: 10pt;counter-increment: C1;counter-reset: C2 C3 C4 C5 C6 C7 C8 C9 C10 F1 D1;',
        styleName: '',
      },
    ]);
  });

  it('should preserve explicit paragraph spacing over styleName spacing', () => {
    vi.spyOn(customstyle, 'getCustomStyleByName').mockReturnValue({
      styles: {
        styleLevel: 1,
        paragraphSpacingBefore: '10',
        paragraphSpacingAfter: '10',
      },
      styleName: '',
    });

    const node = {
      type: 'paragraph',
      attrs: {
        align: null,
        lineSpacing: null,
        styleName: 'CellHeading',
        paragraphSpacingBefore: '0',
        paragraphSpacingAfter: '0',
      },
      content: [],
    };

    const result = toCustomStyleDOM(base, node as unknown as Node);
    expect(result[1].style).toContain('margin-top: 0pt;');
    expect(result[1].style).toContain('margin-bottom: 0pt;');
  });
});

const base = () => {
  return ['span', { styleName: '' }] as unknown as DOMOutputSpec;
};

describe('toCustomStyleDOM - style indent fallback', () => {
  it('should not emit data-indent when there is no style indent', () => {
    vi.spyOn(customstyle, 'getCustomStyleByName').mockReturnValue(null);

    const node = {
      type: 'paragraph',
      attrs: {
        align: null,
        lineSpacing: null,
        styleName: 'test',
        indent: null,
      },
      content: [],
    };

    const result = toCustomStyleDOM(base, node as unknown as Node);
    expect(result[1]['data-indent']).toBeUndefined();
  });

  it('should emit the style indent as data-indent when the paragraph indent attr is unset', () => {
    vi.spyOn(customstyle, 'getCustomStyleByName').mockReturnValue({
      styles: {
        indent: '15',
        styleLevel: 0,
      },
      styleName: 'test',
    });

    const node = {
      type: 'paragraph',
      attrs: {
        align: null,
        lineSpacing: null,
        styleName: 'test',
        indent: null,
      },
      content: [],
    };

    const result = toCustomStyleDOM(base, node as unknown as Node);
    expect(result[1]['data-indent']).toBe('15');
  });

  it('should not add indent attribute when both conditions are false', () => {
    vi.spyOn(customstyle, 'getCustomStyleByName').mockReturnValue({
      styles: {
        indent: '',
        styleLevel: 0,
      },
      styleName: 'test',
    });

    const node = {
      type: 'paragraph',
      attrs: {
        align: null,
        lineSpacing: null,
        styleName: 'test',
        indent: null,
      },
      content: [],
    };

    const result = toCustomStyleDOM(base, node as unknown as Node);
    expect(result[1]['data-indent']).toBeUndefined();
  });
});

describe('toCustomStyleDOM - prefix, numbering, tot, tof, hideNumbering branches', () => {
  it('should handle prefix attribute', () => {
    vi.spyOn(customstyle, 'getCustomStyleByName').mockReturnValue({
      styles: {
        prefixValue: 'Chapter ',
        styleLevel: 1,
        hasNumbering: true,
      },
      styleName: 'test',
    });

    const node = {
      type: 'paragraph',
      attrs: {
        align: null,
        lineSpacing: null,
        styleName: 'test',
        indent: null,
      },
      content: [],
    };

    const result = toCustomStyleDOM(base, node as unknown as Node);
    expect(result[1].prefix).toBe('Chapter ');
  });

  it('should handle tot attribute', () => {
    vi.spyOn(customstyle, 'getCustomStyleByName').mockReturnValue({
      styles: {
        tot: true,
        styleLevel: 1,
        hasNumbering: true,
      },
      styleName: 'test',
    });

    const node = {
      type: 'paragraph',
      attrs: {
        align: null,
        lineSpacing: null,
        styleName: 'test',
        indent: null,
      },
      content: [],
    };

    const result = toCustomStyleDOM(base, node as unknown as Node);
    expect(result[1].tot).toBe(true);
  });

  it('should handle tof attribute', () => {
    vi.spyOn(customstyle, 'getCustomStyleByName').mockReturnValue({
      styles: {
        tof: true,
        styleLevel: 1,
        hasNumbering: true,
      },
      styleName: 'test',
    });

    const node = {
      type: 'paragraph',
      attrs: {
        align: null,
        lineSpacing: null,
        styleName: 'test',
        indent: null,
      },
      content: [],
    };

    const result = toCustomStyleDOM(base, node as unknown as Node);
    expect(result[1].tof).toBe(true);
  });

  it('should handle hideNumbering attribute', () => {
    vi.spyOn(customstyle, 'getCustomStyleByName').mockReturnValue({
      styles: {
        hideNumbering: true,
        styleLevel: 1,
        hasNumbering: true,
      },
      styleName: 'test',
    });

    const node = {
      type: 'paragraph',
      attrs: {
        align: null,
        lineSpacing: null,
        styleName: 'test',
        indent: null,
      },
      content: [],
    };

    const result = toCustomStyleDOM(base, node as unknown as Node);
    expect(result[1].hideNumbering).toBe(true);
  });

  it('should handle numberingStyle and contNumber attributes', () => {
    vi.spyOn(customstyle, 'getCustomStyleByName').mockReturnValue({
      styles: {
        contNumber: true,
        hasNumbering: true,
        numberingStyle: 'lower-alpha',
        styleLevel: 2,
      },
      styleName: 'test',
    });

    const node = {
      type: 'paragraph',
      attrs: {
        align: null,
        lineSpacing: null,
        styleName: 'test',
        indent: null,
      },
      content: [],
    };

    const result = toCustomStyleDOM(base, node as unknown as Node);
    expect(result[1]['numbering-style']).toBe('lower-alpha');
    expect(result[1].contNumber).toBe(true);
  });

  it('should handle hideCapco when style has no numbering level', () => {
    vi.spyOn(customstyle, 'getCustomStyleByName').mockReturnValue({
      styles: {
        hasNumbering: false,
        hideCapco: true,
        styleLevel: 0,
      },
      styleName: 'test',
    });

    const node = {
      type: 'paragraph',
      attrs: {
        align: null,
        lineSpacing: null,
        styleName: 'test',
        indent: null,
      },
      content: [],
    };

    const result = toCustomStyleDOM(base, node as unknown as Node);
    expect(result[1].hideCapco).toBe(true);
  });
});

describe('toCustomStyleDOM - list-style-level with node.attrs.indent', () => {
  it('should use node.attrs.indent when available for list styles', () => {
    vi.spyOn(customstyle, 'getCustomStyleByName').mockReturnValue({
      styles: {
        styleLevel: 2,
        isList: true,
        hasNumbering: true,
      },
      styleName: 'test',
    });

    const node = {
      type: 'paragraph',
      attrs: {
        align: null,
        lineSpacing: null,
        styleName: 'test',
        indent: 3, // This should be used
      },
      content: [],
    };

    const result = toCustomStyleDOM(base, node as unknown as Node);
    expect(result[1]['list-style-level']).toBe(4); // indent + 1
  });
});

describe('toCustomStyleDOM - bulletDetails without symbol', () => {
  it('should not add bullet attributes when symbol is empty', () => {
    vi.spyOn(customstyle, 'getCustomStyleByName').mockReturnValue({
      styles: {
        hasBullet: true,
        bulletLevel: 'INVALID_CODE', // This won't match any bullet
        styleLevel: 1,
        hasNumbering: true,
      },
      styleName: 'test',
    });

    const node = {
      type: 'paragraph',
      attrs: {
        align: null,
        lineSpacing: null,
        styleName: 'test',
        indent: null,
      },
      content: [],
    };

    const result = toCustomStyleDOM(base, node as unknown as Node);
    expect(result[1]['data-bullet-symbol']).toBeUndefined();
    expect(result[1]['data-show-bullet']).toBeUndefined();
  });
});

describe('getDetailsBullet', () => {
  it('should return bullet details for valid code 25CF', () => {
    const result = getDetailsBullet('25CF');
    expect(result).toEqual({ symbol: '● ', color: '#000000' });
  });

  it('should return bullet details for valid code 25CB', () => {
    const result = getDetailsBullet('25CB');
    expect(result).toEqual({ symbol: '○ ', color: '#000000' });
  });

  it('should return bullet details for valid code 2B9A', () => {
    const result = getDetailsBullet('2B9A');
    expect(result).toEqual({ symbol: '⮚ ', color: '#000000' });
  });

  it('should return bullet details for valid code 2713', () => {
    const result = getDetailsBullet('2713');
    expect(result).toEqual({ symbol: '✓ ', color: '#000000' });
  });

  it('should return bullet details for valid code 272A', () => {
    const result = getDetailsBullet('272A');
    expect(result).toEqual({ symbol: '✪ ', color: '#0000FF' });
  });

  it('should return bullet details for valid code 272A272A', () => {
    const result = getDetailsBullet('272A272A');
    expect(result).toEqual({ symbol: '✪✪ ', color: '#0000FF' });
  });

  it('should return empty bullet details for invalid code', () => {
    const result = getDetailsBullet('INVALID');
    expect(result).toEqual({ symbol: '', color: '' });
  });
});
