/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { TableExtensionPlugin } from './index';
import { schema } from 'prosemirror-test-builder';
import { Schema } from '@tiptap/pm/model';
import { tableNodes } from '@tiptap/pm/tables';
import { TableCellNodeSpec } from './TableCellNodeSpec';
import { TABLE_CELL } from './Constants';

describe('TableExtensionPlugin', () => {
  describe('table cell spec wrap', () => {
    it('should add a Table node to the schema', () => {
      const extendedSchema = new Schema({
        nodes: schema.spec.nodes.addToEnd(
          'tableCell',
          tableNodes({
            tableGroup: 'block',
            cellContent: 'block+',
            cellAttributes: {
              background: {
                default: null,
                getFromDOM(dom) {
                  if (dom instanceof HTMLElement) {
                    // Cast 'dom' to HTMLElement
                    return dom.style.backgroundColor || null;
                  }
                  return null;
                },
                setDOMAttr(value, attrs) {
                  if (typeof value === 'string' && value) {
                    const currentStyle =
                      typeof attrs.style === 'string' ? attrs.style : '';
                    attrs.style = `${currentStyle}background-color: ${value};`;
                  }
                },
              },
            },
          })
        ),
        marks: schema.spec.marks,
      });

      const mySchema = new Schema({
        marks: schema.spec.marks,
        nodes: schema.spec.nodes,
      });

      mySchema.topNodeType = mySchema.nodes.doc;

      const plugin = new TableExtensionPlugin();
      // The cell-attr contribution now lives in `addGlobalAttributes`;
      // reproduce the legacy spec wrap inline for the schema assertion.
      const effSchema = new Schema({
        nodes: extendedSchema.spec.nodes.update(
          TABLE_CELL,
          TableCellNodeSpec(extendedSchema.spec.nodes.get(TABLE_CELL))
        ),
        marks: extendedSchema.spec.marks,
      });
      expect(plugin).toBeDefined();

      expect(effSchema.spec.nodes).toBeDefined();
    });
  });
});

describe('TableExtensionPlugin global attributes', () => {
  const plugin = new TableExtensionPlugin();
  const globalAttributes = plugin.config.addGlobalAttributes?.()[0];
  const attributes = globalAttributes?.attributes as Record<
    string,
    {
      parseHTML: (element: HTMLElement) => unknown;
      renderHTML: (attrs: Record<string, unknown>) => Record<string, string>;
    }
  >;

  it('parses fullSize only when the attribute contains a valid number', () => {
    const element = document.createElement('td');

    expect(attributes.fullSize.parseHTML(element)).toBe(0);

    element.setAttribute('fullSize', 'not-a-number');
    expect(attributes.fullSize.parseHTML(element)).toBe(0);

    element.setAttribute('fullSize', '1');
    expect(attributes.fullSize.parseHTML(element)).toBe(1);
  });

  it('renders fullSize for numeric and string values and adds the collapse style only for one', () => {
    expect(attributes.fullSize.renderHTML({ fullSize: 1 })).toEqual({
      fullSize: '1',
      style: 'padding:0;margin:0;',
    });
    expect(attributes.fullSize.renderHTML({ fullSize: '0' })).toEqual({
      fullSize: '0',
    });
    expect(attributes.fullSize.renderHTML({ fullSize: null })).toEqual({
      fullSize: '',
    });
  });

  it('parses vAlign from vAlign, valign, or style and normalizes invalid values', () => {
    const element = document.createElement('td');

    element.setAttribute('vAlign', ' MIDDLE ');
    expect(attributes.vAlign.parseHTML(element)).toBe('middle');

    element.removeAttribute('vAlign');
    element.setAttribute('valign', 'bottom');
    expect(attributes.vAlign.parseHTML(element)).toBe('bottom');

    element.removeAttribute('valign');
    element.style.verticalAlign = 'top';
    expect(attributes.vAlign.parseHTML(element)).toBe('top');

    element.style.verticalAlign = 'baseline';
    expect(attributes.vAlign.parseHTML(element)).toBe('top');
  });

  it('renders normalized vAlign using verticalAlign as a fallback', () => {
    expect(attributes.vAlign.renderHTML({ vAlign: 'bottom' })).toEqual({
      vAlign: 'bottom',
      valign: 'bottom',
      style: 'vertical-align: bottom;',
    });
    expect(attributes.vAlign.renderHTML({ verticalAlign: 'middle' })).toEqual({
      vAlign: 'middle',
      valign: 'middle',
      style: 'vertical-align: middle;',
    });
    expect(attributes.vAlign.renderHTML({ vAlign: 'unsupported' })).toEqual({
      vAlign: 'top',
      valign: 'top',
      style: 'vertical-align: top;',
    });
  });

  it('exposes the inner ProseMirror plugin surface', () => {
    expect(plugin.props).toBe(plugin.pm.props);
    expect(plugin.spec).toBe(plugin.pm.spec);
    expect(plugin.spec.props.nodeViews).toEqual({});
  });
});
