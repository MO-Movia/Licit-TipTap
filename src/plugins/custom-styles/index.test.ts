/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { createEditor, doc, p } from '../../test-utils/prosemirrorTestEnv';
import * as CustStyl from './customStyle';
import { CustomstyleDropDownCommand } from './CustomstyleDropDownCommand';
import { uuid } from '../../commands';
import {
  CustomstyleExtension,
  CustomstylePlugin,
  resetTheDefaultStyleNameToNone,
  setNodeAttrs,
  applyStyleForNextParagraph,
  onInitAppendTransaction,
  onUpdateAppendTransaction,
  applyNormalIfNoStyle,
  applyStyleForPreviousEmptyParagraph,
  applyStyleForEmptyParagraph,
  isDocChanged,
} from './index';
import { builders } from 'prosemirror-test-builder';
import {
  EditorState,
  Plugin,
  PluginKey,
  Selection,
  TextSelection,
  Transaction,
} from '@tiptap/pm/state';
import {
  getCustomStyleByName,
  isCustomStyleExists,
  getCustomStyleByLevel,
  getHidenumberingFlag,
  syncCustomStyleRenderState,
} from './customStyle';
import { Schema, Mark, Node, ResolvedPos, Fragment } from '@tiptap/pm/model';
import { isTransparent, toCSSColor } from './toCSSColor';
import { EditorView } from '@tiptap/pm/view';
import * as DOMfunc from './CustomStyleNodeSpec';

import { CustomStyleCommand } from './CustomStyleCommand';
import * as ccommand from './CustomStyleCommand';
import { Style } from './StyleRuntime';

type ApplyNextArgs = Parameters<typeof applyStyleForNextParagraph>;
type ApplyNextState = ApplyNextArgs[0];
type ApplyNextTr = ApplyNextArgs[2];
type ApplyNextView = ApplyNextArgs[3];
type InitArgs = Parameters<typeof onInitAppendTransaction>;
type InitTr = InitArgs[1];
type UpdateArgs = Parameters<typeof onUpdateAppendTransaction>;
type UpdateTr = UpdateArgs[1];

const asTr = (value: unknown) => value as Transaction;
const asSelection = (value: unknown) => value as Selection;
const asResolvedPos = (value: unknown) => value as ResolvedPos;
const asNode = (value: unknown) => value as Node;
const asFragment = (value: unknown) => value as Fragment;
const asSetSelection = (value: unknown) =>
  value as (selection: Selection) => Transaction;

const attrs = {
  align: { default: null },
  capco: { default: null },
  color: { default: null },
  id: { default: null },
  indent: { default: null },
  lineSpacing: { default: null },
  paddingBottom: { default: null },
  paddingTop: { default: null },
};
const mark_type_attr = {
  style: 'font-family: Arial',
};
class TestPlugin extends Plugin {
  constructor() {
    super({
      key: new PluginKey('TestPlugin'),
    });
  }
}
const styl = {
  styleName: 'A_12',
  mode: 1,
  styles: {
    align: 'left',
    boldNumbering: true,
    toc: false,
    isHidden: false,
    boldSentence: true,
    nextLineStyleName: 'A_12',
    fontName: 'Aclonica',
    fontSize: '14',
    strong: true,
    styleLevel: '2',
    hasBullet: true,
    bulletLevel: '272A',
    hasNumbering: false,
  },
  toc: false,
  isHidden: false,
};
const styl2 = {
  styleName: 'A_123',
  mode: 1,
  styles: {
    align: 'left',
    boldNumbering: true,
    toc: false,
    isHidden: false,
    boldSentence: true,
    nextLineStyleName: 'A_12',
    fontName: 'Aclonica',
    fontSize: '14',
    strong: true,
    styleLevel: '2',
    hasBullet: true,
    bulletLevel: '272A',
    hasNumbering: false,
  },
  toc: false,
  isHidden: false,
};
const testStyleOptions = {
  styles: [styl, styl2],
};

function primeStyles(styles: Style[], hideNumbering = false): void {
  syncCustomStyleRenderState({
    styles,
    canEditStyles: false,
    hideNumbering,
  });
}

const mockSchema = new Schema({
  nodes: {
    doc: {
      content: 'paragraph+',
    },
    paragraph: {
      content: 'text*',
      group: 'block',
      parseDOM: [{ tag: 'p' }],
      toDOM() {
        return ['p', 0];
      },
    },
    text: { inline: true },
  },

  marks: {
    link: {
      attrs: {},
    },
    em: {
      parseDOM: [
        {
          tag: 'i',
        },
        {
          tag: 'em',
        },
        {
          style: 'font-style=italic',
        },
      ],
      toDOM() {
        return ['em', 0];
      },
      attrs: {
        overridden: {
          default: false,
        },
      },
    },
    strong: {
      parseDOM: [
        {
          tag: 'strong',
        },
        {
          tag: 'b',
        },
        {
          style: 'font-weight',
        },
      ],
      toDOM() {
        return ['strong', 0];
      },
      attrs: {
        overridden: {
          default: false,
        },
      },
    },
    underline: {
      parseDOM: [
        {
          tag: 'u',
        },
        {
          style: 'text-decoration-line',
        },
        {
          style: 'text-decoration',
        },
      ],
      toDOM() {
        return ['u', 0];
      },
      attrs: {
        overridden: {
          default: false,
        },
      },
    },
    'mark-text-color': {
      attrs: {
        overridden: {
          default: false,
        },
      },
      inline: true,
      group: 'inline',
      parseDOM: [
        {
          style: 'color',
        },
      ],
      toDOM() {
        return ['span', { color: '' }, 0];
      },
    },
    'mark-text-highlight': {
      attrs: {
        //  highlightColor: '',
        overridden: {
          default: false,
        },
      },
      inline: true,
      group: 'inline',
      parseDOM: [
        {
          tag: 'span[style*=background-color]',
        },
      ],

      toDOM() {
        return ['span', { highlightColor: '' }, 0];
      },
    },
    'mark-font-size': {
      attrs: {
        pt: {
          default: null,
        },
        overridden: {
          default: false,
        },
      },
      inline: true,
      group: 'inline',
      parseDOM: [
        {
          style: 'font-size',
        },
      ],
      toDOM() {
        return ['Test Mark'];
      },
    },
    'mark-font-type': {
      attrs: {
        overridden: {
          default: false,
        },
      },
      inline: true,
      group: 'inline',
      parseDOM: [
        {
          style: 'font-family',
        },
      ],
      toDOM() {
        return ['span', mark_type_attr, 0];
      },
    },
  },
});

describe('applyNormalIfNoStyle', () => {
  it('should handle applyNormalIfNoStyle when tr is not present', () => {
    const linkmark = new Mark();
    const mockschema = new Schema({
      nodes: {
        doc: {
          content: 'paragraph+',
        },
        paragraph: {
          content: 'text*',
          attrs: {
            styleName: { default: 'test' },
          },
          toDOM() {
            return ['p', 0];
          },
        },
        heading: {
          attrs: { level: { default: 1 }, styleName: { default: '' } },
          content: 'inline*',
          marks: '',
          toDOM(node) {
            return [
              'h' + node.attrs.level,
              { 'data-style-name': node.attrs.styleName },
              0,
            ];
          },
        },
        text: {
          group: 'inline',
        },
      },
      marks: {
        link: linkmark,
      },
    });
    const mockdoc = mockschema.nodeFromJSON({
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 1, styleName: 'Normal' },
          content: [
            {
              type: 'text',
              text: 'Hello, ProseMirror!',
            },
          ],
          marks: [{ type: 'link', attrs: { ['overridden']: true } }],
        },
      ],
    });
    expect(applyNormalIfNoStyle({}, null, mockdoc, true)).toBe(undefined);
  });

  it('should handle applyNormalIfNoStyle when tr is present', () => {
    const linkmark = new Mark();
    const mockschema = new Schema({
      nodes: {
        doc: {
          content: 'paragraph+',
        },
        paragraph: {
          content: 'text*',
          attrs: {
            styleName: { default: 'test' },
          },
          toDOM() {
            return ['p', 0];
          },
        },
        heading: {
          attrs: { level: { default: 1 }, styleName: { default: '' } },
          content: 'inline*',
          marks: '',
          toDOM(node) {
            return [
              'h' + node.attrs.level,
              { 'data-style-name': node.attrs.styleName },
              0,
            ];
          },
        },
        text: {
          group: 'inline',
        },
      },
      marks: {
        link: linkmark,
        fontName: {
          create: () => {
            return {};
          },
        },
        'mark-font-type': {
          create: () => {
            return {};
          },
        },
        'mark-font-size': {
          create: () => {
            return {};
          },
        },
      },
    });

    const mockdoc = mockschema.nodeFromJSON({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          attrs: { level: 1, styleName: 'Normal' },
          content: [
            {
              type: 'text',
              text: 'Hello, ProseMirror!',
            },
          ],
          marks: [{ type: 'link', attrs: { ['overridden']: true } }],
        },
      ],
    });
    const setSelection = () => {
      return asTr({
        doc: asNode({
          content: asFragment({ size: 0 }),
          resolve: () => {
            return asResolvedPos({
              min: () => {
                return 0;
              },
              max: () => {
                return 1;
              },
            });
          },
          nodesBetween: () => {
            return {};
          },
          nodeAt: () => null,
        }),
        setSelection: setSelection as Transaction['setSelection'],
      });
    };

    mockdoc.resolve = () => {
      return {} as unknown as ResolvedPos;
    };
    expect(
      applyNormalIfNoStyle(
        { schema: mockschema },
        asTr({
          doc: asNode({
            content: asFragment({ size: 0 }),
            resolve: () => {
              return asResolvedPos({
                min: () => {
                  return 0;
                },
                max: () => {
                  return 1;
                },
              });
            },
            nodesBetween: () => {
              return {};
            },
            nodeAt: () => null,
          }),
          setSelection: asSetSelection(setSelection),
          selection: asSelection({
            $from: asResolvedPos({
              start: () => {
                return 1;
              },
            }),
            $to: asResolvedPos({
              end: () => {
                return 2;
              },
            }),
          }),
        }),
        mockdoc,
        true
      )
    ).toBeDefined();
  });
});

