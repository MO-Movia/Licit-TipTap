/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import type { NodeSpec } from '@tiptap/pm/model';
import { Node, mergeAttributes } from '@tiptap/core';
import {
  ENHANCED_TABLE_FIGURE,
  ENHANCED_TABLE_FIGURE_BODY,
  ENHANCED_TABLE_FIGURE_CAPCO,
  ENHANCED_TABLE_FIGURE_IMAGE,
  ENHANCED_TABLE_FIGURE_NOTES,
  ENHANCED_TABLE_FIGURE_TABLE,
} from './Constants';
import { getDefaultStyleName } from '../custom-styles/customStyle';

function strAttr(value: unknown): string {
  return typeof value === 'string' ? value : JSON.stringify(value ?? '');
}

// Dedicated EIC image payload. The multimedia plugin still owns the nested
// image node and its attributes/NodeView; this wrapper only supplies a block
// boundary without introducing a paragraph and its inline baseline.
export const enhancedTableFigureImageNodeSpec: NodeSpec = {
  group: 'block',
  content: 'inline?',
  isolating: true,
  selectable: false,
  parseDOM: [{ tag: "div[data-type='enhanced-table-figure-image']" }],
  toDOM() {
    return [
      'div',
      {
        'data-type': 'enhanced-table-figure-image',
        class: 'enhanced-table-figure-image',
      },
      0,
    ];
  },
};

// Dedicated EIC table payload. The core table remains the child so the
// existing table extensions continue to own editing and rendering.
export const enhancedTableFigureTableNodeSpec: NodeSpec = {
  group: 'block',
  content: 'table',
  isolating: true,
  selectable: false,
  parseDOM: [{ tag: "div[data-type='enhanced-table-figure-table']" }],
  toDOM() {
    return [
      'div',
      {
        'data-type': 'enhanced-table-figure-table',
        class: 'enhanced-table-figure-table',
      },
      0,
    ];
  },
};
// Body spec – where the table (or multimedia) is inserted.
export const enhancedTableFigureBodyNodeSpec: NodeSpec = {
  group: 'block',
  selectable: false,
  content: '(enhanced_table_figure_table | enhanced_table_figure_image)',
  parseDOM: [{ tag: "div[data-type='enhanced-table-figure-body']" }],
  toDOM() {
    return [
      'div',
      {
        'data-type': 'enhanced-table-figure-body',
        class: 'enhanced-table-figure-body',
      },
      0,
    ];
  },
};

// Optional Notes spec.
// Keeping the expression limited to paragraphs preserves the isolated note
// boundary — inserting any other block would let ProseMirror's replacement
// fitting move content outside the notes and split the figure.
export const enhancedTableFigureNotesNodeSpec: NodeSpec = {
  group: 'block',
  content: 'paragraph+',
  attrs: {
    styleName: { default: getDefaultStyleName() },
  },
  parseDOM: [{ tag: "div[data-type='enhanced-table-figure-notes']",
      getAttrs: (dom: HTMLElement) => ({
        styleName: dom.dataset['stylename'] || getDefaultStyleName(),
      }),
   }],
  toDOM(node) {
    return [
      'div',
      {
        'data-type': 'enhanced-table-figure-notes',
        'data-styleName': node.attrs.styleName,
        class: 'enhanced-table-figure-notes',
      },
      0,
    ];
  },
};

// CAPCO spec – for the bottom CAPCO marking.
export const enhancedTableFigureCapcoNodeSpec: NodeSpec = {
  group: 'block',
  content: 'inline*',
  attrs: {
    form: { default: 'long' },
    capco: { default: null },
    style: { default: '' },
  },
  parseDOM: [
    {
      tag: "div[data-type='enhanced-table-figure-capco']",
      getAttrs(dom) {
        return {
          form: dom.dataset.form || 'long',
          capco: dom.dataset.capco || null,
        };
      },
    },
  ],
  toDOM(node) {
    return [
      'div',
      {
        'data-type': 'enhanced-table-figure-capco',
        'data-form': node.attrs?.form,
        'data-capco': node.attrs?.capco,
        class: 'enhanced-table-figure-capco',
      },
      0,
    ];
  },
};

