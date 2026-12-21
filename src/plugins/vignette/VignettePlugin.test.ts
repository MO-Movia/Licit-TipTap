/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {
  createEditor,
  doc,
  p,
  table,
  tr,
  td,
  schema,
} from '../../test-utils/prosemirrorTestEnv';
import { EditorState } from '@tiptap/pm/state';
import { TABLE, TABLE_CELL } from './Constants';
import { VignetteCommand } from './VignetteCommand';
import { VignettePlugin } from './VignettePlugin';
import { VignettePlugins } from './index';
import { createCommand } from './CreateCommand';
import { TableBackgroundColorCommand } from './TableBackgroundColorCommand';
import { TableBorderColorCommand } from './TableBorderColorCommand';
import { Node, NodeSpec, Fragment, Schema } from '@tiptap/pm/model';
import { VignetteMenuPlugin } from './VignetteMenuPlugin';
import { deleteTable } from '@tiptap/pm/tables';
import { EditorView } from '@tiptap/pm/view';
import {
  VignetteTableCellNodeSpec,
  VignetteTableNodeSpec,
} from './VignetteNodeSpec';

/**
 * Reproduces the legacy vignette table/table_cell spec wrap — the attrs
 * are contributed natively via `addGlobalAttributes` in the editor.
 */
function vignetteSchema(base: Schema): Schema {
  let nodes = base.spec.nodes.update(
    TABLE,
    VignetteTableNodeSpec(base.spec.nodes.get(TABLE))
  );
  nodes = nodes.update(
    TABLE_CELL,
    VignetteTableCellNodeSpec(nodes.get(TABLE_CELL))
  );
  return new Schema({ nodes, marks: base.spec.marks });
}