describe('onUpdateAppendTransaction', () => {
  beforeEach(() => {
    vi.spyOn(ccommand, 'applyLatestStyle').mockImplementation(
      (_styleName, _nextState, tr) => tr
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('hooks run without errors', () => {
    const state = EditorState.create({ doc: doc(p('text')) });
    const tr = state.tr;

    const result = onUpdateAppendTransaction(
      {},
      tr,
      state,
      state,
      { input: { lastKeyCode: 0 } },
      [],
      null
    );

    expect(result).toBe(tr);
  });
});

vi.fn((tr: unknown) => {
  return tr;
});
describe('Style Plugin', () => {
  const attrs = {
    align: { default: null },
    capco: { default: null },
    color: { default: null },
    id: { default: null },
    indent: { default: null },
    lineSpacing: { default: null },
    paddingBottom: { default: null },
    paddingTop: { default: null },
  };
  const plugin = new CustomstylePlugin({ ...testStyleOptions, hideNumbering: true });
  const toDOMMock = vi.spyOn(DOMfunc, 'toCustomStyleDOM');
  toDOMMock.mockImplementation(() => {
    return ['p', attrs, 0];
  });
  const state = EditorState.create({
    schema: mockSchema,

    plugins: [plugin],
  });
  const view = new EditorView(document.createElement('div'), {
    state,
  });
  it('customStyle command group initialization', () => {
    const newProp = {
      description: 'BIU',
      mode: 0,
      styleName: 'BIU',
      styles: {
        align: 'left',
        boldNumbering: true,
        boldSentence: true,
        fontName: 'Arial',
        fontSize: '14',
        isHidden: false,
        nextLineStyleName: 'Default',
        paragraphSpacingAfter: '3',
        toc: false,
      },
    };
    const customStyleList: Style[] = [];
    customStyleList.push(
      newProp,
      {
        description: '1-Bold-FS',
        mode: 0,
        styleName: '1-Bold-FS',
        styles: {
          align: 'left',
          boldNumbering: true,
          boldSentence: true,
          fontName: 'Arial',
          fontSize: '11',
          nextLineStyleName: 'None',
          strong: true,
          toc: false,
        },
      },
      {
        description: '1-Bold-FS',
        mode: 0,
        styleName: '1-Bold-FS',
        styles: {
          align: 'left',
          boldNumbering: true,
          boldSentence: true,
          em: true,
          fontName: 'Arial',
          fontSize: '11',
          nextLineStyleName: 'Bold',
          strong: true,
          toc: false,
          underline: true,
        },
      }
    );
    expect(primeStyles(customStyleList)).toBeUndefined();
  });
  it('should expose the Tiptap extension form', () => {
    expect(CustomstyleExtension).toBeDefined();
    expect(CustomstyleExtension.name).toBe('customstyle');
    expect(typeof CustomstyleExtension.config.addProseMirrorPlugins).toBe(
      'function'
    );
  });
  it('SHOULD HANDLE paste', () => {
    const boundHandlePaste = plugin?.props?.handlePaste?.bind(plugin);
    expect(
      boundHandlePaste(view, {}, { content: { content: [{ attrs: true }] } })
    ).toBeFalsy();
  });
  it('customStyle getCustomStyleByName', () => {
    const result = getCustomStyleByName('BIU');
    const style = {
      description: 'BIU',
      mode: 0,
      styleName: 'BIU',
      styles: {
        align: 'left',
        boldNumbering: true,
        boldSentence: true,
        fontName: 'Arial',
        fontSize: '14',
        isHidden: false,
        nextLineStyleName: 'Default',
        paragraphSpacingAfter: '3',
        toc: false,
      },
    };
    expect(result).toStrictEqual(style);
  });
  it('customStyle getCustomStyleByName (case 2)', () => {
    const result = getCustomStyleByName('BIU');
    const style = {
      description: 'BIU',
      mode: 0,
      styleName: 'BIU',
      styles: {
        align: 'left',
        boldNumbering: true,
        boldSentence: true,
        fontName: 'Arial',
        fontSize: '14',
        isHidden: false,
        nextLineStyleName: 'Default',
        paragraphSpacingAfter: '3',
        toc: false,
      },
    };
    expect(result).toStrictEqual(style);
  });
  it('isTransparent', () => {
    const bOK = isTransparent('rgba(0,0,0,0)');
    expect(bOK).toBeTruthy();
  });

  it('isTransparent input not given', () => {
    const bOK = isTransparent('');
    expect(bOK).toBeTruthy();
  });

  it('toCSSColor input not given', () => {
    const bOK = toCSSColor('');
    expect(bOK).toBe('');
  });
  //
  it('toCSSColor input  given', () => {
    const bOK = toCSSColor('rgb(174, 208, 230)');
    expect(bOK).toBe('#aed0e6');
  });

  it('toCSSColor input  given as transparent', () => {
    const bOK = toCSSColor('transparent');
    expect(bOK).toBe('rgba(0,0,0,0)');
  });
  it('isTransparent (case 2)', () => {
    const bOK = isTransparent('rgba(0,0,0,0)');
    expect(bOK).toBeTruthy();
  });

  it('isTransparent input not given (case 2)', () => {
    const bOK = isTransparent('');
    expect(bOK).toBeTruthy();
  });

  it('getHidenumberingFlag in customstyle', () => {
    primeStyles([], true);
    const bOK = getHidenumberingFlag();
    expect(bOK).toEqual(true);
  });

  it('getCustomStyleByLevel in customstyle', () => {
    const customstyle: Style[] = [];
    const style = {
      description: 'BIU',
      mode: 0,
      styleName: 'BIU',
      styles: {
        align: 'left',
        boldNumbering: true,
        boldSentence: true,
        fontName: 'Arial',
        fontSize: '14',
        isHidden: false,
        nextLineStyleName: 'Default',
        paragraphSpacingAfter: '3',
        toc: false,
      },
    };
    customstyle.push(
      style,
      {
        description: '1-Bold-FS',
        mode: 0,
        styleName: '1-Bold-FS',
        styles: {
          align: 'left',
          boldNumbering: true,
          boldSentence: true,
          fontName: 'Arial',
          fontSize: '11',
          hasNumbering: true,
          styleLevel: 2,
          nextLineStyleName: 'None',
          strong: true,
          toc: false,
        },
      },
      {
        description: '1-Bold-FS',
        mode: 0,
        styleName: '1-Bold-FS',
        styles: {
          align: 'left',
          boldNumbering: true,
          boldSentence: true,
          em: true,
          fontName: 'Arial',
          fontSize: '11',
          nextLineStyleName: 'Bold',
          strong: true,
          toc: false,
          underline: true,
          styleLevel: 1,
        },
      }
    );
    primeStyles(customstyle);
    const levelstyle = getCustomStyleByLevel(2);
    const result = {
      description: '1-Bold-FS',
      mode: 0,
      styleName: '1-Bold-FS',
      styles: {
        align: 'left',
        boldNumbering: true,
        boldSentence: true,
        fontName: 'Arial',
        fontSize: '11',
        hasNumbering: true,
        nextLineStyleName: 'None',
        strong: true,
        toc: false,
        styleLevel: 2,
      },
    };
    expect(levelstyle).toEqual(result);
  });

  it('isCustomStyleExists in customstyle', () => {
    const bOK = isCustomStyleExists('aabbcc');
    expect(bOK).toEqual(false);
  });

  it('isCustomStyleExists in customstyle (case 2)', () => {
    const customstyle: Style[] = [];
    const style = {
      description: 'BIU',
      mode: 0,
      styleName: 'BIU',
      styles: {
        align: 'left',
        boldNumbering: true,
        boldSentence: true,
        fontName: 'Arial',
        fontSize: '14',
        isHidden: false,
        nextLineStyleName: 'Default',
        paragraphSpacingAfter: '3',
        toc: false,
      },
    };
    customstyle.push(
      style,
      {
        description: '1-Bold-FS',
        mode: 0,
        styleName: '1-Bold-FS',
        styles: {
          align: 'left',
          boldNumbering: true,
          boldSentence: true,
          fontName: 'Arial',
          fontSize: '11',
          nextLineStyleName: 'None',
          strong: true,
          toc: false,
        },
      },
      {
        description: '1-Bold-Level',
        mode: 0,
        styleName: '1-Bold-Level',
        styles: {
          align: 'left',
          boldNumbering: true,
          boldSentence: true,
          em: true,
          fontName: 'Arial',
          fontSize: '11',
          nextLineStyleName: 'BIU',
          strong: true,
          toc: false,
          underline: true,
          styleLevel: 1,
        },
      }
    );
    primeStyles(customstyle);
    const bOK = isCustomStyleExists('BIU');

    expect(bOK).toEqual(true);
  });

  it('getCustomStyleByName in customstyle', () => {
    const customstyle: Style[] = [];
    const style = {
      description: 'BIU',
      mode: 0,
      styleName: 'BIU',
      styles: {
        align: 'left',
        boldNumbering: true,
        boldSentence: true,
        fontName: 'Arial',
        fontSize: '14',
        isHidden: false,
        nextLineStyleName: 'Default',
        paragraphSpacingAfter: '3',
        toc: false,
      },
    };
    customstyle.push(
      style,
      {
        description: '1-Bold-FS',
        mode: 0,
        styleName: '1-Bold-FS',
        styles: {
          align: 'left',
          boldNumbering: true,
          boldSentence: true,
          fontName: 'Arial',
          fontSize: '11',
          nextLineStyleName: 'None',
          strong: true,
          toc: false,
        },
      },
      {
        styleName: 'Normal',
        mode: 0,
        description: 'Normal Style',
        styles: {
          align: 'left',
          boldNumbering: true,
          boldSentence: true,
          fontName: 'Tahoma',
          fontSize: '12',
          nextLineStyleName: 'Normal',
          paragraphSpacingAfter: '3',
          toc: false,
          isHidden: true,
        },
      }
    );
    primeStyles(customstyle);
    const result = getCustomStyleByName('Normal');
    const styleObj = {
      styleName: 'Normal',
      mode: 0,
      description: 'Normal Style',
      styles: {
        align: 'left',
        boldNumbering: true,
        boldSentence: true,
        fontName: 'Tahoma',
        fontSize: '12',
        nextLineStyleName: 'Normal',
        paragraphSpacingAfter: '3',
        toc: false,
        isHidden: true,
      },
    };

    expect(result).toEqual(styleObj);
  });

  it('synchronizes configured styles for stateless rendering fallbacks', () => {
    const customstyle: Style[] = [];
    const style = {
      description: 'BIU',
      mode: 0,
      styleName: 'BIU',
      styles: {
        align: 'left',
        boldNumbering: true,
        boldSentence: true,
        fontName: 'Arial',
        fontSize: '14',
        isHidden: false,
        nextLineStyleName: 'Default',
        paragraphSpacingAfter: '3',
        toc: false,
      },
    };
    customstyle.push(
      style,
      {
        description: '1-Bold-FS',
        mode: 0,
        styleName: '1-Bold-FS',
        styles: {
          align: 'left',
          boldNumbering: true,
          boldSentence: true,
          fontName: 'Arial',
          fontSize: '11',
          nextLineStyleName: 'None',
          strong: true,
          toc: false,
        },
      },
      {
        description: '1-Bold-FS',
        mode: 0,
        styleName: '1-Bold-FS',
        styles: {
          align: 'left',
          boldNumbering: true,
          boldSentence: true,
          em: true,
          fontName: 'Arial',
          fontSize: '11',
          nextLineStyleName: 'Bold',
          strong: true,
          toc: false,
          underline: true,
          styleLevel: 1,
        },
      }
    );
    primeStyles(customstyle);

    expect(getCustomStyleByName('BIU').styleName).toEqual('BIU');
  });

  it('getCustomStyleCommands in CustomStyleCommand', () => {
    const selection = TextSelection.create(view.state.doc, 1, 2);
    const tr = view.state.tr.setSelection(selection);
    view.updateState(
      view.state.reconfigure({ plugins: [plugin, new TestPlugin()] })
    );

    view.dispatch(tr);
    const styleprops = {
      align: 'left',
      boldNumbering: true,
      boldSentence: true,
      em: true,
      fontName: 'Arial',
      fontSize: 11,
      nextLineStyleName: 'Bold',
      strong: true,
      toc: false,
      underline: true,
      styleLevel: '1',
      color: '#f20d0d',
      strike: true,
      super: true,
      paragraphSpacingAfter: '2',
      paragraphSpacingBefore: '2',
      textHighlight: '#e87da8',
      indent: '6',
      isLevelbased: true,
      lineHeight: '1.5',
    };
    expect(ccommand.getCustomStyleCommands(styleprops)).toBeDefined();

    const styleprops1 = {
      align: 'left',
      boldNumbering: true,
      boldSentence: true,
      em: false,
      fontName: 'Arial',
      fontSize: 11,
      nextLineStyleName: 'Bold',
      strong: false,
      toc: false,
      underline: false,
      styleLevel: '1',
      color: '#f20d0d',
      strike: false,
      super: false,
      paragraphSpacingAfter: '2',
      paragraphSpacingBefore: '2',
      textHighlight: '#e87da8',
      indent: null,
      isLevelbased: false,
      lineHeight: '1.5',
    };
    expect(ccommand.getCustomStyleCommands(styleprops1)).toBeDefined();
  });
});
describe('UI', () => {
  it('Should get customstyle', () => {
    const styleprops = {
      isHidden: false,
      align: 'left',
      boldNumbering: true,
      boldSentence: true,
      em: true,
      fontName: 'Arial',
      fontSize: '11',
      nextLineStyleName: 'Bold',
      strong: true,
      toc: false,
      underline: true,
      styleLevel: 1,
      color: '#f20d0d',
      strike: true,
      super: true,
      paragraphSpacingAfter: '2',
      paragraphSpacingBefore: '2',
      textHighlight: '#e87da8',
      indent: '6',
      isLevelbased: true,
      lineHeight: '1.5',
    };
    const expected = {
      backgroundColor: '#e87da8',
      color: '#f20d0d',
      fontName: 'Arial',
      fontSize: '11',
      fontStyle: 'italic',
      fontWeight: 'bold',
      lineHeight: '1.5',
      textDecoration: 'underline',
      textDecorationLine: 'line-through',
      verticalAlign: 'super',
    };
    const res = CustStyl.getCustomStyle(styleprops);

    expect(res).toStrictEqual(expected);
  });
});

describe('Style Plugin Execute', () => {
  const testData = ['none', 'newstyle', 'editall', 'clearstyle'];
  test.each(testData)('myFunc work correctly for %s', (val) => {
    vi.spyOn(DOMfunc, 'toCustomStyleDOM').mockReturnValue(['p', attrs, 0]);
    const plugin = new CustomstylePlugin({ ...testStyleOptions, hideNumbering: false });
    const effSchema = mockSchema;
    const { doc, p } = builders(effSchema, { p: { nodeType: 'paragraph' } });
    const state = EditorState.create({
      doc: doc(p('Hello World!!!')),
      schema: mockSchema,
      plugins: [plugin],
    });
    const view = {
      dispatch: () => {
        return {};
      },
    };

    const customcommand = new CustomStyleCommand(val, val);
    const res = customcommand.execute(
      state,
      view.dispatch,
      view as unknown as EditorView
    );
    const expected = val === 'clearstyle' ? true : val === 'none' ? res : false;
    expect(res).toStrictEqual(expected);
  });
});

describe('Custom Style Plugin pass', () => {
  const observedElement = document.createElement('div');

  const observer = new MutationObserver((_mutations) => undefined);

  observer.observe(observedElement, { childList: true });

  const newNode = document.createElement('div');
  observedElement.appendChild(newNode); // This will trigger the docChange event

  vi.doMock('./index', () =>
    mockModule(async () => {
      const originalModule = await vi.importActual('./index');
      return {
        ...originalModule,
        __esModule: true,
        default: {
          ...(originalModule.default as Record<string, unknown>),
          isDocChanged: vi.fn(() => true),
        },
      };
    })
  );
  const plugin = new CustomstylePlugin(testStyleOptions);
  const editor = createEditor(doc(p('<cursor>')), {
    plugins: [plugin],
  });
  const state = EditorState.create({
    doc: doc(p('Hello World!!!')),
    schema: mockSchema,
    selection: editor.selection,
    plugins: [new CustomstylePlugin(testStyleOptions)],
  });

  const selection = TextSelection.create(editor.view.state.doc, 0, 0);
  const tr = editor.view.state.tr.setSelection(selection);
  editor.view.updateState(editor.view.state.reconfigure({ plugins: [plugin] }));

  editor.view.dispatch(tr);

  it('Test 1', () => {
    const props = {
      dispatch: () => {},
      editorState: state,
      editorView: editor.view,
    };
    const command = new CustomstyleDropDownCommand(props);

    expect(command.props).toBe(props);
  });
  it('should call uuid', () => {
    const id = uuid();
    expect(id).toBeDefined();
  });
});

describe('Cus Style Plugin-Pass', () => {
  const styl = {
    styleName: 'A_12',
    mode: 1,
    styles: {
      align: 'left',
      boldNumbering: true,
      toc: false,
      isHidden: false,
      boldSentence: true,
      nextLineStyleName: 'A_12',
      fontName: 'Aclonica',
      fontSize: '14',
      strong: true,
      styleLevel: '2',
      hasBullet: true,
      bulletLevel: '272A',
      hasNumbering: false,
    },
    toc: false,
    isHidden: false,
  };
  const styl2 = {
    styleName: 'A_123',
    mode: 1,
    styles: {
      align: 'left',
      boldNumbering: true,
      toc: false,
      isHidden: false,
      boldSentence: true,
      nextLineStyleName: 'A_12',
      fontName: 'Aclonica',
      fontSize: '14',
      strong: true,
      styleLevel: '2',
      hasBullet: true,
      bulletLevel: '272A',
      hasNumbering: false,
    },
    toc: false,
    isHidden: false,
  };

  const plugin = new CustomstylePlugin({ styles: [styl, styl2], hideNumbering: true });

  const mockSchema = {
    nodes: {
      doc: {
        content: 'paragraph+',
      },
      paragraph: {
        attrs: {
          align: {
            default: null,
          },
          color: {
            default: null,
          },
          id: {
            default: null,
          },
          indent: {
            default: null,
          },
          lineSpacing: {
            default: null,
          },
          paddingBottom: {
            default: null,
          },
          paddingTop: {
            default: null,
          },
          capco: {
            default: null,
          },
        },
        content: 'inline*',
        group: 'block',
        parseDOM: [
          {
            tag: 'p',
          },
        ],
      },
    },
    marks: {
      link: {
        attrs: {
          href: 'test_href',
        },
      },
      em: {
        parseDOM: [
          {
            tag: 'i',
          },
          {
            tag: 'em',
          },
          {
            style: 'font-style=italic',
          },
        ],
        attrs: {
          overridden: {
            hasDefault: true,
            default: false,
          },
        },
      },
      strong: {
        parseDOM: [
          {
            tag: 'strong',
          },
          {
            tag: 'b',
          },
          {
            style: 'font-weight',
          },
        ],
        attrs: {
          overridden: {
            hasDefault: true,
            default: false,
          },
        },
      },
      underline: {
        parseDOM: [
          {
            tag: 'u',
          },
          {
            style: 'text-decoration-line',
          },
          {
            style: 'text-decoration',
          },
        ],
        attrs: {
          overridden: {
            hasDefault: true,
            default: false,
          },
        },
      },
    },
    spec: {
      nodes: {
        doc: {
          content: 'paragraph+',
        },
        content: [
          'doc',
          {
            attrs: {
              layout: {
                default: null,
              },
              padding: {
                default: null,
              },
              width: {
                default: null,
              },
              counterFlags: {
                default: null,
              },
              capcoMode: {
                default: 0,
              },
            },
            content: 'block+',
          },
          'paragraph',
          {
            attrs: {
              align: {
                default: null,
              },
              color: {
                default: null,
              },
              id: {
                default: null,
              },
              indent: {
                default: null,
              },
              lineSpacing: {
                default: null,
              },
              paddingBottom: {
                default: null,
              },
              paddingTop: {
                default: null,
              },
              capco: {
                default: null,
              },
            },
            content: 'inline*',
            group: 'block',
            parseDOM: [
              {
                tag: 'p',
              },
            ],
          },
          'blockquote',
          {
            attrs: {
              align: {
                default: null,
              },
              color: {
                default: null,
              },
              id: {
                default: null,
              },
              indent: {
                default: null,
              },
              lineSpacing: {
                default: null,
              },
              paddingBottom: {
                default: null,
              },
              paddingTop: {
                default: null,
              },
              capco: {
                default: null,
              },
            },
            content: 'inline*',
            group: 'block',
            parseDOM: [
              {
                tag: 'blockquote',
              },
            ],
            defining: true,
          },
          'horizontal_rule',
          {
            attrs: {
              pageBreak: {
                default: null,
              },
            },
            group: 'block',
            parseDOM: [
              {
                tag: 'hr',
              },
            ],
          },
          'heading',
          {
            attrs: {
              align: {
                default: null,
              },
              color: {
                default: null,
              },
              id: {
                default: null,
              },
              indent: {
                default: null,
              },
              lineSpacing: {
                default: null,
              },
              paddingBottom: {
                default: null,
              },
              paddingTop: {
                default: null,
              },
              level: {
                default: 1,
              },
              capco: {
                default: null,
              },
            },
            content: 'inline*',
            group: 'block',
            parseDOM: [
              {
                tag: 'h1',
              },
              {
                tag: 'h2',
              },
              {
                tag: 'h3',
              },
              {
                tag: 'h4',
              },
              {
                tag: 'h5',
              },
              {
                tag: 'h6',
              },
            ],
            defining: true,
          },
          'text',
          {
            group: 'inline',
          },
          'math',
          {
            inline: true,
            attrs: {
              align: {
                default: null,
              },
              latex: {
                default: '',
              },
            },
            group: 'inline',
            draggable: true,
            parseDOM: [
              {
                tag: 'math[data-latex]',
              },
              {
                tag: 'span[data-latex]',
              },
            ],
          },
          'hard_break',
          {
            inline: true,
            group: 'inline',
            selectable: false,
            parseDOM: [
              {
                tag: 'br',
              },
            ],
          },
          'bullet_list',
          {
            attrs: {
              id: {
                default: null,
              },
              indent: {
                default: 0,
              },
              listStyleType: {
                default: null,
              },
            },
            group: 'block',
            content: 'list_item+',
            parseDOM: [
              {
                tag: 'ul',
              },
            ],
          },
          'ordered_list',
          {
            attrs: {
              id: {
                default: null,
              },
              counterReset: {
                default: null,
              },
              indent: {
                default: 0,
              },
              following: {
                default: null,
              },
              listStyleType: {
                default: null,
              },
              name: {
                default: null,
              },
              start: {
                default: 1,
              },
              type: {
                default: 'decimal',
              },
              styleName: {
                default: 'None',
              },
            },
            group: 'block',
            content: 'list_item+',
            parseDOM: [
              {
                tag: 'ol',
              },
            ],
          },
          'list_item',
          {
            attrs: {
              align: {
                default: null,
              },
            },
            content: 'paragraph block*',
            parseDOM: [
              {
                tag: 'li',
              },
            ],
          },
          'bookmark',
          {
            inline: true,
            attrs: {
              id: {
                default: null,
              },
              visible: {
                default: null,
              },
            },
            group: 'inline',
            draggable: true,
            parseDOM: [
              {
                tag: 'a[data-bookmark-id]',
              },
            ],
          },
          'table',
          {
            content: 'table_row+',
            tableRole: 'table',
            isolating: true,
            group: 'block',
            parseDOM: [
              {
                tag: 'table',
                style: 'border',
              },
            ],
            attrs: {
              marginLeft: {
                default: null,
              },
              vignette: {
                default: false,
              },
            },
          },
          'table_row',
          {
            content: '(table_cell | table_header)*',
            tableRole: 'row',
            parseDOM: [
              {
                tag: 'tr',
              },
            ],
          },
          'table_cell',
          {
            content: 'block+',
            attrs: {
              colspan: {
                default: 1,
              },
              rowspan: {
                default: 1,
              },
              colwidth: {
                default: null,
              },
              borderColor: {
                default: null,
              },
              background: {
                default: null,
              },
              vignette: {
                default: false,
              },
            },
            tableRole: 'cell',
            isolating: true,
            parseDOM: [
              {
                tag: 'td',
              },
            ],
          },
          'table_header',
          {
            content: 'block+',
            attrs: {
              colspan: {
                default: 1,
              },
              rowspan: {
                default: 1,
              },
              colwidth: {
                default: null,
              },
              borderColor: {
                default: null,
              },
              background: {
                default: null,
              },
            },
            tableRole: 'header_cell',
            isolating: true,
            parseDOM: [
              {
                tag: 'th',
              },
            ],
          },
        ],
        text: {},
        paragraph: {
          content: 'text*',
          group: 'block',
          parseDOM: [{ tag: 'p' }],
          toDOM() {
            return ['p', 0];
          },
        },
      },
      marks: {
        content: [
          'link',
          {
            attrs: {
              href: { default: null },
              rel: { default: 'noopener noreferrer nofollow' },
              target: { default: 'blank' },
              title: { default: null },
            },
            inclusive: false,
            parseDOM: [{ tag: 'a[href]' }],
          },
        ],
      },
    },
  };
  for (const nodeType in mockSchema.nodes) {
    if (Object.prototype.hasOwnProperty.call(mockSchema.nodes, nodeType)) {
      const nodeSpec = mockSchema.nodes[nodeType];
      const validContent: string[] = [];
      for (let i = 0; i < nodeSpec.content.length; i++) {
        const type = nodeSpec.content[i];
        if (typeof type === 'string') {
          validContent.push(type);
        } else {
          validContent.push(type.name);
        }
      }
      nodeSpec.validContent = validContent;
    }
  }

  it('should be defined', () => {
    expect(plugin).toBeDefined();
  });

  it('resetTheDefaultStyleNameToNone should return RESERVED_STYLE_NONE when styleName is default', () => {
    expect(resetTheDefaultStyleNameToNone('Default')).toBe('None');
  });
  it('should return newAttrs when RESERVED_STYLE_NONE  is nextLineStyle', () => {
    const newattrs = {
      align: 'left',
      color: null,
      id: '',
      indent: null,
      lineSpacing: '125%',
      paddingBottom: null,
      paddingTop: null,
      capco: null,
      styleName: 'A11-Rename',
    };
    expect(setNodeAttrs('Normal', newattrs)).toStrictEqual({
      align: 'left',
      capco: null,
      color: null,
      id: '',
      indent: null,
      lineSpacing: '125%',
      paddingBottom: null,
      paddingTop: null,
      styleName: 'Normal',
    });
  });
  it('should return newAttrs when RESERVED_STYLE_NONE  is not nextLineStyle', () => {
    vi.spyOn(CustStyl, 'getCustomStyleByName').mockReturnValue({
      styles: { indent: '10', align: 'left', lineHeight: '10' },
      styleName: '',
    });
    const newattrs = {
      align: 'left',
      color: null,
      id: '',
      indent: null,
      lineSpacing: null,
      paddingBottom: null,
      paddingTop: null,
      capco: null,
      styleName: 'A11-Rename',
    };
    expect(setNodeAttrs('test', newattrs)).toStrictEqual({
      align: 'left',
      capco: null,
      color: null,
      id: '',
      indent: null,
      lineSpacing: null,
      paddingBottom: null,
      paddingTop: null,
      styleName: 'test',
    });
  });
  it('should return newAttrs when RESERVED_STYLE_NONE  is not nextLineStyle branch coverage', () => {
    vi.spyOn(CustStyl, 'getCustomStyleByName').mockReturnValue({
      styles: { indent: '10', align: 'left', lineHeight: '' },
      styleName: '',
    });
    const newattrs = {
      align: 'left',
      color: null,
      id: '',
      indent: null,
      lineSpacing: null,
      paddingBottom: null,
      paddingTop: null,
      capco: null,
      styleName: 'A11-Rename',
      innerLink: '#uuid',
    };
    expect(setNodeAttrs('test', newattrs)).toStrictEqual({
      align: 'left',
      capco: null,
      color: null,
      id: '',
      indent: null,
      lineSpacing: null,
      paddingBottom: null,
      paddingTop: null,
      styleName: 'test',
      innerLink: null,
    });
  });
  it('should handle setNodeAttrs when nextLineStyleName is null', () => {
    vi.spyOn(CustStyl, 'getCustomStyleByName').mockReturnValue({
      styles: { indent: '10', align: 'left', lineHeight: '' },
      styleName: '',
    });
    const newattrs = {
      align: 'left',
      color: null,
      id: '',
      indent: null,
      lineSpacing: null,
      paddingBottom: null,
      paddingTop: null,
      capco: null,
      styleName: 'A11-Rename',
    };
    expect(setNodeAttrs(null, newattrs)).toStrictEqual(newattrs);
  });
  it('should handle setNodeAttrs when nextLineStyleName is Normal', () => {
    vi.spyOn(CustStyl, 'getCustomStyleByName').mockReturnValue(
      'Normal' as unknown as Style
    );
    const newattrs = {
      align: 'left',
      color: null,
      id: '',
      indent: null,
      lineSpacing: null,
      paddingBottom: null,
      paddingTop: null,
      capco: null,
      styleName: 'A11-Rename',
    };
    expect(setNodeAttrs('Normal', newattrs)).toStrictEqual(newattrs);
  });

  it('should handle applyStyleForNextParagraph', () => {
    vi.spyOn(CustStyl, 'getCustomStyleByName').mockReturnValue({
      styles: {
        indent: '10',
        align: 'left',
        lineHeight: '',
        nextLineStyleName: 'Normal',
      },
      styleName: '',
    });
    const schema1 = new Schema({
      nodes: {
        doc: {
          attrs: {
            layout: { default: null },
            padding: { default: null },
            width: { default: null },
            counterFlags: { default: null },
            capcoMode: { default: 0 },
          },
          content: 'paragraph+',
        },
        paragraph: {
          attrs: {
            align: { default: 'left' },
            color: { default: null },
            id: { default: null },
            indent: { default: null },
            lineSpacing: { default: null },
            paddingBottom: { default: null },
            paddingTop: { default: null },
            capco: { default: null },
            styleName: { default: 'AFDP Bullet' },
          },
          content: 'text*',
          marks: '',
        },
        text: {
          marks: 'mark-font-size mark-font-type',
        },
      },
      marks: {
        'mark-font-size': {
          attrs: {
            pt: { default: 11 },
            overridden: { default: false },
          },
        },
        'mark-font-type': {
          attrs: {
            name: { default: 'Arial' },
            overridden: { default: false },
          },
        },
      },
    });

    const prevstate = {
      schema: schema1,
      doc: schema1.nodeFromJSON({
        type: 'doc',
        attrs: {
          layout: null,
          padding: null,
          width: null,
          counterFlags: null,
          capcoMode: 0,
        },
        content: [
          {
            type: 'paragraph',
            attrs: {
              align: 'left',
              color: null,
              id: null,
              indent: null,
              lineSpacing: null,
              paddingBottom: null,
              paddingTop: null,
              capco: null,
              styleName: 'AFDP Bullet',
            },
            content: [
              {
                type: 'text',
                marks: [],
                text: 'Your text here previous',
              },
            ],
          },
          // {
          //   type: 'paragraph',
          //   attrs: {

          //   },
          //   content: [
          //     {
          //       type: 'text',
          //       marks: [],
          //       text: 'Your text here previous',
          //     },
          //   ],
          // },
        ],
      }),
      selection: { from: 2, to: 4 },
    };

    const schema2 = new Schema({
      nodes: {
        doc: {
          attrs: {
            layout: { default: null },
            padding: { default: null },
            width: { default: null },
            counterFlags: { default: null },
            capcoMode: { default: 0 },
          },
          content: 'paragraph+',
        },
        paragraph: {
          attrs: {
            align: { default: 'left' },
            color: { default: null },
            id: { default: null },
            indent: { default: null },
            lineSpacing: { default: null },
            paddingBottom: { default: null },
            paddingTop: { default: null },
            capco: { default: null },
            styleName: { default: 'AFDP Bullet' },
          },
          content: 'text*',
          marks: '',
        },
        hard_break: {
          inline: true,
          group: 'inline',
          selectable: false,
          parseDOM: [{ tag: 'br' }],
          toDOM() {
            return ['br'];
          },
        },
        text: {
          marks: 'mark-font-size mark-font-type',
        },
      },
      marks: {
        'mark-font-size': {
          attrs: {
            pt: { default: 11 },
            overridden: { default: false },
          },
        },
        'mark-font-type': {
          attrs: {
            name: { default: 'Arial' },
            overridden: { default: false },
          },
        },
      },
    });

    const nextstate = {
      schema: schema2,
      doc: schema2.nodeFromJSON({
        type: 'doc',
        attrs: {
          layout: null,
          padding: null,
          width: null,
          counterFlags: null,
          capcoMode: 0,
        },
        content: [
          {
            type: 'paragraph',
            attrs: {
              align: 'left',
              color: null,
              id: null,
              indent: null,
              lineSpacing: null,
              paddingBottom: null,
              paddingTop: null,
              capco: null,
              styleName: 'AFDP Bullet',
            },
            content: [
              {
                type: 'text',
                marks: [],
                text: 'N',
              },
            ],
          },
          {
            type: 'paragraph',
            attrs: {
              align: 'left',
              color: null,
              id: null,
              indent: null,
              lineSpacing: null,
              paddingBottom: null,
              paddingTop: null,
              capco: null,
              styleName: 'AFDP Bullet',
            },
            content: [
              {
                type: 'text',
                marks: [],
                text: 'N',
              },
            ],
          },
          {
            type: 'paragraph',
            attrs: {
              align: 'left',
              color: null,
              id: null,
              indent: null,
              lineSpacing: null,
              paddingBottom: null,
              paddingTop: null,
              capco: null,
              styleName: 'AFDP Bullet',
            },
            content: [
              {
                type: 'text',
                marks: [],
                text: 'N',
              },
            ],
          },
        ],
      }),
      selection: { from: 4, to: 8 },
    };

    const schema3 = new Schema({
      nodes: {
        doc: {
          attrs: {
            layout: { default: null },
            padding: { default: null },
            width: { default: null },
            counterFlags: { default: null },
            capcoMode: { default: 0 },
          },
          content: 'paragraph+',
        },
        paragraph: {
          attrs: {
            align: { default: 'left' },
            color: { default: null },
            id: { default: null },
            indent: { default: null },
            lineSpacing: { default: null },
            paddingBottom: { default: null },
            paddingTop: { default: null },
            capco: { default: null },
            styleName: { default: 'AFDP Bullet' },
          },
          content: 'text*',
          marks: '',
        },
        text: {
          marks: 'mark-font-size mark-font-type',
        },
      },
      marks: {
        'mark-font-size': {
          attrs: {
            pt: { default: 11 },
            overridden: { default: false },
          },
        },
        'mark-font-type': {
          attrs: {
            name: { default: 'Arial' },
            overridden: { default: false },
          },
        },
      },
    });
    const mockState = {
      schema: schema3,
      doc: schema3.nodeFromJSON({
        type: 'doc',
        attrs: {
          layout: null,
          padding: null,
          width: null,
          counterFlags: null,
          capcoMode: 0,
        },
        content: [
          {
            type: 'paragraph',
            attrs: {
              align: 'left',
              color: null,
              id: null,
              indent: null,
              lineSpacing: null,
              paddingBottom: null,
              paddingTop: null,
              capco: null,
              styleName: 'AFDP Bullet',
            },
            content: [
              {
                type: 'text',
                marks: [],
                text: 'Your text here',
              },
            ],
          },
        ],
      }),
    };
    const editorContainer = document.createElement('div');
    document.body.appendChild(editorContainer);

    // Create an editor view with the EditorState and the HTML element
    const mockview = {
      state: mockState,
      input: { lastKeyCode: 13 },
    };

    const schematr = new Schema({
      nodes: {
        doc: {
          content: 'paragraph+',
        },
        paragraph: {
          content: 'text*',
          attrs: {
            align: { default: 'left' },
            color: { default: null },
            id: { default: null },
            indent: { default: null },
            lineSpacing: { default: null },
            paddingBottom: { default: null },
            paddingTop: { default: null },
            capco: { default: null },
            styleName: { default: 'AFDP Bullet' },
          },
          parseDOM: [{ tag: 'p' }],
          toDOM() {
            return ['p', 0];
          },
        },
        text: {
          marks: 'mark-font-size mark-font-type',
          parseDOM: [{ tag: 'span' }],
          toDOM() {
            return ['span', 0];
          },
        },
      },
      marks: {
        'mark-font-size': {
          attrs: {
            pt: { default: 11 },
            overridden: { default: false },
          },
          parseDOM: [
            {
              style: 'font-size',
              getAttrs(value) {
                return { pt: parseInt(value as string), overridden: false };
              },
            },
          ],
          toDOM(mark) {
            return ['span', { style: `font-size: ${mark.attrs.pt}px` }, 0];
          },
        },
        'mark-font-type': {
          attrs: {
            name: { default: 'Arial' },
            overridden: { default: false },
          },
          parseDOM: [
            {
              style: 'font-family',
              getAttrs(value) {
                return { name: value, overridden: false };
              },
            },
          ],
          toDOM(mark) {
            return ['span', { style: `font-family: ${mark.attrs.name}` }, 0];
          },
        },
      },
    });
    const transaction1 = new Transaction(schematr as unknown as Node);

    const json = {
      doc: {
        type: 'doc',
        attrs: {
          layout: null,
          padding: null,
          width: null,
          counterFlags: null,
          capcoMode: 0,
        },
        content: [
          {
            type: 'paragraph',
            attrs: {
              align: 'left',
              color: null,
              id: null,
              indent: null,
              lineSpacing: null,
              paddingBottom: null,
              paddingTop: null,
              capco: null,
              styleName: 'AFDP Bullet',
            },
            content: [
              {
                type: 'text',
                marks: [
                  {
                    type: 'mark-font-size',
                    attrs: {
                      pt: 11,
                      overridden: false,
                    },
                  },
                  {
                    type: 'mark-font-type',
                    attrs: {
                      name: 'Arial',
                      overridden: false,
                    },
                  },
                ],
                text: 'gdsdfgfhfgsh',
              },
            ],
          },
          {
            type: 'paragraph',
            attrs: {
              align: 'left',
              color: null,
              id: null,
              indent: null,
              lineSpacing: null,
              paddingBottom: null,
              paddingTop: null,
              capco: 'TBD',
              styleName: 'AFDP Bullet',
            },
          },
        ],
      },
      steps: [],
      docs: [],
      mapping: {
        maps: [],
        from: 0,
        to: 0,
      },
      curSelectionFor: 0,
      updated: 0,
      meta: {},
      time: 1685513344299,
      curSelection: {
        type: 'text',
        anchor: 15,
        head: 15,
      },
      storedMarks: null,
    };

    transaction1.doc = schematr.nodeFromJSON(json.doc);
    transaction1.addStoredMark = () => {
      return {} as unknown as Transaction;
    };
    transaction1.storedMarks = json.storedMarks;
    transaction1.setNodeMarkup = () => {
      return transaction1;
    };

    expect(
      applyStyleForNextParagraph(
        prevstate as unknown as ApplyNextState,
        nextstate as unknown as ApplyNextState,
        transaction1,
        mockview as unknown as ApplyNextView
      )
    ).toBeDefined();
    const nextstate1 = {
      schema: schema2,
      doc: schema2.nodeFromJSON({
        type: 'doc',
        attrs: {
          layout: null,
          padding: null,
          width: null,
          counterFlags: null,
          capcoMode: 0,
        },
        content: [
          {
            type: 'paragraph',
            attrs: {
              align: 'left',
              color: null,
              id: null,
              indent: null,
              lineSpacing: null,
              paddingBottom: null,
              paddingTop: null,
              capco: null,
              styleName: 'AFDP Bullet',
            },
            content: [],
          },
          {
            type: 'paragraph',
            attrs: {
              align: 'left',
              color: null,
              id: null,
              indent: null,
              lineSpacing: null,
              paddingBottom: null,
              paddingTop: null,
              capco: null,
              styleName: 'AFDP Bullet',
            },
            content: [],
          },
          {
            type: 'paragraph',
            attrs: {
              align: 'left',
              color: null,
              id: null,
              indent: null,
              lineSpacing: null,
              paddingBottom: null,
              paddingTop: null,
              capco: null,
              styleName: 'AFDP Bullet',
            },
            content: [],
          },
        ],
      }),
      selection: { from: 2, to: 8 },
    };
    const prevstate1 = {
      schema: schema1,
      doc: schema1.nodeFromJSON({
        type: 'doc',
        attrs: {
          layout: null,
          padding: null,
          width: null,
          counterFlags: null,
          capcoMode: 0,
        },
        content: [
          {
            type: 'paragraph',
            attrs: {
              align: 'left',
              color: null,
              id: null,
              indent: null,
              lineSpacing: null,
              paddingBottom: null,
              paddingTop: null,
              capco: null,
              styleName: 'AFDP Bullet',
            },
            content: [
              {
                type: 'text',
                marks: [],
                text: 'Your text here previous',
              },
            ],
          },
        ],
      }),
      selection: { from: 1, to: 4 },
    };
    expect(
      applyStyleForNextParagraph(
        prevstate1 as unknown as ApplyNextState,
        nextstate1 as unknown as ApplyNextState,
        transaction1,
        mockview as unknown as ApplyNextView
      )
    ).toBeDefined();
    vi.spyOn(CustStyl, 'getCustomStyleByName').mockReturnValue({
      styles: {
        indent: '10',
        align: 'left',
        lineHeight: '',
        nextLineStyleName: '',
      },
      styleName: '',
    });
    // When no next-paragraph context applies, the incoming tr is
    // propagated unchanged (it used to be dropped via a null return).
    expect(
      applyStyleForNextParagraph(
        prevstate1 as unknown as ApplyNextState,
        nextstate1 as unknown as ApplyNextState,
        transaction1,
        mockview as unknown as ApplyNextView
      )
    ).toBe(transaction1);
    expect(
      applyStyleForNextParagraph(
        prevstate1 as unknown as ApplyNextState,
        nextstate1 as unknown as ApplyNextState,
        null,
        mockview as unknown as ApplyNextView
      )
    ).toBeNull();
    expect(
      applyStyleForNextParagraph(
        prevstate1 as unknown as ApplyNextState,
        nextstate1 as unknown as ApplyNextState,
        null,
        null
      )
    ).toBeNull();
    expect(
      applyStyleForNextParagraph({}, {}, {} as unknown as ApplyNextTr, {
        input: { lastKeyCode: 10 },
      })
    ).toBeDefined();
    const spymhod = vi.spyOn(ccommand, 'getStyleLevel').mockReturnValue(2);
    vi.spyOn(CustStyl, 'getCustomStyleByLevel').mockReturnValue({
      styles: {
        indent: '10',
        align: 'left',
        lineHeight: '',
        nextLineStyleName: 'Normal',
      },
    } as unknown as null);
    spymhod.mockClear();
  });
  it('should handle function manageHierarchyOnDelete nodesBeforeSelection.length > 0', () => {
    vi.spyOn(CustStyl, 'getCustomStyleByName').mockReturnValue({
      styles: {
        indent: '10',
        align: 'left',
        lineHeight: '',
        nextLineStyleName: 'Normal',
      },
      styleName: '',
    });
    const schema1 = new Schema({
      nodes: {
        doc: {
          attrs: {
            layout: { default: null },
            padding: { default: null },
            width: { default: null },
            counterFlags: { default: null },
            capcoMode: { default: 0 },
          },
          content: 'paragraph+',
        },
        paragraph: {
          attrs: {
            align: { default: 'left' },
            color: { default: null },
            id: { default: null },
            indent: { default: null },
            lineSpacing: { default: null },
            paddingBottom: { default: null },
            paddingTop: { default: null },
            capco: { default: null },
            styleName: { default: 'AFDP Bullet' },
          },
          content: 'text*',
          marks: '',
        },
        text: {
          marks: 'mark-font-size mark-font-type',
        },
      },
      marks: {
        'mark-font-size': {
          attrs: {
            pt: { default: 11 },
            overridden: { default: false },
          },
        },
        'mark-font-type': {
          attrs: {
            name: { default: 'Arial' },
            overridden: { default: false },
          },
        },
      },
    });
    const prevstate = {
      schema: schema1,
      doc: schema1.nodeFromJSON({
        type: 'doc',
        attrs: {
          layout: null,
          padding: null,
          width: null,
          counterFlags: null,
          capcoMode: 0,
        },
        content: [
          {
            type: 'paragraph',
            attrs: {
              align: 'left',
              color: null,
              id: null,
              indent: null,
              lineSpacing: null,
              paddingBottom: null,
              paddingTop: null,
              capco: null,
              styleName: 'AFDP Bullet',
            },
            content: [
              {
                type: 'text',
                marks: [],
                text: 'Your text here previous',
              },
            ],
          },
        ],
      }),
      selection: { from: 2, to: 4 },
    };

    const schema2 = new Schema({
      nodes: {
        doc: {
          attrs: {
            layout: { default: null },
            padding: { default: null },
            width: { default: null },
            counterFlags: { default: null },
            capcoMode: { default: 0 },
          },
          content: 'paragraph+',
        },
        paragraph: {
          attrs: {
            align: { default: 'left' },
            color: { default: null },
            id: { default: null },
            indent: { default: null },
            lineSpacing: { default: null },
            paddingBottom: { default: null },
            paddingTop: { default: null },
            capco: { default: null },
            styleName: { default: 'AFDP Bullet' },
          },
          content: 'text*',
          marks: '',
        },
        hard_break: {
          inline: true,
          group: 'inline',
          selectable: false,
          parseDOM: [{ tag: 'br' }],
          toDOM() {
            return ['br'];
          },
        },
        text: {
          marks: 'mark-font-size mark-font-type',
        },
      },
      marks: {
        'mark-font-size': {
          attrs: {
            pt: { default: 11 },
            overridden: { default: false },
          },
        },
        'mark-font-type': {
          attrs: {
            name: { default: 'Arial' },
            overridden: { default: false },
          },
        },
      },
    });

    const nextstate = {
      schema: schema2,
      doc: schema2.nodeFromJSON({
        type: 'doc',
        attrs: {
          layout: null,
          padding: null,
          width: null,
          counterFlags: null,
          capcoMode: 0,
        },
        content: [
          {
            type: 'paragraph',
            attrs: {
              align: 'left',
              color: null,
              id: null,
              indent: null,
              lineSpacing: null,
              paddingBottom: null,
              paddingTop: null,
              capco: null,
              styleName: 'AFDP Bullet',
            },
            content: [
              {
                type: 'text',
                marks: [],
                text: 'N',
              },
            ],
          },
          {
            type: 'paragraph',
            attrs: {
              align: 'left',
              color: null,
              id: null,
              indent: null,
              lineSpacing: null,
              paddingBottom: null,
              paddingTop: null,
              capco: null,
              styleName: 'AFDP Bullet',
            },
            content: [
              {
                type: 'text',
                marks: [],
                text: 'N',
              },
            ],
          },
          {
            type: 'paragraph',
            attrs: {
              align: 'left',
              color: null,
              id: null,
              indent: null,
              lineSpacing: null,
              paddingBottom: null,
              paddingTop: null,
              capco: null,
              styleName: 'AFDP Bullet',
            },
            content: [
              {
                type: 'text',
                marks: [],
                text: 'N',
              },
            ],
          },
        ],
      }),
      selection: { from: 4, to: 8 },
    };

    const schema3 = new Schema({
      nodes: {
        doc: {
          attrs: {
            layout: { default: null },
            padding: { default: null },
            width: { default: null },
            counterFlags: { default: null },
            capcoMode: { default: 0 },
          },
          content: 'paragraph+',
        },
        paragraph: {
          attrs: {
            align: { default: 'left' },
            color: { default: null },
            id: { default: null },
            indent: { default: null },
            lineSpacing: { default: null },
            paddingBottom: { default: null },
            paddingTop: { default: null },
            capco: { default: null },
            styleName: { default: 'AFDP Bullet' },
          },
          content: 'text*',
          marks: '',
        },
        text: {
          marks: 'mark-font-size mark-font-type',
        },
      },
      marks: {
        'mark-font-size': {
          attrs: {
            pt: { default: 11 },
            overridden: { default: false },
          },
        },
        'mark-font-type': {
          attrs: {
            name: { default: 'Arial' },
            overridden: { default: false },
          },
        },
      },
    });
    const mockState = {
      schema: schema3,
      doc: schema3.nodeFromJSON({
        type: 'doc',
        attrs: {
          layout: null,
          padding: null,
          width: null,
          counterFlags: null,
          capcoMode: 0,
        },
        content: [
          {
            type: 'paragraph',
            attrs: {
              align: 'left',
              color: null,
              id: null,
              indent: null,
              lineSpacing: null,
              paddingBottom: null,
              paddingTop: null,
              capco: null,
              styleName: 'AFDP Bullet',
            },
            content: [
              {
                type: 'text',
                marks: [],
                text: 'Your text here',
              },
            ],
          },
        ],
      }),
    };
    const editorContainer = document.createElement('div');
    document.body.appendChild(editorContainer);

    // Create an editor view with the EditorState and the HTML element
    const mockview = {
      state: mockState,
      input: { lastKeyCode: 13 },
    };

    const schematr = new Schema({
      nodes: {
        doc: {
          content: 'paragraph+',
        },
        paragraph: {
          content: 'text*',
          attrs: {
            align: { default: 'left' },
            color: { default: null },
            id: { default: null },
            indent: { default: null },
            lineSpacing: { default: null },
            paddingBottom: { default: null },
            paddingTop: { default: null },
            capco: { default: null },
            styleName: { default: 'AFDP Bullet' },
          },
          parseDOM: [{ tag: 'p' }],
          toDOM() {
            return ['p', 0];
          },
        },
        text: {
          marks: 'mark-font-size mark-font-type',
          parseDOM: [{ tag: 'span' }],
          toDOM() {
            return ['span', 0];
          },
        },
      },
      marks: {
        'mark-font-size': {
          attrs: {
            pt: { default: 11 },
            overridden: { default: false },
          },
          parseDOM: [
            {
              style: 'font-size',
              getAttrs(value) {
                return { pt: parseInt(value as string), overridden: false };
              },
            },
          ],
          toDOM(mark) {
            return ['span', { style: `font-size: ${mark.attrs.pt}px` }, 0];
          },
        },
        'mark-font-type': {
          attrs: {
            name: { default: 'Arial' },
            overridden: { default: false },
          },
          parseDOM: [
            {
              style: 'font-family',
              getAttrs(value) {
                return { name: value, overridden: false };
              },
            },
          ],
          toDOM(mark) {
            return ['span', { style: `font-family: ${mark.attrs.name}` }, 0];
          },
        },
      },
    });
    const transaction1 = new Transaction(schematr as unknown as Node);

    const json = {
      doc: {
        type: 'doc',
        attrs: {
          layout: null,
          padding: null,
          width: null,
          counterFlags: null,
          capcoMode: 0,
        },
        content: [
          {
            type: 'paragraph',
            attrs: {
              align: 'left',
              color: null,
              id: null,
              indent: null,
              lineSpacing: null,
              paddingBottom: null,
              paddingTop: null,
              capco: null,
              styleName: 'AFDP Bullet',
            },
            content: [
              {
                type: 'text',
                marks: [
                  {
                    type: 'mark-font-size',
                    attrs: {
                      pt: 11,
                      overridden: false,
                    },
                  },
                  {
                    type: 'mark-font-type',
                    attrs: {
                      name: 'Arial',
                      overridden: false,
                    },
                  },
                ],
                text: 'gdsdfgfhfgsh',
              },
            ],
          },
          {
            type: 'paragraph',
            attrs: {
              align: 'left',
              color: null,
              id: null,
              indent: null,
              lineSpacing: null,
              paddingBottom: null,
              paddingTop: null,
              capco: 'TBD',
              styleName: 'AFDP Bullet',
            },
          },
        ],
      },
      steps: [],
      docs: [],
      mapping: {
        maps: [],
        from: 0,
        to: 0,
      },
      curSelectionFor: 0,
      updated: 0,
      meta: {},
      time: 1685513344299,
      curSelection: {
        type: 'text',
        anchor: 15,
        head: 15,
      },
      storedMarks: null,
    };

    transaction1.doc = schematr.nodeFromJSON(json.doc);
    transaction1.addStoredMark = () => {
      return {} as unknown as Transaction;
    };
    transaction1.storedMarks = json.storedMarks;
    transaction1.setNodeMarkup = () => {
      return transaction1;
    };

    expect(
      applyStyleForNextParagraph(
        prevstate as unknown as ApplyNextState,
        nextstate as unknown as ApplyNextState,
        transaction1,
        mockview as unknown as ApplyNextView
      )
    ).toBeDefined();
    const nextstate1 = {
      schema: schema2,
      doc: schema2.nodeFromJSON({
        type: 'doc',
        attrs: {
          layout: null,
          padding: null,
          width: null,
          counterFlags: null,
          capcoMode: 0,
        },
        content: [
          {
            type: 'paragraph',
            attrs: {
              align: 'left',
              color: null,
              id: null,
              indent: null,
              lineSpacing: null,
              paddingBottom: null,
              paddingTop: null,
              capco: null,
              styleName: 'AFDP Bullet',
            },
            content: [],
          },
          {
            type: 'paragraph',
            attrs: {
              align: 'left',
              color: null,
              id: null,
              indent: null,
              lineSpacing: null,
              paddingBottom: null,
              paddingTop: null,
              capco: null,
              styleName: 'AFDP Bullet',
            },
            content: [],
          },
          {
            type: 'paragraph',
            attrs: {
              align: 'left',
              color: null,
              id: null,
              indent: null,
              lineSpacing: null,
              paddingBottom: null,
              paddingTop: null,
              capco: null,
              styleName: 'AFDP Bullet',
            },
            content: [],
          },
        ],
      }),
      selection: { from: 2, to: 8 },
    };
    const prevstate1 = {
      schema: schema1,
      doc: schema1.nodeFromJSON({
        type: 'doc',
        attrs: {
          layout: null,
          padding: null,
          width: null,
          counterFlags: null,
          capcoMode: 0,
        },
        content: [
          {
            type: 'paragraph',
            attrs: {
              align: 'left',
              color: null,
              id: null,
              indent: null,
              lineSpacing: null,
              paddingBottom: null,
              paddingTop: null,
              capco: null,
              styleName: 'AFDP Bullet',
            },
            content: [
              {
                type: 'text',
                marks: [],
                text: 'Your text here previous',
              },
            ],
          },
        ],
      }),
      selection: { from: 1, to: 4 },
    };
    expect(
      applyStyleForNextParagraph(
        prevstate1 as unknown as ApplyNextState,
        nextstate1 as unknown as ApplyNextState,
        transaction1,
        mockview as unknown as ApplyNextView
      )
    ).toBeDefined();
    vi.spyOn(CustStyl, 'getCustomStyleByName').mockReturnValue({
      styles: {
        indent: '10',
        align: 'left',
        lineHeight: '',
        nextLineStyleName: '',
      },
      styleName: '',
    });
    // When no next-paragraph context applies, the incoming tr is
    // propagated unchanged (it used to be dropped via a null return).
    expect(
      applyStyleForNextParagraph(
        prevstate1 as unknown as ApplyNextState,
        nextstate1 as unknown as ApplyNextState,
        transaction1,
        mockview as unknown as ApplyNextView
      )
    ).toBe(transaction1);
    expect(
      applyStyleForNextParagraph(
        prevstate1 as unknown as ApplyNextState,
        nextstate1 as unknown as ApplyNextState,
        null,
        mockview as unknown as ApplyNextView
      )
    ).toBeNull();
    expect(
      applyStyleForNextParagraph(
        prevstate1 as unknown as ApplyNextState,
        nextstate1 as unknown as ApplyNextState,
        null,
        null
      )
    ).toBeNull();
    expect(
      applyStyleForNextParagraph({}, {}, {} as unknown as ApplyNextTr, {
        input: { lastKeyCode: 10 },
      })
    ).toBeDefined();
    const spymhod = vi.spyOn(ccommand, 'getStyleLevel').mockReturnValue(2);
    vi.spyOn(CustStyl, 'getCustomStyleByLevel').mockReturnValue({
      styles: {
        indent: '10',
        align: 'left',
        lineHeight: '',
        nextLineStyleName: 'Normal',
      },
    } as unknown as null);

    spymhod.mockClear();
  });
  it('should handle applyStyleForNextParagraph (case 2)', () => {
    vi.spyOn(CustStyl, 'getCustomStyleByName').mockReturnValue({
      styles: {
        indent: '10',
        align: 'left',
        lineHeight: '',
        nextLineStyleName: 'Normal',
      },
      styleName: '',
    });
    const schema1 = new Schema({
      nodes: {
        doc: {
          attrs: {
            layout: { default: null },
            padding: { default: null },
            width: { default: null },
            counterFlags: { default: null },
            capcoMode: { default: 0 },
          },
          content: 'paragraph+',
        },
        paragraph: {
          attrs: {
            align: { default: 'left' },
            color: { default: null },
            id: { default: null },
            indent: { default: null },
            lineSpacing: { default: null },
            paddingBottom: { default: null },
            paddingTop: { default: null },
            capco: { default: null },
            styleName: { default: 'AFDP Bullet' },
          },
          content: 'text*',
          marks: '',
        },
        text: {
          marks: 'mark-font-size mark-font-type',
        },
      },
      marks: {
        'mark-font-size': {
          attrs: {
            pt: { default: 11 },
            overridden: { default: false },
          },
        },
        'mark-font-type': {
          attrs: {
            name: { default: 'Arial' },
            overridden: { default: false },
          },
        },
      },
    });
    const prevstate = {
      schema: schema1,
      doc: schema1.nodeFromJSON({
        type: 'doc',
        attrs: {
          layout: null,
          padding: null,
          width: null,
          counterFlags: null,
          capcoMode: 0,
        },
        content: [
          {
            type: 'paragraph',
            attrs: {
              align: 'left',
              color: null,
              id: null,
              indent: null,
              lineSpacing: null,
              paddingBottom: null,
              paddingTop: null,
              capco: null,
              styleName: 'AFDP Bullet',
            },
            content: [
              {
                type: 'text',
                marks: [],
                text: 'Your text here previous',
              },
            ],
          },
        ],
      }),
      selection: { from: 2, to: 4 },
    };

    const schema2 = new Schema({
      nodes: {
        doc: {
          attrs: {
            layout: { default: null },
            padding: { default: null },
            width: { default: null },
            counterFlags: { default: null },
            capcoMode: { default: 0 },
          },
          content: 'paragraph+',
        },
        paragraph: {
          attrs: {
            align: { default: 'left' },
            color: { default: null },
            id: { default: null },
            indent: { default: null },
            lineSpacing: { default: null },
            paddingBottom: { default: null },
            paddingTop: { default: null },
            capco: { default: null },
            styleName: { default: 'AFDP Bullet' },
          },
          content: 'text*',
          marks: '',
        },
        hard_break: {
          inline: true,
          group: 'inline',
          selectable: false,
          parseDOM: [{ tag: 'br' }],
          toDOM() {
            return ['br'];
          },
        },
        text: {
          marks: 'mark-font-size mark-font-type',
        },
      },
      marks: {
        'mark-font-size': {
          attrs: {
            pt: { default: 11 },
            overridden: { default: false },
          },
        },
        'mark-font-type': {
          attrs: {
            name: { default: 'Arial' },
            overridden: { default: false },
          },
        },
      },
    });

    const nextstate = {
      schema: schema2,
      doc: schema2.nodeFromJSON({
        type: 'doc',
        attrs: {
          layout: null,
          padding: null,
          width: null,
          counterFlags: null,
          capcoMode: 0,
        },
        content: [
          {
            type: 'paragraph',
            attrs: {
              align: 'left',
              color: null,
              id: null,
              indent: null,
              lineSpacing: null,
              paddingBottom: null,
              paddingTop: null,
              capco: null,
              styleName: 'AFDP Bullet',
            },
            content: [
              {
                type: 'text',
                marks: [],
                text: 'N',
              },
            ],
          },
          {
            type: 'paragraph',
            attrs: {
              align: 'left',
              color: null,
              id: null,
              indent: null,
              lineSpacing: null,
              paddingBottom: null,
              paddingTop: null,
              capco: null,
              styleName: 'AFDP Bullet',
            },
            content: [
              {
                type: 'text',
                marks: [],
                text: 'N',
              },
            ],
          },
          {
            type: 'paragraph',
            attrs: {
              align: 'left',
              color: null,
              id: null,
              indent: null,
              lineSpacing: null,
              paddingBottom: null,
              paddingTop: null,
              capco: null,
              styleName: 'AFDP Bullet',
            },
            content: [
              {
                type: 'text',
                marks: [],
                text: 'N',
              },
            ],
          },
        ],
      }),
      selection: {
        $from: {
          start: () => {
            return 1;
          },
        },
        $to: {
          end: () => {
            return 2;
          },
        },
        from: 4,
        to: 8,
      },
    };

    const schema3 = new Schema({
      nodes: {
        doc: {
          attrs: {
            layout: { default: null },
            padding: { default: null },
            width: { default: null },
            counterFlags: { default: null },
            capcoMode: { default: 0 },
          },
          content: 'paragraph+',
        },
        paragraph: {
          attrs: {
            align: { default: 'left' },
            color: { default: null },
            id: { default: null },
            indent: { default: null },
            lineSpacing: { default: null },
            paddingBottom: { default: null },
            paddingTop: { default: null },
            capco: { default: null },
            styleName: { default: 'AFDP Bullet' },
          },
          content: 'text*',
          marks: '',
        },
        text: {
          marks: 'mark-font-size mark-font-type',
        },
      },
      marks: {
        'mark-font-size': {
          attrs: {
            pt: { default: 11 },
            overridden: { default: false },
          },
        },
        'mark-font-type': {
          attrs: {
            name: { default: 'Arial' },
            overridden: { default: false },
          },
        },
      },
    });
    const mockState = {
      schema: schema3,
      doc: schema3.nodeFromJSON({
        type: 'doc',
        attrs: {
          layout: null,
          padding: null,
          width: null,
          counterFlags: null,
          capcoMode: 0,
        },
        content: [
          {
            type: 'paragraph',
            attrs: {
              align: 'left',
              color: null,
              id: null,
              indent: null,
              lineSpacing: null,
              paddingBottom: null,
              paddingTop: null,
              capco: null,
              styleName: 'AFDP Bullet',
            },
            content: [
              {
                type: 'text',
                marks: [],
                text: 'Your text here',
              },
            ],
          },
        ],
      }),
    };
    const editorContainer = document.createElement('div');
    document.body.appendChild(editorContainer);

    // Create an editor view with the EditorState and the HTML element
    const mockview = {
      state: mockState,
      input: { lastKeyCode: 13 },
    };

    const schematr = new Schema({
      nodes: {
        doc: {
          content: 'paragraph+',
        },
        paragraph: {
          content: 'text*',
          attrs: {
            align: { default: 'left' },
            color: { default: null },
            id: { default: null },
            indent: { default: null },
            lineSpacing: { default: null },
            paddingBottom: { default: null },
            paddingTop: { default: null },
            capco: { default: null },
            styleName: { default: 'AFDP Bullet' },
          },
          parseDOM: [{ tag: 'p' }],
          toDOM() {
            return ['p', 0];
          },
        },
        text: {
          marks: 'mark-font-size mark-font-type',
          parseDOM: [{ tag: 'span' }],
          toDOM() {
            return ['span', 0];
          },
        },
      },
      marks: {
        'mark-font-size': {
          attrs: {
            pt: { default: 11 },
            overridden: { default: false },
          },
          parseDOM: [
            {
              style: 'font-size',
              getAttrs(value) {
                return { pt: parseInt(value as string), overridden: false };
              },
            },
          ],
          toDOM(mark) {
            return ['span', { style: `font-size: ${mark.attrs.pt}px` }, 0];
          },
        },
        'mark-font-type': {
          attrs: {
            name: { default: 'Arial' },
            overridden: { default: false },
          },
          parseDOM: [
            {
              style: 'font-family',
              getAttrs(value) {
                return { name: value, overridden: false };
              },
            },
          ],
          toDOM(mark) {
            return ['span', { style: `font-family: ${mark.attrs.name}` }, 0];
          },
        },
      },
    });
    const transaction1 = new Transaction(schematr as unknown as Node);

    const json = {
      doc: {
        type: 'doc',
        attrs: {
          layout: null,
          padding: null,
          width: null,
          counterFlags: null,
          capcoMode: 0,
        },
        content: [
          {
            type: 'paragraph',
            attrs: {
              align: 'left',
              color: null,
              id: null,
              indent: null,
              lineSpacing: null,
              paddingBottom: null,
              paddingTop: null,
              capco: null,
              styleName: 'AFDP Bullet',
            },
            content: [
              {
                type: 'text',
                marks: [
                  {
                    type: 'mark-font-size',
                    attrs: {
                      pt: 11,
                      overridden: false,
                    },
                  },
                  {
                    type: 'mark-font-type',
                    attrs: {
                      name: 'Arial',
                      overridden: false,
                    },
                  },
                ],
                text: 'gdsdfgfhfgsh',
              },
            ],
          },
          {
            type: 'paragraph',
            attrs: {
              align: 'left',
              color: null,
              id: null,
              indent: null,
              lineSpacing: null,
              paddingBottom: null,
              paddingTop: null,
              capco: 'TBD',
              styleName: 'AFDP Bullet',
            },
          },
        ],
      },
      steps: [],
      docs: [],
      mapping: {
        maps: [],
        from: 0,
        to: 0,
      },
      curSelectionFor: 0,
      updated: 0,
      meta: {},
      time: 1685513344299,
      curSelection: {
        type: 'text',
        anchor: 15,
        head: 15,
      },
      storedMarks: null,
    };

    transaction1.doc = schematr.nodeFromJSON(json.doc);
    transaction1.addStoredMark = () => {
      return {} as unknown as Transaction;
    };
    transaction1.storedMarks = json.storedMarks;
    transaction1.setNodeMarkup = () => {
      return transaction1;
    };

    expect(
      applyStyleForNextParagraph(
        prevstate as unknown as ApplyNextState,
        nextstate as unknown as ApplyNextState,
        transaction1,
        mockview as unknown as ApplyNextView
      )
    ).toBeDefined();
    const nextstate1 = {
      schema: schema2,
      doc: schema2.nodeFromJSON({
        type: 'doc',
        attrs: {
          layout: null,
          padding: null,
          width: null,
          counterFlags: null,
          capcoMode: 0,
        },
        content: [
          {
            type: 'paragraph',
            attrs: {
              align: 'left',
              color: null,
              id: null,
              indent: null,
              lineSpacing: null,
              paddingBottom: null,
              paddingTop: null,
              capco: null,
              styleName: 'AFDP Bullet',
            },
            content: [],
          },
          {
            type: 'paragraph',
            attrs: {
              align: 'left',
              color: null,
              id: null,
              indent: null,
              lineSpacing: null,
              paddingBottom: null,
              paddingTop: null,
              capco: null,
              styleName: 'AFDP Bullet',
            },
            content: [],
          },
          {
            type: 'paragraph',
            attrs: {
              align: 'left',
              color: null,
              id: null,
              indent: null,
              lineSpacing: null,
              paddingBottom: null,
              paddingTop: null,
              capco: null,
              styleName: 'AFDP Bullet',
            },
            content: [],
          },
        ],
      }),
      selection: { from: 2, to: 8 },
    };
    const prevstate1 = {
      schema: schema1,
      doc: schema1.nodeFromJSON({
        type: 'doc',
        attrs: {
          layout: null,
          padding: null,
          width: null,
          counterFlags: null,
          capcoMode: 0,
        },
        content: [
          {
            type: 'paragraph',
            attrs: {
              align: 'left',
              color: null,
              id: null,
              indent: null,
              lineSpacing: null,
              paddingBottom: null,
              paddingTop: null,
              capco: null,
              styleName: 'AFDP Bullet',
            },
            content: [
              {
                type: 'text',
                marks: [],
                text: 'Your text here previous',
              },
            ],
          },
        ],
      }),
      selection: { from: 1, to: 4 },
    };
    expect(
      applyStyleForNextParagraph(
        prevstate1 as unknown as ApplyNextState,
        nextstate1 as unknown as ApplyNextState,
        transaction1,
        mockview as unknown as ApplyNextView
      )
    ).toBeDefined();
    vi.spyOn(CustStyl, 'getCustomStyleByName').mockReturnValue({
      styles: {
        indent: '10',
        align: 'left',
        lineHeight: '',
        nextLineStyleName: '',
      },
      styleName: '',
    });
    // When no next-paragraph context applies, the incoming tr is
    // propagated unchanged (it used to be dropped via a null return).
    expect(
      applyStyleForNextParagraph(
        prevstate1 as unknown as ApplyNextState,
        nextstate1 as unknown as ApplyNextState,
        transaction1,
        mockview as unknown as ApplyNextView
      )
    ).toBe(transaction1);
    expect(
      applyStyleForNextParagraph(
        prevstate1 as unknown as ApplyNextState,
        nextstate1 as unknown as ApplyNextState,
        null,
        mockview as unknown as ApplyNextView
      )
    ).toBeNull();
    expect(
      applyStyleForNextParagraph(
        prevstate1 as unknown as ApplyNextState,
        nextstate1 as unknown as ApplyNextState,
        null,
        null
      )
    ).toBeNull();
    expect(
      applyStyleForNextParagraph({}, {}, {} as unknown as ApplyNextTr, {
        input: { lastKeyCode: 10 },
      })
    ).toBeDefined();
    const spymhod = vi.spyOn(ccommand, 'getStyleLevel').mockReturnValue(2);
    vi.spyOn(CustStyl, 'getCustomStyleByLevel').mockReturnValue({
      styles: {
        indent: '10',
        align: 'left',
        lineHeight: '',
        nextLineStyleName: 'Normal',
      },
    } as unknown as null);

    spymhod.mockClear();
  });
});

describe('onInitAppendTransaction', () => {
  it('returns no transaction when initial state has no transaction', () => {
    expect(
      onInitAppendTransaction({ loaded: false }, {} as unknown as InitTr, {})
    ).toBeNull();
  });
  it('handles the initial style normalization pass', () => {
    const linkmark = new Mark();
    const mockschema = new Schema({
      nodes: {
        doc: {
          content: 'paragraph+',
        },
        paragraph: {
          content: 'text*',
          attrs: {
            styleName: { default: 'test' },
          },
          toDOM() {
            return ['p', 0];
          },
        },
        heading: {
          attrs: { level: { default: 1 }, styleName: { default: '' } },
          content: 'inline*',
          marks: '',
          toDOM(node) {
            return [
              'h' + node.attrs.level,
              { 'data-style-name': node.attrs.styleName },
              0,
            ];
          },
        },
        text: {
          group: 'inline',
        },
      },
      marks: {
        link: linkmark,
      },
    });

    const mockdoc = mockschema.nodeFromJSON({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          attrs: { level: 1, styleName: null },
          content: [
            {
              type: 'text',
              text: 'H',
            },
            {
              type: 'text',
              text: 't',
            },
            {
              type: 'text',
              text: 't',
            },
          ],
          marks: [{ type: 'link', attrs: { ['overridden']: true } }],
        },
      ],
    });
    mockdoc.resolve = () => {
      return {
        min: () => {
          return null;
        },
        max: () => {
          return {};
        },
      } as unknown as ResolvedPos;
    };
    const setSelection = () => {
      return asTr({
        curSelection: { $anchor: { pos: 1 }, $head: { pos: 3 } },
        doc: mockdoc,
        setNodeMarkup: () => asTr({}),
        setSelection: asSetSelection(setSelection),
      });
    };
    expect(
      onInitAppendTransaction(
        { loaded: true, firstTime: false },
        {
          setNodeMarkup: () => new Transaction(mockdoc),
          setSelection: setSelection as Transaction['setSelection'],
          curSelection: { $anchor: { pos: 1 }, $head: { pos: 3 } },
          doc: mockdoc,
          selection: {
            $from: {
              start: () => {
                return 1;
              },
            },
            $to: {
              end: () => {
                return 2;
              },
            },
          },
        } as unknown as InitTr,
        {
          tr: {
            setSelection: setSelection as Transaction['setSelection'],
            doc: mockdoc,
            selection: {
              $from: {
                start: () => {
                  return 1;
                },
              },
              $to: {
                end: () => {
                  return 2;
                },
              },
            },
          },
          schema: mockSchema,
        } as unknown
      )
    ).toBeDefined();
  });
});

describe('onUpdateAppendTransaction (group 2)', () => {
  it('should handle onUpdateAppendTransaction when slice1 is null', () => {
    const linkmark = new Mark();

    const mockschema = new Schema({
      nodes: {
        doc: {
          content: 'paragraph+',
        },
        paragraph: {
          content: 'text*',
          attrs: {
            styleName: { default: 'test' },
          },
          toDOM() {
            return ['p', 0];
          },
        },
        heading: {
          attrs: { level: { default: 1 }, styleName: { default: '' } },
          content: 'inline*',
          marks: '',
          toDOM(node) {
            return [
              'h' + node.attrs.level,
              { 'data-style-name': node.attrs.styleName },
              0,
            ];
          },
        },
        text: {
          group: 'inline',
        },
      },
      marks: {
        link: linkmark,
      },
    });
    const mockdoc = mockschema.nodeFromJSON({
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 1, styleName: 'Normal' },
          content: [
            {
              type: 'text',
              text: 'Hello, ProseMirror!',
            },
          ],
          marks: [{ type: 'link', attrs: { ['overridden']: true } }],
        },
      ],
    });
    expect(
      onUpdateAppendTransaction(
        { firstTime: false },
        { doc: mockdoc } as unknown as UpdateTr,
        {
          selection: {
            $cursor: { pos: 0 },
            $from: {
              before: () => {
                return 0;
              },
            },
            $to: {
              after: () => {
                return 1;
              },
              end: () => {
                return 1;
              },
              nodeSize: 1,
            },
          },
          tr: {
            doc: {
              nodeAt: () => {
                return {};
              },
            },
            scrollIntoView: () => {
              return {};
            },
          },
          doc: mockdoc,
        } as unknown as EditorState,
        {
          selection: {
            $from: {
              before: () => {
                return 0;
              },
            },
            $to: {
              after: () => {
                return 1;
              },
              end: () => {
                return 1;
              },
            },
          },
          tr: {
            doc: {
              nodeAt: () => {
                return { key: 'tr' };
              },
            },
          },
          doc: mockdoc,
        } as unknown as EditorState,
        null,
        [] as Transaction[],
        null
      )
    ).toBeDefined();
  });
  it('should handle onUpdateAppendTransaction when slice1 is null (case 2)', () => {
    const linkmark = new Mark();

    const mockschema = new Schema({
      nodes: {
        doc: {
          content: 'paragraph+',
        },
        paragraph: {
          content: 'text*',
          attrs: {
            styleName: { default: 'test' },
          },
          toDOM() {
            return ['p', 0];
          },
        },
        heading: {
          attrs: { level: { default: 1 }, styleName: { default: '' } },
          content: 'inline*',
          marks: '',
          toDOM(node) {
            return [
              'h' + node.attrs.level,
              { 'data-style-name': node.attrs.styleName },
              0,
            ];
          },
        },
        text: {
          group: 'inline',
        },
      },
      marks: {
        link: linkmark,
      },
    });

    const mockdoc = mockschema.nodeFromJSON({
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 1, styleName: 'Normal' },
          content: [
            {
              type: 'text',
              text: 'Hello, ProseMirror!',
            },
          ],
          marks: [{ type: 'link', attrs: { ['overridden']: true } }],
        },
      ],
    });
    expect(
      onUpdateAppendTransaction(
        { firstTime: false },
        {
          doc: mockdoc,
          selection: {
            $from: {
              start: () => {
                return 1;
              },
              end: () => {
                return 1;
              },
            },
            $to: {
              end: () => {
                return 1;
              },
            },
          },
        } as unknown as UpdateTr,
        {
          selection: {
            $cursor: { pos: 0 },
            $from: {
              before: () => {
                return 0;
              },
              $start: () => {
                return 1;
              },
            },
            $to: {
              after: () => {
                return 1;
              },
              end: () => {
                return 1;
              },
              nodeSize: 1,
            },
          },
          tr: {
            doc: {
              nodeAt: () => {
                return {};
              },
            },
            scrollIntoView: () => {
              return {};
            },
            selection: {
              $from: {
                start: () => {
                  return 1;
                },
              },
              $to: {
                after: () => {
                  return 1;
                },
                end: () => {
                  return 2;
                },
                nodeSize: 1,
              },
            },
          },
          doc: mockdoc,
        } as unknown as EditorState,
        {
          selection: {
            $from: {
              before: () => {
                return 0;
              },
            },
            $to: {
              after: () => {
                return 1;
              },
              end: () => {
                return 2;
              },
              nodeSize: 1,
            },
          },
          tr: {
            doc: {
              nodeAt: () => {
                return { key: 'tr' };
              },
            },
          },
          doc: mockdoc,
        } as unknown as EditorState,
        { input: { lastKeyCode: 13 } },
        [] as Transaction[],
        null
      )
    ).toBeDefined();
  });
  it('should handle onUpdateAppendTransaction when slice1 is null (case 3)', () => {
    const linkmark = new Mark();

    const mockschema = new Schema({
      nodes: {
        doc: {
          content: 'paragraph+',
        },
        paragraph: {
          content: 'text*',
          attrs: {
            styleName: { default: 'test' },
          },
          toDOM() {
            return ['p', 0];
          },
        },
        heading: {
          attrs: { level: { default: 1 }, styleName: { default: '' } },
          content: 'inline*',
          marks: '',
          toDOM(node) {
            return [
              'h' + node.attrs.level,
              { 'data-style-name': node.attrs.styleName },
              0,
            ];
          },
        },
        text: {
          group: 'inline',
        },
      },
      marks: {
        link: linkmark,
      },
    });

    const mockdoc = mockschema.nodeFromJSON({
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 1, styleName: 'Normal' },
          content: [
            {
              type: 'text',
              text: 'Hello, ProseMirror!',
            },
          ],
          marks: [{ type: 'link', attrs: { ['overridden']: true } }],
        },
      ],
    });
    expect(
      onUpdateAppendTransaction(
        { firstTime: false },
        {
          doc: mockdoc,
          selection: {
            $from: {
              start: () => {
                return 1;
              },
              end: () => {
                return 1;
              },
            },
            $to: {
              after: () => {
                return 1;
              },
              end: () => {
                return 1;
              },
            },
          },
        } as unknown as UpdateTr,
        {
          selection: {
            $cursor: { pos: 0 },
            $from: {
              before: () => {
                return 0;
              },
              $start: () => {
                return 1;
              },
            },
            $to: {
              after: () => {
                return 1;
              },
              end: () => {
                return 1;
              },
              nodeSize: 1,
            },
          },
          tr: {
            doc: {
              nodeAt: () => {
                return {};
              },
            },
            scrollIntoView: () => {
              return {};
            },
            selection: {
              $from: {
                start: () => {
                  return 1;
                },
                end: () => {
                  return 2;
                },
              },
              $to: {
                after: () => {
                  return 1;
                },
                end: () => {
                  return 1;
                },
                nodeSize: 1,
              },
            },
          },
          doc: mockdoc,
        } as unknown as EditorState,
        {
          selection: {
            $from: {
              before: () => {
                return 0;
              },
            },
            $to: {
              after: () => {
                return 1;
              },
              end: () => {
                return 1;
              },
              nodeSize: 1,
            },
          },
          tr: {
            doc: {
              nodeAt: () => {
                return { key: 'tr' };
              },
            },
          },
          doc: mockdoc,
        } as unknown as EditorState,
        { input: { lastKeyCode: 13 } },
        [] as Transaction[],
        null
      )
    ).toBeDefined();
  });
  it('should handle onUpdateAppendTransaction when BACKSPACEKEYCODE === csview.input.lastKeyCode', () => {
    const linkmark = new Mark();

    const mockschema = new Schema({
      nodes: {
        doc: {
          content: 'paragraph+',
        },
        paragraph: {
          content: 'text*',
          attrs: {
            styleName: { default: 'test' },
          },
          toDOM() {
            return ['p', 0];
          },
        },
        heading: {
          attrs: { level: { default: 1 }, styleName: { default: '' } },
          content: 'inline*',
          marks: '',
          toDOM(node) {
            return [
              'h' + node.attrs.level,
              { 'data-style-name': node.attrs.styleName },
              0,
            ];
          },
        },
        text: {
          group: 'inline',
        },
      },
      marks: {
        link: linkmark,
      },
    });

    const mockdoc = mockschema.nodeFromJSON({
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 1, styleName: 'Normal' },
          content: [
            {
              type: 'text',
              text: 'Hello, ProseMirror!',
            },
          ],
          marks: [{ type: 'link', attrs: { ['overridden']: true } }],
        },
      ],
    });
    expect(
      onUpdateAppendTransaction(
        { firstTime: false },
        {
          doc: mockdoc,
          selection: {
            $from: {
              $start: () => {
                return 1;
              },
              end: () => {
                return 1;
              },
            },
            $to: {
              after: () => {
                return 1;
              },
              end: () => {
                return 1;
              },
            },
          },
          curSelection: { $head: 1 },
        } as unknown as UpdateTr,
        {
          selection: {
            $cursor: { pos: 0 },
            $from: {
              before: () => {
                return 0;
              },
              $start: () => {
                return 1;
              },
            },
            $to: {
              after: () => {
                return 1;
              },
              end: () => {
                return 1;
              },
              nodeSize: 1,
            },
            from: 0,
          },
          tr: {
            doc: {
              nodeAt: () => {
                return {};
              },
            },
            scrollIntoView: () => {
              return {};
            },
            selection: {
              $from: {
                start: () => {
                  return 1;
                },
                end: () => {
                  return 2;
                },
              },
            },
          },
          doc: mockdoc,
        } as unknown as EditorState,
        {
          selection: {
            $from: {
              before: () => {
                return 0;
              },
            },
            $to: {
              after: () => {
                return 1;
              },
              end: () => {
                return 1;
              },
              nodeSize: 1,
            },
            from: 0,
          },
          tr: {
            doc: {
              nodeAt: () => {
                return { key: 'tr' };
              },
            },
          },
          doc: mockdoc,
        } as unknown as EditorState,
        { input: { lastKeyCode: 8 } },
        [] as Transaction[],
        null
      )
    ).toBeDefined();
  });
});

