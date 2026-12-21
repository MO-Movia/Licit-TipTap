/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {
  INDENT_MARGIN_PT_SIZE,
  MIN_INDENT_LEVEL,
  MAX_INDENT_LEVEL,
  ATTRIBUTE_INDENT,
  ATTRIBUTE_STYLE_LEVEL,
  EMPTY_CSS_VALUE,
  toParagraphDOM,
  getParagraphNodeAttrs,
  getParagraphStyle,
  convertMarginLeftToIndentValue,
} from './paragraphNodeSpec';

// Mock dependencies
vi.mock('@tiptap/core', () =>
  mockModule(() => ({
    Node: {
      create: vi.fn((config: Record<string, unknown>) => ({
        ...config,
        config,
      })),
    },
    mergeAttributes: vi.fn(
      (...args: Array<Record<string, unknown>>): Record<string, unknown> =>
        args.reduce<Record<string, unknown>>(
          (acc, obj) => ({ ...acc, ...obj }),
          {}
        )
    ),
  }))
);

vi.mock('../toCSSLineSpacing', () =>
  mockModule(() => ({
    __esModule: true,
    default: vi.fn((value: unknown): unknown => value),
  }))
);

vi.mock('../convertToCSSPTValue', () =>
  mockModule(() => ({
    __esModule: true,
    default: vi.fn((value) => {
      const match = value.match(/(\d+\.?\d*)/);
      return match ? parseFloat(match[0]) : 0;
    }),
  }))
);

describe('ParagraphNode Constants', () => {
  test('should have correct constant values', () => {
    expect(INDENT_MARGIN_PT_SIZE).toBe(36);
    expect(MIN_INDENT_LEVEL).toBe(0);
    expect(MAX_INDENT_LEVEL).toBe(7);
    expect(ATTRIBUTE_INDENT).toBe('data-indent');
    expect(ATTRIBUTE_STYLE_LEVEL).toBe('data-style-level');
  });

  test('EMPTY_CSS_VALUE should contain expected values', () => {
    expect(EMPTY_CSS_VALUE.has('')).toBe(true);
    expect(EMPTY_CSS_VALUE.has('0%')).toBe(true);
    expect(EMPTY_CSS_VALUE.has('0pt')).toBe(true);
    expect(EMPTY_CSS_VALUE.has('0px')).toBe(true);
    expect(EMPTY_CSS_VALUE.has('10px')).toBe(false);
  });
});

describe('convertMarginLeftToIndentValue', () => {
  test('should convert margin to indent level correctly', () => {
    expect(convertMarginLeftToIndentValue('36pt')).toBe(1);
    expect(convertMarginLeftToIndentValue('72pt')).toBe(2);
    expect(convertMarginLeftToIndentValue('108pt')).toBe(3);
  });

  test('should handle minimum indent level', () => {
    expect(convertMarginLeftToIndentValue('0pt')).toBe(0);
    expect(convertMarginLeftToIndentValue('10pt')).toBe(0);
    expect(convertMarginLeftToIndentValue('35pt')).toBe(0);
  });

  test('should handle maximum indent level', () => {
    expect(convertMarginLeftToIndentValue('252pt')).toBe(7);
    expect(convertMarginLeftToIndentValue('500pt')).toBe(7);
    expect(convertMarginLeftToIndentValue('1000pt')).toBe(7);
  });

  test('should floor decimal values', () => {
    expect(convertMarginLeftToIndentValue('40pt')).toBe(1);
    expect(convertMarginLeftToIndentValue('70pt')).toBe(1);
  });
});