describe('VignettePlugin', () => {
  const editor = createEditor(doc(p('<cursor>')), {
    plugins: VignettePlugins.map((p) => p.pm),
  });
  const state: EditorState = EditorState.create({
    schema: schema,
    selection: editor.selection,
    plugins: [new VignetteMenuPlugin().pm],
  });

  const directeditorprops = { state, focus };
  const dom = document.createElement('div');

  const view = new EditorView(dom, directeditorprops);

  it('should handle VignetteCommand', () => {
    const content = createEditor(doc(p('<cursor>')), {
      plugins: VignettePlugins.map((p) => p.pm),
    }).command((state, dispatch) => {
      if (dispatch) {
        new VignetteCommand().execute(state, dispatch, view);
      }
      return true;
    });

    expect(content.state.doc).toEqualProsemirrorNode(doc(p(), p(' ')));
  });

  it('should apply vignette attrs through the table/cell spec wrap', () => {
    const schema = createEditor(doc(p('<cursor>'))).schema;
    expect(schema.spec.nodes.get(TABLE)?.attrs?.vignette).toBeFalsy();
    const newSchema = vignetteSchema(schema);
    expect(newSchema.spec.nodes.get(TABLE)?.attrs?.vignette).toBeTruthy();
  });

  it("invokes the plugin's state.init callback when wired into an EditorState", () => {
    const plugin = new VignettePlugin();

    const newState = EditorState.create({
      schema,
      plugins: [plugin.pm],
    });

    expect(newState).toBeDefined();
    expect(plugin.getState(newState)).toBeUndefined();
  });

  it("invokes the plugin's state.apply callback when a transaction is applied", () => {
    const plugin = new VignettePlugin();
    const initialState = EditorState.create({
      schema,
      plugins: [plugin.pm],
    });

    const nextState = initialState.apply(initialState.tr);

    expect(nextState).toBeDefined();
    expect(plugin.getState(nextState)).toBeUndefined();
  });

  it('registers a stable PluginKey so the plugin is locatable on a state', () => {
    const plugin = new VignettePlugin();
    const newState = EditorState.create({
      schema,
      plugins: [plugin.pm],
    });

    expect(newState.plugins).toContain(plugin.pm);
  });

  it('should handle createCommand', () => {
    createEditor(doc(table(tr(td(p('content'))))), {});

    const deleteTableCommand = createCommand(deleteTable);

    const newState = createEditor(doc(table(tr(td(p('content'))))), {
      plugins: VignettePlugins.map((p) => p.pm),
    }).command((state, _dispatch) => {
      deleteTableCommand.isEnabled(state);
      deleteTableCommand.execute(
        state,
        () => {
          return undefined;
        },
        view
      );
      return true;
    });

    expect(newState.state.doc).toBeDefined();
  });

  it('should return borderColor', () => {
    const tablebrdercolorcommand = new TableBorderColorCommand();
    expect(tablebrdercolorcommand.getAttrName()).toEqual('borderColor');
  });
  it('should return backgroundColor', () => {
    const tablebgcolorcommand = new TableBackgroundColorCommand();
    expect(tablebgcolorcommand.getAttrName()).toEqual('backgroundColor');
  });

  it('dom should have matching node attributes VignetteTableNodeSpec', () => {
    const dom = document.createElement('div');
    dom.setAttribute('style', 'margin-left: 10px');

    const schema = createEditor(doc(p('<cursor>'))).schema;
    const newSchema = vignetteSchema(schema);
    const node = newSchema.nodes.table.create(
      { marginLeft: '10', vignette: 'true' },
      Fragment.empty
    );
    const nodeSpec1: NodeSpec = {
      toDOM: (_node: Node) => {
        return ['test', { vignette: 'false', marginLeft: '10x' }];
      },
      parseDOM: [
        {
          getAttrs: (dom: string | HTMLElement) => {
            (dom as HTMLElement).setAttribute('style', 'margin-left: 10px');
            return { marginLeft: '10px', vignette: 'true' };
          },
          tag: 'tag',
        },
      ],
    };

    const plugin = VignetteTableNodeSpec(nodeSpec1);
    plugin?.parseDOM?.[0].getAttrs?.call(plugin?.parseDOM?.[0], dom);

    expect(plugin?.toDOM?.call(plugin, node)).toStrictEqual([
      'table',
      {
        style: 'border: none margin-left: 10px',
        vignette: 'true',
      },
      0,
    ]);
    expect(plugin?.toDOM?.call(plugin, node)).toStrictEqual([
      'table',
      {
        style: 'border: none margin-left: 10px',
        vignette: 'true',
      },
      0,
    ]);
  });

  it('dom should have matching node attributes VignetteTableNodeSpec if statement coverage', () => {
    const dom = document.createElement('div');
    const node = p('bold');
    const nodeSpec1: NodeSpec = {
      toDOM: (_node: Node) => [
        'test',
        { vignette: 'false', marginLeft: '10px' },
      ],
      parseDOM: [
        {
          getAttrs: (_dom: string | HTMLElement) => {
            return { marginLeft: '10px', vignette: 'true' };
          },
          tag: 'tag',
        },
      ],
    };
    const plugin = VignetteTableNodeSpec(nodeSpec1);
    plugin?.parseDOM?.[0].getAttrs?.call(plugin?.parseDOM?.[0], dom);

    expect(plugin?.toDOM?.call(plugin, node)).toStrictEqual([
      'table',
      {
        style: undefined,
        vignette: undefined,
      },
      0,
    ]);
  });

  it('dom should have matching node attributes VignetteTableCellNodeSpec', () => {
    const node = p('vignette', 'marginLeft');
    const nodeSpec1: NodeSpec = {
      toDOM: (_node: Node) => [
        'test',
        { vignette: 'false', marginLeft: '10px' },
      ],
      parseDOM: [
        {
          getAttrs: (_node: string | HTMLElement) => {
            return { marginLeft: '10px', vignette: 'true' };
          },
          tag: 'tag',
        },
      ],
    };
    const dom = document.createElement('span');
    const plugin = VignetteTableCellNodeSpec(nodeSpec1);

    expect(plugin?.toDOM?.call(plugin, node)).toStrictEqual([
      'test',
      {
        marginLeft: '10px',
        vignette: undefined,
      },
    ]);
    plugin?.parseDOM?.[0].getAttrs?.call(plugin?.parseDOM?.[0], dom);
  });
  it('dom should have matching node attributes VignetteTableCellNodeSpec if statement coverage', () => {
    const schema = createEditor(doc(p('<cursor>'))).schema;
    const newSchema = vignetteSchema(schema);
    const node = newSchema.nodes.table_cell.create(
      { vignette: true, style: '' },
      Fragment.empty
    );

    const nodeSpec1: NodeSpec = {
      toDOM: (_node: Node) => [
        'test',
        { vignette: true, marginLeft: '10px', style: true },
      ],
      parseDOM: [
        {
          getAttrs: (_node: string | HTMLElement) => {
            return { marginLeft: '10px', vignette: true };
          },
          tag: 'tag',
        },
      ],
    };
    const dom = document.createElement('span');
    const plugin = VignetteTableCellNodeSpec(nodeSpec1);
    expect(plugin?.toDOM?.call(plugin, node)).toStrictEqual([
      'test',
      {
        marginLeft: '10px',
        vignette: undefined,
        style: true,
      },
    ]);

    plugin?.parseDOM?.[0].getAttrs?.call(plugin?.parseDOM?.[0], dom);
  });
});