describe('applyStyleForPreviousEmptyParagraph', () => {
  it('should handle applyStyleForPreviousEmptyParagraph', () => {
    const linkmark = new Mark();
    const mockschema = new Schema({
      nodes: {
        doc: {
          content: 'paragraph+',
        },
        paragraph: {
          content: 'text*',
          attrs: {
            styleName: { default: 'test' },
          },
          toDOM() {
            return ['p', 0];
          },
        },
        heading: {
          attrs: { level: { default: 1 }, styleName: { default: '' } },
          content: 'inline*',
          marks: '',
          toDOM(node) {
            return [
              'h' + node.attrs.level,
              { 'data-style-name': node.attrs.styleName },
              0,
            ];
          },
        },
        text: {
          group: 'inline',
        },
      },
      marks: {
        link: linkmark,
      },
    });
    const mockdoc = mockschema.nodeFromJSON({
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 1, styleName: 'Normal' },
          content: [
            {
              type: 'text',
              text: 'Hello, ProseMirror!',
            },
          ],
          marks: [{ type: 'link', attrs: { ['overridden']: true } }],
        },
      ],
    });
    const setSelection = () => {
      return asTr({
        curSelection: { $anchor: { pos: 1 }, $head: { pos: 3 } },
        doc: mockdoc,
        setNodeMarkup: () => ({}),
        setSelection: asSetSelection(setSelection),
      });
    };
    const tr = {
      setSelection: asSetSelection(setSelection),
      doc: mockdoc,
      selection: {
        $from: {
          parentOffset: 0,
          end: () => {
            return 0;
          },
        },
        $anchor: { pos: 1 },
        $head: {
          before: () => {
            return 2;
          },
        },
      },
    } as unknown as Transaction;
    expect(
      applyStyleForPreviousEmptyParagraph(
        {
          schema: mockschema,
          doc: {
            resolve: () => {
              return {
                nodeBefore: { nodeSize: 1, attrs: { styleName: 'Normal' } },
              } as unknown as ResolvedPos;
            },
          } as unknown as Node,
        },
        tr
      )
    ).toBeDefined();
  });
});
describe('applyStyleForEmptyParagraph', () => {
  it('should handle applyStyleForEmptyParagraph', () => {
    expect(
      applyStyleForEmptyParagraph({ tr: {} as unknown as Transaction }, null)
    ).toStrictEqual({});
  });
});
describe('isDocChanged', () => {
  it('should handle isDocChanged', () => {
    expect(
      isDocChanged([{ docChanged: true } as unknown as Transaction])
    ).toBeTruthy();
  });
});

