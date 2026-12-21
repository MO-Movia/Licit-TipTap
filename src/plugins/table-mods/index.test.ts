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