describe('getParagraphNodeAttrs', () => {
  let mockElement: HTMLElement;

  beforeEach(() => {
    mockElement = document.createElement('p');
  });

  test('should parse align from attribute', () => {
    mockElement.setAttribute('align', 'center');
    const attrs = getParagraphNodeAttrs(mockElement);
    expect(attrs.align).toBe('center');
  });

  test('should parse align from style.textAlign', () => {
    mockElement.style.textAlign = 'right';
    const attrs = getParagraphNodeAttrs(mockElement);
    expect(attrs.align).toBe('right');
  });

  test('should default to left align', () => {
    const attrs = getParagraphNodeAttrs(mockElement);
    expect(attrs.align).toBe('left');
  });

  test('should reject invalid align values', () => {
    mockElement.setAttribute('align', 'invalid');
    const attrs = getParagraphNodeAttrs(mockElement);
    expect(attrs.align).toBeNull();
  });

  test('should accept valid align values', () => {
    // Attrs are memoized per element (parse path never mutates a DOM node),
    // so each variant needs a fresh element.
    ['left', 'right', 'center', 'justify'].forEach((align) => {
      const element = document.createElement('p');
      element.setAttribute('align', align);
      const attrs = getParagraphNodeAttrs(element);
      expect(attrs.align).toBe(align);
    });
  });

  test('should parse indent from data-indent attribute', () => {
    mockElement.setAttribute(ATTRIBUTE_INDENT, '3');
    const attrs = getParagraphNodeAttrs(mockElement);
    expect(attrs.indent).toBe(3);
  });

  test('should calculate indent from marginLeft', () => {
    mockElement.style.marginLeft = '72pt';
    const attrs = getParagraphNodeAttrs(mockElement);
    expect(attrs.indent).toBe(2);
  });

  test('should prioritize data-indent over marginLeft', () => {
    mockElement.setAttribute(ATTRIBUTE_INDENT, '5');
    mockElement.style.marginLeft = '72pt';
    const attrs = getParagraphNodeAttrs(mockElement);
    expect(attrs.indent).toBe(5);
  });

  test('should default indent to MIN_INDENT_LEVEL', () => {
    const attrs = getParagraphNodeAttrs(mockElement);
    expect(attrs.indent).toBe(MIN_INDENT_LEVEL);
  });

  test('should parse lineHeight', () => {
    mockElement.style.lineHeight = '1.5';
    const attrs = getParagraphNodeAttrs(mockElement);
    expect(attrs.lineSpacing).toBe('1.5');
  });

  test('should return null lineSpacing when not set', () => {
    const attrs = getParagraphNodeAttrs(mockElement);
    expect(attrs.lineSpacing).toBeNull();
  });

  test('should parse paragraph spacing from margins', () => {
    mockElement.style.marginTop = '0pt';
    mockElement.style.marginBottom = '3pt';
    mockElement.style.marginLeft = '1pt';
    mockElement.style.marginRight = '2pt';
    const attrs = getParagraphNodeAttrs(mockElement);
    expect(attrs.paragraphSpacingBefore).toBe('0');
    expect(attrs.paragraphSpacingAfter).toBe('3');
  });

  test('should parse paragraph spacing from data attributes', () => {
    mockElement.setAttribute('data-paragraph-spacing-before', '6');
    mockElement.setAttribute('data-paragraph-spacing-after', '12');
    const attrs = getParagraphNodeAttrs(mockElement);
    expect(attrs.paragraphSpacingBefore).toBe('6');
    expect(attrs.paragraphSpacingAfter).toBe('12');
  });

  test('should parse all custom attributes', () => {
    mockElement.setAttribute('id', 'test-id');
    mockElement.setAttribute('selectionId', 'sel-123');
    mockElement.setAttribute('objectId', 'obj-456');

    const attrs = getParagraphNodeAttrs(mockElement);

    expect(attrs.id).toBe('test-id');
    expect(attrs.selectionId).toBe('sel-123');
    expect(attrs.objectId).toBe('obj-456');
  });

  test('should return empty values for missing custom attributes', () => {
    const attrs = getParagraphNodeAttrs(mockElement);
    expect(attrs.id).toBe('');
    expect(attrs.paragraphSpacingBefore).toBeNull();
    expect(attrs.paragraphSpacingAfter).toBeNull();
  });

  test('should parse missing ids as null, not empty strings', () => {
    const attrs = getParagraphNodeAttrs(mockElement);
    expect(attrs.selectionId).toBeNull();
    expect(attrs.objectId).toBeNull();
    expect(attrs.dirty).toBeNull();
  });

  test('should parse dirty flag when present', () => {
    mockElement.setAttribute('dirty', 'true');
    const attrs = getParagraphNodeAttrs(mockElement);
    expect(attrs.dirty).toBe(true);
  });

  test('should parse isDeco flags from isTag/isComment/isSlice attrs', () => {
    const attrs = getParagraphNodeAttrs(mockElement);
    expect(attrs.isDeco).toEqual({
      isTag: false,
      isComment: false,
      isSlice: false,
    });

    const decoratedElement = document.createElement('p');
    decoratedElement.setAttribute('isTag', 'true');
    decoratedElement.setAttribute('isSlice', 'true');
    const decorated = getParagraphNodeAttrs(decoratedElement);
    expect(decorated.isDeco).toEqual({
      isTag: true,
      isComment: false,
      isSlice: true,
    });
  });
});

