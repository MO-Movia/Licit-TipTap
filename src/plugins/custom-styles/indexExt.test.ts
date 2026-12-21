/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {
  applyStyleForEmptyParagraph,
  applyStyleForNextParagraph,
  CustomstylePlugin,
  applyNormalIfNoStyle,
  onUpdateAppendTransaction,
  onInitAppendTransaction,
  isDocChanged,
  resetTheDefaultStyleNameToNone,
  setNodeAttrs,
} from './index';
import * as customStyle from './customStyle';
import * as command from './CustomStyleCommand';
import { RESERVED_STYLE_NONE } from './CustomStyleNodeSpec';
import { EditorState, TextSelection } from '@tiptap/pm/state';
import { Schema } from '@tiptap/pm/model';

describe('index branch coverage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('onInitAppendTransaction performs the initial normalization pass', () => {
    const ref = { loaded: false };
    const tr = {} as unknown as import('@tiptap/pm/state').Transaction;
    const nextState = {
      tr: {} as unknown as import('@tiptap/pm/state').Transaction,
    };

    expect(onInitAppendTransaction(ref, tr, nextState)).toBeNull();
    expect(ref.loaded).toBe(true);

    vi.spyOn(command, 'applyLatestStyle').mockReturnValue({
      updated: true,
    } as never);
    const state = {
      tr: {
        doc: {
          content: { size: 10 },
          nodesBetween(
            _from: number,
            _to: number,
            cb: (node: unknown, pos: number) => boolean | void
          ) {
            cb(
              {
                content: { size: 3 },
                type: { name: 'paragraph' },
                attrs: {},
                nodeSize: 5,
              },
              1
            );
          },
        },
      },
    };

    const result = onInitAppendTransaction(ref, tr, state as never);
    expect(result).toBeDefined();
    expect(ref.loaded).toBe(true);
  });

  it('applyStyleForEmptyParagraph applies latest style for eligible node', () => {
    const tr = {} as unknown as import('@tiptap/pm/state').Transaction;
    const node = {
      attrs: { styleName: 'MyStyle' },
      content: { content: [{ marks: [] }] },
    };

    const nextState = {
      selection: {
        $from: { depth: 1, before: () => 2 },
        $to: { end: () => 5 },
      },
      tr: { doc: { nodeAt: () => node } },
    };

    vi.spyOn(customStyle, 'getCustomStyleByName').mockReturnValue({
      styles: {},
    } as never);
    const applyLatestStyleSpy = vi
      .spyOn(command, 'applyLatestStyle')
      .mockReturnValue({ changed: true } as never);

    const result = applyStyleForEmptyParagraph(nextState as never, tr);
    expect(applyLatestStyleSpy).toHaveBeenCalled();
    expect(result).toEqual({ changed: true });
  });

  it('applyStyleForEmptyParagraph skips style apply for list style', () => {
    const tr = {};
    const node = {
      attrs: { styleName: 'ListStyle' },
      content: { content: [{ marks: [] }] },
    };
    const nextState = {
      selection: {
        $from: { depth: 1, before: () => 2 },
        $to: { end: () => 5 },
      },
      tr: { doc: { nodeAt: () => node } },
    };

    vi.spyOn(customStyle, 'getCustomStyleByName').mockReturnValue({
      styles: { isList: true },
    } as never);
    const applyLatestStyleSpy = vi.spyOn(command, 'applyLatestStyle');

    const result = applyStyleForEmptyParagraph(nextState as never, tr as never);
    expect(result).toBe(tr);
    expect(applyLatestStyleSpy).not.toHaveBeenCalled();
  });

  it('applyStyleForEmptyParagraph skips an EIC image paragraph', () => {
    const tr = {} as unknown as import('@tiptap/pm/state').Transaction;
    const nextState = {
      selection: {
        $from: {
          depth: 3,
          node: (depth: number) =>
            depth === 2
              ? { type: { name: 'enhanced_table_figure_body' } }
              : {
                  type: { name: 'paragraph' },
                  childCount: 1,
                  firstChild: { type: { name: 'image' } },
                },
        },
      },
    };
    const applyLatestStyleSpy = vi.spyOn(command, 'applyLatestStyle');

    const result = applyStyleForEmptyParagraph(nextState as never, tr);

    expect(result).toBe(tr);
    expect(applyLatestStyleSpy).not.toHaveBeenCalled();
  });

  it('applyStyleForEmptyParagraph still styles EIC text paragraphs', () => {
    const tr = {} as unknown as import('@tiptap/pm/state').Transaction;
    const paragraph = {
      type: { name: 'paragraph' },
      childCount: 1,
      firstChild: { type: { name: 'text' } },
    };
    const styleNode = {
      attrs: { styleName: 'MyStyle' },
      content: { content: [{ marks: [] }] },
    };
    const nextState = {
      selection: {
        $from: {
          before: () => 2,
          depth: 3,
          node: (depth: number) =>
            depth === 2
              ? { type: { name: 'enhanced_table_figure_body' } }
              : paragraph,
          parent: paragraph,
        },
        $to: { end: () => 5 },
      },
      tr: { doc: { nodeAt: () => styleNode } },
    };
    vi.spyOn(customStyle, 'getCustomStyleByName').mockReturnValue({
      styles: {},
    } as never);
    const applyLatestStyleSpy = vi
      .spyOn(command, 'applyLatestStyle')
      .mockReturnValue({ changed: true } as never);

    const result = applyStyleForEmptyParagraph(nextState as never, tr);

    expect(applyLatestStyleSpy).toHaveBeenCalled();
    expect(result).toEqual({ changed: true });
  });

  it('applyStyleForNextParagraph returns the input tr when not a new paragraph', () => {
    const prevState = { selection: { from: 10 } };
    const nextState = {
      selection: {
        from: 25,
        $from: {},
      },
    };
    const view = { input: { lastKeyCode: 13 } };
    const tr = {} as never;

    // The prior null return discarded steps the earlier helpers had
    // already recorded — the incoming tr is propagated unchanged now.
    const result = applyStyleForNextParagraph(
      prevState as never,
      nextState as never,
      tr,
      view
    );
    expect(result).toBe(tr);
  });

  it('applyStyleForNextParagraph returns null when not a new paragraph and no tr was given', () => {
    const prevState = { selection: { from: 10 } };
    const nextState = {
      selection: {
        from: 25,
        $from: {},
      },
    };
    const view = { input: { lastKeyCode: 13 } };

    const result = applyStyleForNextParagraph(
      prevState as never,
      nextState as never,
      null,
      view
    );
    expect(result).toBeNull();
  });

  it('applyStyleForNextParagraph applies nextLineStyle and marks for paragraph', () => {
    const tr = {
      setNodeMarkup: vi.fn().mockReturnThis(),
      addStoredMark: vi.fn().mockReturnThis(),
    };
    const prevParagraph = {
      type: { name: 'paragraph' },
      attrs: { styleName: 'Heading1', indent: 1, align: 'left' },
    };
    const listNode = { isText: false, attrs: { indent: 3 } };
    const nextNode = {
      type: { name: 'paragraph' },
      content: { size: 0 },
      descendants: (cb: (node: { type: { name: string } }) => unknown) => {
        cb({ type: { name: 'text' } });
      },
    };

    const $from = {
      depth: 1,
      node: (depth) => {
        if (depth === 0) {
          return {
            child: () => prevParagraph,
            childCount: 1,
          };
        }
        if (depth === -1) {
          return { type: { name: 'paragraph' } };
        }
        return { type: { name: 'doc' } };
      },
      index: () => 1,
      start: () => 2,
    };

    const prevState = {
      selection: { from: 1 },
      doc: { nodeAt: () => listNode },
    };
    const nextState = {
      schema: {},
      selection: { from: 3, $from },
      doc: { nodeAt: () => nextNode },
    };
    const view = { input: { lastKeyCode: 13 } };

    vi.spyOn(customStyle, 'getCustomStyleByName').mockReturnValue({
      styleName: 'Heading1',
      styles: { nextLineStyleName: 'Default', isList: true, lineHeight: '1.5' },
    });
    const result = applyStyleForNextParagraph(
      prevState as never,
      nextState as never,
      tr as never,
      view
    );

    expect(result).toBe(tr);
    expect(tr.setNodeMarkup).toHaveBeenCalled();
  });

  it('isDocChanged returns false when no transactions changed document', () => {
    expect(
      isDocChanged([
        {
          docChanged: false,
        } as unknown as import('@tiptap/pm/state').Transaction,
        {
          docChanged: false,
        } as unknown as import('@tiptap/pm/state').Transaction,
      ])
    ).toBe(false);
  });

  it('RESERVED_STYLE_NONE constant is available for branch-dependent defaults', () => {
    expect(typeof RESERVED_STYLE_NONE).toBe('string');
  });

  it('onUpdateAppendTransaction ignores stale view key when no key is pending', () => {
    const schema = new Schema({
      nodes: {
        doc: { content: 'paragraph+' },
        paragraph: {
          content: 'text*',
          attrs: { styleName: { default: RESERVED_STYLE_NONE } },
          toDOM() {
            return ['p', 0];
          },
        },
        text: { group: 'inline' },
      },
    });
    const state = EditorState.create({
      schema,
      doc: schema.node('doc', null, [
        schema.node('paragraph', { styleName: 'Normal' }, [schema.text('A')]),
      ]),
    });
    const prevState = {
      selection: {
        get from() {
          throw new Error('stale Backspace should not be consumed');
        },
      },
    };

    vi.spyOn(customStyle, 'getCustomStyleByName').mockReturnValue(undefined);
    vi.spyOn(command, 'applyLatestStyle').mockImplementation(
      (_styleName, _state, tr) => tr
    );

    expect(() =>
      onUpdateAppendTransaction(
        { firstTime: false, currentKey: null },
        state.tr,
        state,
        prevState as never,
        { input: { lastKeyCode: 8 } },
        [],
        null
      )
    ).not.toThrow();
  });

  it('onUpdateAppendTransaction reapplies paragraph style when Delete joins the next paragraph', () => {
    const schema = new Schema({
      nodes: {
        doc: { content: 'paragraph+' },
        paragraph: {
          content: 'inline*',
          attrs: { styleName: { default: RESERVED_STYLE_NONE } },
          toDOM() {
            return ['p', 0];
          },
        },
        text: { group: 'inline' },
      },
      marks: {
        strong: {
          toDOM() {
            return ['strong', 0];
          },
        },
      },
    });
    const strong = schema.marks.strong.create();
    const prevDoc = schema.node('doc', null, [
      schema.node('paragraph', { styleName: 'Style 1' }, [
        schema.text('A', [strong]),
      ]),
      schema.node('paragraph', { styleName: RESERVED_STYLE_NONE }, [
        schema.text('B'),
      ]),
    ]);
    const nextDoc = schema.node('doc', null, [
      schema.node('paragraph', { styleName: 'Style 1' }, [
        schema.text('A', [strong]),
        schema.text('B'),
      ]),
    ]);
    const prevState = EditorState.create({
      schema,
      doc: prevDoc,
      selection: TextSelection.create(prevDoc, 2),
    });
    const nextState = EditorState.create({
      schema,
      doc: nextDoc,
      selection: TextSelection.create(nextDoc, 2),
    });

    vi.spyOn(customStyle, 'getCustomStyleByName').mockReturnValue(undefined);
    const applyLatestStyleSpy = vi
      .spyOn(command, 'applyLatestStyle')
      .mockImplementation((_styleName, _state, tr) => tr);

    onUpdateAppendTransaction(
      { firstTime: false, currentKey: 'Delete' },
      nextState.tr,
      nextState,
      prevState,
      { input: { lastKeyCode: 46 } },
      [],
      null
    );

    expect(applyLatestStyleSpy).toHaveBeenCalledTimes(1);
    expect(applyLatestStyleSpy).toHaveBeenCalledWith(
      'Style 1',
      nextState,
      expect.anything(),
      expect.objectContaining({
        node: nextDoc.firstChild,
        startPos: 0,
        endPos: nextDoc.firstChild.nodeSize - 1,
      })
    );
  });

  it('onUpdateAppendTransaction does not reapply paragraph style for Delete inside text', () => {
    const schema = new Schema({
      nodes: {
        doc: { content: 'paragraph+' },
        paragraph: {
          content: 'inline*',
          attrs: { styleName: { default: RESERVED_STYLE_NONE } },
          toDOM() {
            return ['p', 0];
          },
        },
        text: { group: 'inline' },
      },
      marks: {
        strong: {
          toDOM() {
            return ['strong', 0];
          },
        },
      },
    });
    const strong = schema.marks.strong.create();
    const prevDoc = schema.node('doc', null, [
      schema.node('paragraph', { styleName: 'Style 1' }, [
        schema.text('AB', [strong]),
      ]),
    ]);
    const nextDoc = schema.node('doc', null, [
      schema.node('paragraph', { styleName: 'Style 1' }, [
        schema.text('A', [strong]),
      ]),
    ]);
    const prevState = EditorState.create({
      schema,
      doc: prevDoc,
      selection: TextSelection.create(prevDoc, 2),
    });
    const nextState = EditorState.create({
      schema,
      doc: nextDoc,
      selection: TextSelection.create(nextDoc, 2),
    });

    vi.spyOn(customStyle, 'getCustomStyleByName').mockReturnValue(undefined);
    const applyLatestStyleSpy = vi
      .spyOn(command, 'applyLatestStyle')
      .mockImplementation((_styleName, _state, tr) => tr);

    onUpdateAppendTransaction(
      { firstTime: false, currentKey: 'Delete' },
      nextState.tr,
      nextState,
      prevState,
      { input: { lastKeyCode: 46 } },
      [],
      null
    );

    expect(applyLatestStyleSpy).not.toHaveBeenCalled();
  });

  it('CustomstylePlugin view and DOM props handle default branches', () => {
    const plugin = new CustomstylePlugin({});
    const view = {
      state: {},
      input: {},
    };

    const pluginView = plugin.spec.view?.(view as never);
    expect(
      pluginView?.update(view as never, {} as EditorState)
    ).toBeUndefined();
    expect(pluginView?.destroy()).toBeUndefined();
    expect(customStyle.getHidenumberingFlag()).toBe(false);

    expect(
      plugin.props.handlePaste?.call(
        plugin,
        view,
        {},
        { content: { content: [{}] } }
      )
    ).toBe(false);
    expect(
      plugin.props.handleDOMEvents?.keydown?.call(plugin, view, {})
    ).toBeUndefined();
  });

  it('CustomstylePlugin appendTransaction initializes and skips unchanged docs', () => {
    const plugin = new CustomstylePlugin({ hideNumbering: true });
    const doc = {
      attrs: { counterFlags: {} },
      descendants: vi.fn(),
      content: { size: 10 },
      nodesBetween: vi.fn(
        (
          _from: number,
          _to: number,
          cb: (node: unknown, pos: number) => boolean | void
        ) => {
          cb(
            {
              content: { size: 3 },
              type: { name: 'paragraph' },
              attrs: {},
              nodeSize: 5,
            },
            1
          );
        }
      ),
    };
    const tr = {
      doc,
      docChanged: false,
      getMeta: vi.fn(),
      setMeta: vi.fn(),
    };
    const nextState = { tr, doc };

    expect(
      plugin.spec.appendTransaction?.([], {} as never, nextState as never)
    ).toBeDefined();

    vi.spyOn(command, 'applyLatestStyle').mockReturnValue({
      changed: true,
    } as never);
    const result = plugin.spec.appendTransaction?.(
      [],
      {} as never,
      nextState as never
    );
    expect(result).toBeDefined();

    expect(
      plugin.spec.appendTransaction?.(
        [{ docChanged: false } as never],
        nextState as never,
        nextState as never
      )
    ).toBeNull();
  });

  it('resetTheDefaultStyleNameToNone normalizes only Default', () => {
    expect(resetTheDefaultStyleNameToNone('Default')).toBe(RESERVED_STYLE_NONE);
    expect(resetTheDefaultStyleNameToNone('Heading')).toBe('Heading');
  });

  it('setNodeAttrs applies next-line style name without copying style values', () => {
    vi.spyOn(customStyle, 'getCustomStyleByName').mockReturnValue({
      styles: {
        indent: 4,
        align: 'center',
        lineHeight: '150%',
      },
    } as never);

    const result = setNodeAttrs('Heading', {
      innerLink: 'link',
      styleName: 'Old',
    });

    expect(result).toMatchObject({
      styleName: 'Heading',
      innerLink: null,
    });
    // `indent`/`align`/`lineSpacing` are plain per-paragraph override attrs
    // resolved at render time — they are no longer copied from the style.
    expect(result.indent).toBeUndefined();
    expect(result.align).toBeUndefined();
    expect(result.lineSpacing).toBeUndefined();
  });

  it('setNodeAttrs resets attrs when next-line style is None', () => {
    vi.spyOn(customStyle, 'getCustomStyleByName').mockReturnValue(undefined);

    expect(setNodeAttrs(RESERVED_STYLE_NONE, { align: 'right' })).toMatchObject(
      {
        styleName: RESERVED_STYLE_NONE,
        indent: null,
        lineSpacing: null,
        align: 'left',
      }
    );
    expect(setNodeAttrs('', { styleName: 'Keep' })).toEqual({
      styleName: 'Keep',
    });
  });

  it('applyNormalIfNoStyle applies paragraph styles to eligible descendants', () => {
    const schema = new Schema({
      nodes: {
        doc: { content: 'paragraph+' },
        paragraph: {
          content: 'text*',
          attrs: { styleName: { default: null } },
          toDOM: () => ['p', 0],
        },
        text: { group: 'inline' },
      },
    });
    const doc = schema.node('doc', null, [
      schema.node('paragraph', { styleName: null }, [schema.text('abc')]),
    ]);
    const state = EditorState.create({ doc, schema });
    const applyLatestStyleSpy = vi
      .spyOn(command, 'applyLatestStyle')
      .mockImplementation((_styleName, _state, tr) => tr);

    const result = applyNormalIfNoStyle(state, null, doc);

    expect(result).toBeDefined();
    expect(applyLatestStyleSpy).toHaveBeenCalledWith(
      RESERVED_STYLE_NONE,
      state,
      expect.anything(),
      expect.objectContaining({
        node: doc.firstChild,
        opt: undefined,
        startPos: 0,
      }),
      null
    );
  });
});