describe('applyStyleForNextParagraph', () => {
  it.each([
    ['Table', false],
    ['EIC Table', true],
  ])(
    'continues the stored table style after Enter in a %s',
    (_label, isEicTable) => {
      const previousParagraph = {
        type: { name: 'paragraph' },
        isBlock: true,
        attrs: { styleName: 'Table body' },
      };
      const nextParagraph = {
        type: { name: 'paragraph' },
        isBlock: true,
        attrs: { styleName: 'Normal' },
        content: { size: 0 },
        descendants: vi.fn(),
      };
      const cell = {
        type: { name: 'tableCell' },
        isBlock: true,
        child: vi.fn(() => previousParagraph),
      };
      const row = { type: { name: 'tableRow' }, isBlock: true };
      const table = {
        type: { name: 'table' },
        isBlock: true,
        attrs: { tableStyleName: 'Table body' },
      };
      const docNode = { type: { name: 'doc' }, isBlock: true };
      const ancestors = isEicTable
        ? [
            docNode,
            { type: { name: 'enhanced_table_figure' }, isBlock: true },
            { type: { name: 'enhanced_table_figure_body' }, isBlock: true },
            table,
            row,
            cell,
            nextParagraph,
          ]
        : [docNode, table, row, cell, nextParagraph];
      const paragraphDepth = ancestors.length - 1;
      const cellDepth = paragraphDepth - 1;
      const mockFrom = {
        depth: paragraphDepth,
        node(depth: number) {
          return ancestors[depth < 0 ? paragraphDepth + depth : depth];
        },
        index(depth: number) {
          return depth === cellDepth ? 1 : 0;
        },
      };
      const setNodeMarkup = vi.fn();
      const transaction = {
        setNodeMarkup,
      };
      setNodeMarkup.mockReturnValue(transaction);
      const styleSpy = vi
        .spyOn(CustStyl, 'getCustomStyleByName')
        .mockReturnValue({
          styleName: 'Table body',
          styles: {
            align: 'center',
            nextLineStyleName: 'Normal',
          },
        });

      const previousState = {
        selection: asSelection({ from: 5 }),
      };
      const nextState = {
        doc: asNode({ nodeAt: () => nextParagraph }),
        selection: asSelection({ $from: mockFrom, from: 7 }),
        schema: {} as Schema,
      };

      applyStyleForNextParagraph(
        previousState,
        nextState,
        transaction as unknown as ApplyNextTr,
        { input: { lastKeyCode: 13 } }
      );

      expect(setNodeMarkup).toHaveBeenCalledWith(
        6,
        undefined,
        expect.objectContaining({ styleName: 'Table body' })
      );

      styleSpy.mockRestore();
    }
  );

  it('should handle applyStyleForNextParagraph (case 3)', () => {
    const paragraph1 = {
      type: { name: 'paragraph' },
      isBlock: true,
      child() {},
      childCount: 0,
      attrs: {
        styleName: 'Bold',
        id: 'para-1',
      },
    };

    const paragraph2 = {
      type: { name: 'paragraph' },
      isBlock: true,
      child() {},
      childCount: 0,
      attrs: {
        styleName: 'Bold',
        id: 'para-1',
      },
    };

    const doc = {
      type: { name: 'doc' },
      isBlock: true,
      child(j) {
        return j === 0 ? paragraph1 : paragraph2;
      },
      childCount: 2,
    };

    const mockFrom = {
      depth: 2,
      node(depth) {
        if (depth === 0) return doc;
        if (depth === 1) return paragraph2;
        if (depth === 2) return { type: { name: 'text' }, isBlock: false };
        return null;
      },

      index(depth) {
        if (depth === 0) return 1;
        if (depth === 1) return 0;
        return 0;
      },

      start() {
        return 0;
      },
    };
    const prevstate = {
      doc: {
        nodeAt: () => {
          return {
            type: { name: 'paragraph' },
            isBlock: true,
            child() {},
            childCount: 0,
            attrs: {
              styleName: 'Bold',
              id: 'para-1',
            },
          };
        },
      },
      selection: { $from: mockFrom, from: 1 },
    };
    const nextstate = {
      doc: {
        nodeAt: () => {
          return {
            type: { name: 'paragraph' },
            isBlock: true,
            child() {},
            childCount: 0,
            attrs: {
              styleName: 'Bold',
              id: 'para-1',
            },
          };
        },
      },
      selection: { $from: mockFrom, from: 3 },
    };
    const view = { input: { lastKeyCode: 13 } };
    const tr = {};
    expect(
      applyStyleForNextParagraph(
        prevstate as unknown as ApplyNextState,
        nextstate as unknown as ApplyNextState,
        tr as ApplyNextTr,
        view as unknown as ApplyNextView
      )
    ).toBeDefined();
  });
  it('should handle applyStyleForNextParagraph (case 4)', () => {
    const paragraph1 = {
      type: { name: 'header' },
      isBlock: true,
      child() {
        return {
          type: { name: 'paragraph' },
          isBlock: true,
          child() {},
          childCount: 0,
          attrs: {
            styleName: 'Bold',
            id: 'para-1',
          },
        };
      },
      childCount: 2,
      attrs: {
        styleName: 'Bold',
        id: 'para-1',
      },
    };

    const paragraph2 = {
      type: { name: 'header' },
      isBlock: true,
      child() {
        return {
          type: { name: 'paragraph' },
          isBlock: true,
          child() {},
          childCount: 0,
          attrs: {
            styleName: 'Bold',
            id: 'para-1',
          },
        };
      },
      childCount: 2,
      attrs: {
        styleName: 'Bold',
        id: 'para-1',
      },
    };

    const doc = {
      type: { name: 'doc' },
      isBlock: true,
      child(j) {
        return j === 0 ? paragraph1 : paragraph2;
      },
      childCount: 2,
    };

    const mockFrom = {
      depth: 2,
      node(depth) {
        if (depth === 0) return doc;
        if (depth === 1) return paragraph2;
        if (depth === 2) return { type: { name: 'text' }, isBlock: false };
        return null;
      },

      index(depth) {
        if (depth === 0) return 1;
        if (depth === 1) return 0;
        return 0;
      },

      start() {
        return 0;
      },
    };
    const prevstate = {
      doc: {
        nodeAt: () => {
          return {
            type: { name: 'paragraph' },
            isBlock: true,
            child() {},
            childCount: 0,
            attrs: {
              styleName: 'Bold',
              id: 'para-1',
            },
          };
        },
      },
      selection: { $from: mockFrom, from: 1 },
    };
    const nextstate = {
      doc: {
        nodeAt: () => {
          return {
            type: { name: 'paragraph' },
            isBlock: true,
            child() {},
            childCount: 0,
            attrs: {
              styleName: 'Bold',
              id: 'para-1',
            },
          };
        },
      },
      selection: { $from: mockFrom, from: 3 },
    };
    const view = { input: { lastKeyCode: 13 } };
    const tr = {};
    expect(
      applyStyleForNextParagraph(
        prevstate as unknown as ApplyNextState,
        nextstate as unknown as ApplyNextState,
        tr as ApplyNextTr,
        view as unknown as ApplyNextView
      )
    ).toBeDefined();
  });
});