describe('getParagraphStyle', () => {
  test('should return empty string when no styles', () => {
    const style = getParagraphStyle({});
    expect(style).toBe('');
  });

  test('should not include left align in style', () => {
    const style = getParagraphStyle({ align: 'left' });
    expect(style).toBe('');
  });

  test('should include non-left align in style', () => {
    expect(getParagraphStyle({ align: 'center' })).toContain(
      'text-align: center;'
    );
    expect(getParagraphStyle({ align: 'right' })).toContain(
      'text-align: right;'
    );
    expect(getParagraphStyle({ align: 'justify' })).toContain(
      'text-align: justify;'
    );
  });

  test('should include lineSpacing in style', () => {
    const style = getParagraphStyle({ lineSpacing: '1.5' });
    expect(style).toContain('line-height: 1.5;');
    expect(style).toContain('--ltt-content-line-height: 1.5;');
  });

  test('should include paragraphSpacingBefore when set', () => {
    const style = getParagraphStyle({ paragraphSpacingBefore: '10' });
    expect(style).toContain('margin-top: 10pt;');
  });

  test('should include paragraphSpacingAfter when set', () => {
    const style = getParagraphStyle({ paragraphSpacingAfter: '20' });
    expect(style).toContain('margin-bottom: 20pt;');
  });

  test('should not include spacing when empty', () => {
    expect(getParagraphStyle({ paragraphSpacingBefore: '' })).not.toContain(
      'margin-top'
    );
    expect(getParagraphStyle({ paragraphSpacingAfter: '' })).not.toContain(
      'margin-bottom'
    );
  });

  test('should combine multiple styles', () => {
    const style = getParagraphStyle({
      align: 'center',
      lineSpacing: '2',
      paragraphSpacingBefore: '5',
      paragraphSpacingAfter: '10',
    });
    expect(style).toContain('text-align: center;');
    expect(style).toContain('line-height: 2;');
    expect(style).toContain('--ltt-content-line-height: 2;');
    expect(style).toContain('margin-top: 5pt;');
    expect(style).toContain('margin-bottom: 10pt;');
  });
});

describe('toParagraphDOM', () => {
  test('should create basic paragraph DOM structure', () => {
    const node = { attrs: {} };
    const dom = toParagraphDOM(node);
    expect(dom).toEqual(['p', {}, 0]);
  });

  test('should include style when present', () => {
    const node = { attrs: { align: 'center' } };
    const dom = toParagraphDOM(node);
    expect(dom[1]).toHaveProperty('style');
    expect(dom[1].style).toContain('text-align: center;');
  });

  test('should include indent attribute', () => {
    const node = { attrs: { indent: 3 } };
    const dom = toParagraphDOM(node);
    expect(dom[1][ATTRIBUTE_INDENT]).toBe('3');
  });

  test('should include id attribute', () => {
    const node = { attrs: { id: 'test-123' } };
    const dom = toParagraphDOM(node);
    expect(dom[1].id).toBe('test-123');
  });

  test('should include spacing style when paragraph spacing attrs set', () => {
    const node = {
      attrs: {
        paragraphSpacingBefore: '6',
        paragraphSpacingAfter: '12',
      },
    };
    const dom = toParagraphDOM(node);
    expect(dom[1].style).toContain('margin-top: 6pt;');
    expect(dom[1].style).toContain('margin-bottom: 12pt;');
  });

  test('should include selectionId when present', () => {
    const node = { attrs: { selectionId: 'sel-456' } };
    const dom = toParagraphDOM(node);
    expect(dom[1].selectionId).toBe('sel-456');
  });

  test('should not include selectionId when not present', () => {
    const node = { attrs: {} };
    const dom = toParagraphDOM(node);
    expect(dom[1]).not.toHaveProperty('selectionId');
  });

  test('should include all attributes together', () => {
    const node = {
      attrs: {
        indent: 2,
        id: 'para-1',
        align: 'right',
        lineSpacing: '1.5',
        selectionId: 'sel-789',
      },
    };
    const dom = toParagraphDOM(node);
    expect(dom[1][ATTRIBUTE_INDENT]).toBe('2');
    expect(dom[1].id).toBe('para-1');
    expect(dom[1].style).toContain('text-align: right;');
    expect(dom[1].selectionId).toBe('sel-789');
  });

  test('should decompose isDeco into isTag/isComment/isSlice attrs', () => {
    const node = {
      attrs: { isDeco: { isTag: true, isComment: false, isSlice: true } },
    };
    const dom = toParagraphDOM(node);
    expect(dom[1]).not.toHaveProperty('isDeco');
    expect(dom[1].isTag).toBe('true');
    expect(dom[1].isComment).toBe('false');
    expect(dom[1].isSlice).toBe('true');
  });

  test('should emit dirty attribute when set', () => {
    const node = { attrs: { dirty: true } };
    const dom = toParagraphDOM(node);
    expect(dom[1].dirty).toBe(true);
  });
});