describe('VignettePlugin global attribute serialization', () => {
  function globalAttributes() {
    return new VignettePlugin().config.addGlobalAttributes();
  }

  it('parses and renders table vignette and margin attributes', () => {
    const tableAttributes = globalAttributes()[0].attributes;
    const vignette = tableAttributes.vignette;
    const marginLeft = tableAttributes.marginLeft;
    const element = document.createElement('table');

    element.setAttribute('vignette', 'true');
    expect(vignette.parseHTML(element)).toBe(true);
    element.setAttribute('vignette', 'false');
    expect(vignette.parseHTML(element)).toBe(false);
    expect(vignette.renderHTML({ vignette: true })).toEqual({
      vignette: 'true',
      style: 'border: none ',
    });
    expect(vignette.renderHTML({ vignette: false })).toEqual({
      vignette: 'false',
    });

    element.style.marginLeft = '12px';
    expect(marginLeft.parseHTML(element)).toBe(12);
    element.style.marginLeft = '';
    expect(marginLeft.parseHTML(element)).toBeNull();
    element.style.marginLeft = '12em';
    expect(marginLeft.parseHTML(element)).toBeNull();
    expect(marginLeft.renderHTML({ marginLeft: '12' })).toEqual({
      style: 'margin-left: 12px',
    });
    expect(marginLeft.renderHTML({ marginLeft: 12 })).toEqual({});
  });

  it('renders cell vignette outlines with custom and default colors', () => {
    const cellAttributes = globalAttributes()[1].attributes;
    const vignette = cellAttributes.vignette;
    const element = document.createElement('td');

    element.setAttribute('vignette', 'true');
    expect(vignette.parseHTML(element)).toBe(true);
    element.setAttribute('vignette', 'false');
    expect(vignette.parseHTML(element)).toBe(false);

    const custom = vignette.renderHTML({
      vignette: true,
      borderColor: 'rgb(1, 2, 3)',
    });
    expect(custom.vignette).toBe('true');
    expect(custom.style).toContain('rgb(1, 2, 3)');

    const fallback = vignette.renderHTML({ vignette: true, borderColor: '' });
    expect(fallback.style).toContain('#36598d');
    expect(vignette.renderHTML({ vignette: false })).toEqual({
      vignette: 'false',
    });
  });

  it('parses border colors from inline border-color and box-shadow declarations', () => {
    const borderColor = globalAttributes()[1].attributes.borderColor;
    const element = document.createElement('td');

    element.style.borderColor = 'rgb(9, 8, 7)';
    expect(borderColor.parseHTML(element)).toBe('rgb(9, 8, 7)');

    element.style.borderColor = '';
    element.setAttribute(
      'style',
      'box-shadow: inset 0 0 0 1px rgb(1, 2, 3); border: none;'
    );
    expect(borderColor.parseHTML(element)).toBe('rgb(1, 2, 3)');

    element.setAttribute(
      'style',
      'box-shadow: inset 0 0 0 1px rgb(4, 5, 6)'
    );
    expect(borderColor.parseHTML(element)).toBe('rgb(4, 5, 6)');

    element.setAttribute('style', 'box-shadow: inset 0 0 0 1px red;');
    expect(borderColor.parseHTML(element)).toBeNull();
    element.setAttribute('style', 'border: none;');
    expect(borderColor.parseHTML(element)).toBeNull();
    element.removeAttribute('style');
    expect(borderColor.parseHTML(element)).toBeNull();
  });

  it('renders border colors only when a value is present', () => {
    const borderColor = globalAttributes()[1].attributes.borderColor;

    expect(borderColor.renderHTML({ borderColor: 'red' })).toEqual({
      style: 'border-color: red;',
    });
    expect(borderColor.renderHTML({ borderColor: 10 })).toEqual({
      style: 'border-color: ;',
    });
    expect(borderColor.renderHTML({ borderColor: null })).toEqual({});
  });
});