// The unified Enhanced Table/Figure node spec.
// Note: The header is not part of the composite.
// Also, a new attribute "maximized" is added.
export const enhancedTableFigureNodeSpec: NodeSpec = {
  group: 'block',
  selectable: true,
  allowGapCursor: false,
  content:
    'enhanced_table_figure_body enhanced_table_figure_notes? enhanced_table_figure_capco',
  isolating: true,
  attrs: {
    id: { default: '' },
    figureType: { default: 'table' },
    orientation: { default: 'portrait' },
    maximized: { default: false },
    width: { default: 600 },
    height: { default: 300 },
    dirty: { default: false },

  },
  parseDOM: [
    {
      tag: "div[data-type='enhanced-table-figure']",
      getAttrs(dom) {
        return {
          id: dom.dataset.id || '',
          figureType: dom.dataset.figureType || 'table',
          orientation: dom.dataset.orientation || 'portrait',
          maximized: dom.dataset.maximized === 'true',
          dirty: dom.dataset.dirty === 'true',
        };
      },
    },
  ],
  toDOM(node) {
    return [
      'div',
      {
        'data-type': 'enhanced-table-figure',
        'data-id': node.attrs.id,
        'data-figure-type': node.attrs.figureType,
        'data-orientation': node.attrs.orientation,
        'data-maximized': node.attrs.maximized ? 'true' : 'false',
        class: `enhanced-table-figure ${node.attrs.orientation === 'landscape' ? 'landscape' : ''} ${node.attrs.maximized ? 'maximized' : ''}`,
      },
      0,
    ];
  },
};

/**
 * Tiptap node for the dedicated EIC image payload wrapper.
 * Produces the same node spec as {@link enhancedTableFigureImageNodeSpec}.
 * @public
 */
export const EnhancedTableFigureImageNode = Node.create({
  name: ENHANCED_TABLE_FIGURE_IMAGE,
  group: 'block',
  content: 'inline?',
  isolating: true,
  selectable: false,
  parseHTML() {
    return [{ tag: "div[data-type='enhanced-table-figure-image']" }];
  },
  renderHTML() {
    return [
      'div',
      {
        'data-type': 'enhanced-table-figure-image',
        class: 'enhanced-table-figure-image',
      },
      0,
    ];
  },
});

/**
 * Tiptap node for the dedicated EIC table payload wrapper.
 * Produces the same node spec as {@link enhancedTableFigureTableNodeSpec}.
 * @public
 */
export const EnhancedTableFigureTableNode = Node.create({
  name: ENHANCED_TABLE_FIGURE_TABLE,
  group: 'block',
  content: 'table',
  isolating: true,
  selectable: false,
  parseHTML() {
    return [{ tag: "div[data-type='enhanced-table-figure-table']" }];
  },
  renderHTML() {
    return [
      'div',
      {
        'data-type': 'enhanced-table-figure-table',
        class: 'enhanced-table-figure-table',
      },
      0,
    ];
  },
});

/**
 * Tiptap node for the enhanced table figure body.
 * Produces the same node spec as {@link enhancedTableFigureBodyNodeSpec}.
 * @public
 */
export const EnhancedTableFigureBodyNode = Node.create({
  name: ENHANCED_TABLE_FIGURE_BODY,
  group: 'block',
  selectable: false,
  content:
    '(enhanced_table_figure_table | enhanced_table_figure_image)',
  parseHTML() {
    return [{ tag: "div[data-type='enhanced-table-figure-body']" }];
  },
  renderHTML() {
    return [
      'div',
      {
        'data-type': 'enhanced-table-figure-body',
        class: 'enhanced-table-figure-body',
      },
      0,
    ];
  },
});

/**
 * Tiptap node for the optional notes section.
 *
 * Produces the same node spec as {@link enhancedTableFigureNotesNodeSpec}.
 * Tiptap `content` is resolved statically before the schema exists, so
 * the extension form keeps the `'paragraph+'` default; the adaptive
 * `bullet_list`/`ordered_list` expression from the legacy schema-surgery
 * path is no longer applied.
 * @public
 */
export const EnhancedTableFigureNotesNode = Node.create({
  name: ENHANCED_TABLE_FIGURE_NOTES,
  group: 'block',
  content: 'paragraph+',
  addAttributes() {
    return {
      styleName: {
        default: getDefaultStyleName(),
        parseHTML: (element: HTMLElement): string =>
          (element.dataset['stylename']) || getDefaultStyleName(),
        renderHTML: (
          attributes: Record<string, unknown>
        ): Record<string, string> =>
          attributes.styleName
            ? { 'data-styleName': strAttr(attributes.styleName) }
            : {},
      },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-type='enhanced-table-figure-notes']" }];
  },
  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-type': 'enhanced-table-figure-notes',
        class: 'enhanced-table-figure-notes',
      }),
      0,
    ];
  },
});

/**
 * Tiptap node for the bottom CAPCO marking section.
 * Produces the same node spec as {@link enhancedTableFigureCapcoNodeSpec}
 * (the `style` attribute is intentionally not serialized, matching the
 * legacy spec).
 * @public
 */
export const EnhancedTableFigureCapcoNode = Node.create({
  name: ENHANCED_TABLE_FIGURE_CAPCO,
  group: 'block',
  content: 'inline*',
  addAttributes() {
    return {
      form: {
        default: 'long',
        parseHTML: (element: HTMLElement): string =>
          element.dataset.form || 'long',
        renderHTML: (
          attributes: Record<string, unknown>
        ): Record<string, string> => ({
          'data-form': strAttr(attributes.form),
        }),
      },
      capco: {
        default: null,
        parseHTML: (element: HTMLElement): string | null =>
          element.dataset.capco || null,
        renderHTML: (
          attributes: Record<string, unknown>
        ): Record<string, string> =>
          attributes.capco ? { 'data-capco': strAttr(attributes.capco) } : {},
      },
      style: {
        default: '',
        renderHTML: () => ({}),
      },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-type='enhanced-table-figure-capco']" }];
  },
  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-type': 'enhanced-table-figure-capco',
        class: 'enhanced-table-figure-capco',
      }),
      0,
    ];
  },
});

/**
 * Tiptap node for the unified Enhanced Table/Figure container.
 * Produces the same node spec as {@link enhancedTableFigureNodeSpec}
 * (`width`, `height` and `dirty` are parsed from JSON but not serialized
 * to HTML, matching the legacy spec).
 * @public
 */
export const EnhancedTableFigureNode = Node.create({
  name: ENHANCED_TABLE_FIGURE,
  group: 'block',
  selectable: true,
  allowGapCursor: false,
  content:
    'enhanced_table_figure_body enhanced_table_figure_notes? enhanced_table_figure_capco',
  isolating: true,
  addAttributes() {
    return {
      id: {
        default: '',
        parseHTML: (element: HTMLElement): string => element.dataset.id || '',
        renderHTML: (
          attributes: Record<string, unknown>
        ): Record<string, string> => ({ 'data-id': strAttr(attributes.id) }),
      },
      figureType: {
        default: 'table',
        parseHTML: (element: HTMLElement): string =>
          element.dataset.figureType || 'table',
        renderHTML: (
          attributes: Record<string, unknown>
        ): Record<string, string> => ({
          'data-figure-type': strAttr(attributes.figureType),
        }),
      },
      orientation: {
        default: 'portrait',
        parseHTML: (element: HTMLElement): string =>
          element.dataset.orientation || 'portrait',
        renderHTML: (
          attributes: Record<string, unknown>
        ): Record<string, string> => ({
          'data-orientation': strAttr(attributes.orientation),
        }),
      },
      maximized: {
        default: false,
        parseHTML: (element: HTMLElement): boolean =>
          element.dataset.maximized === 'true',
        renderHTML: (
          attributes: Record<string, unknown>
        ): Record<string, string> => ({
          'data-maximized': attributes.maximized ? 'true' : 'false',
        }),
      },
      width: {
        default: 600,
        renderHTML: () => ({}),
      },
      height: {
        default: 300,
        renderHTML: () => ({}),
      },
      dirty: {
        default: false,
        parseHTML: (element: HTMLElement): boolean =>
          element.dataset.dirty === 'true',
        renderHTML: () => ({}),
      },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-type='enhanced-table-figure']" }];
  },
  renderHTML({ node, HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-type': 'enhanced-table-figure',
        class: `enhanced-table-figure ${node.attrs.orientation === 'landscape' ? 'landscape' : ''} ${node.attrs.maximized ? 'maximized' : ''}`,
      }),
      0,
    ];
  },
});
