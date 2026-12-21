/**
 * @license MIT
 * @copyright Copyright 2025 Modus Operandi Inc. All Rights Reserved.
 */

import { EditorState } from '@tiptap/pm/state';
import { EditorView } from '@tiptap/pm/view';
import { schema } from 'prosemirror-test-builder';
import { CitationPlugin, createCitationMarkElement } from './CitationPlugin';
import { CITATION_MARK, CITATION_MARK_CLASS } from './Constants';
import { CitationMarkSpec } from './CitationMarkSpec';
import { CitationRuntime } from './CitationRuntime';
import { pluginKey } from './Types';
import { Schema } from '@tiptap/pm/model';

/**
 * Builds a schema with the citation mark appended — mirrors the mark
 * contribution {@link CitationMark} makes through the extension path.
 */
function effectiveSchema(base: Schema): Schema {
  return new Schema({
    nodes: base.spec.nodes,
    marks: base.spec.marks.addToEnd(CITATION_MARK, CitationMarkSpec),
  });
}

vi.mock('../../commands', () =>
  mockModule(async () => ({
    ...(await vi.importActual('../../commands')),
  }))
);

const citation = {
  overallDocumentCapco: 'TBD',
  author: 'Jerry Rodgers',
  authorTitle: 'Author',
  referenceId: '8900098',
  publishedDate: '2022-07-22',
  publishedDateTitle: 'Published',
  icod: '2022-07-22',
  documentTitleCapco: 'TBD',
  documentTitle: 'Second document title',
  dateAccessed: '2022-07-21',
  hyperLink: 'www.google.com',
  citationObjectRefId: '',
  description: 'test description',
  descriptionCAPCO: 'N/A',
  extractedInfoCAPCO: 'TBD',
  overallCitationCAPCO: 'TBD',
  pageTitle: '',
  mode: 0,
  isCitationObject: false,
};

describe('Citation Plugin', () => {
  it('should add the citation mark to the effective schema', () => {
    const effSchema = effectiveSchema(schema);
    expect(effSchema.marks[CITATION_MARK]).toBeDefined();
    expect(effSchema.marks[CITATION_MARK].spec).toBe(CitationMarkSpec);
    expect(effSchema.nodes.citationnote).toBeUndefined();
  });

  it('should init plugin state with options and loaded flag', () => {
    const plugin = new CitationPlugin({ showFootercitation: true });
    const state = EditorState.create({ schema, plugins: [plugin] });
    const pluginState = pluginKey.getState(state);
    expect(pluginState?.loaded).toBe(true);
    expect(pluginState?.showFootercitation).toBe(true);
  });

  it('should keep loaded flag across apply', () => {
    const plugin = new CitationPlugin();
    let state = EditorState.create({ schema, plugins: [plugin] });
    state = state.apply(state.tr.insertText('x', 1, 1));
    expect(pluginKey.getState(state)?.loaded).toBe(true);
  });

  it('should return keymap, overlapping-mark, and numbering auxiliary plugins', () => {
    const plugin = new CitationPlugin();
    const plugins = plugin.auxiliaryPlugins();
    // keymap plugin + overlapping mark plugin + numbering plugin
    expect(plugins.length).toBe(3);
  });

  it('should create a CitationFooterView when showFootercitation is set', () => {
    const plugin = new CitationPlugin({ showFootercitation: true });
    const state = EditorState.create({ schema, plugins: [plugin] });
    const dom = document.createElement('div');
    document.body.appendChild(dom);
    const view = new EditorView({ mount: dom }, { state });
    const pluginView: { destroy?: () => void; dom?: unknown } | undefined =
      plugin.spec.view?.(view);
    expect(pluginView).toBeDefined();
    expect(pluginView?.dom).toBeDefined();
    pluginView?.destroy?.();
  });

  it('should not create a footer view when showFootercitation is unset', () => {
    const plugin = new CitationPlugin();
    const state = EditorState.create({ schema, plugins: [plugin] });
    const dom = document.createElement('div');
    document.body.appendChild(dom);
    const view = new EditorView({ mount: dom }, { state });
    const pluginView = plugin.spec.view?.(view);
    expect(pluginView).toEqual({});
  });

  it('should transform pasted HTML converting <citation> to a citation mark span', () => {
    const plugin = new CitationPlugin();
    const transform = (
      plugin.spec.props as Record<string, (h: string) => string>
    )?.transformPastedHTML;
    const html =
      '<html><body><p>text <citation referenceid="8900098">cited</citation></p></body></html>';
    const result = transform?.call({}, html);
    expect(result).toContain(`data-citation`);
    expect(result).toContain(CITATION_MARK_CLASS);
    expect(result).toContain('8900098');
    expect(result).not.toContain('<citation');
  });

  it('should return html unchanged when no <citation> elements exist', () => {
    const plugin = new CitationPlugin();
    const transform = (
      plugin.spec.props as Record<string, (h: string) => string>
    )?.transformPastedHTML;
    const html = '<html><body><p>plain</p></body></html>';
    expect(transform?.call({}, html)).toContain('plain');
  });

  it('should createCitationMarkElement with entry id and referenceId', () => {
    const element = document.createElement('citation');
    element.setAttribute('referenceid', '8900098');
    element.textContent = 'cited';
    const markEl = createCitationMarkElement(element);
    expect(markEl.getAttribute('data-citation')).toBe('');
    const entries = JSON.parse(markEl.getAttribute('data-entries') ?? '[]');
    expect(entries.length).toBe(1);
    expect(entries[0].id).toBeTruthy();
    expect(entries[0].referenceId).toBe('8900098');
    expect(markEl.textContent).toBe('cited');
  });

  it('should use citationobjectrefid as entry id when present', () => {
    const element = document.createElement('citation');
    element.setAttribute('citationobjectrefid', 'obj-1');
    const markEl = createCitationMarkElement(element);
    const entries = JSON.parse(markEl.getAttribute('data-entries') ?? '[]');
    expect(entries[0].id).toBe('obj-1');
  });

  it('should get Citation runtime length', () => {
    const runtime = new CitationRuntime();
    expect(runtime.citations.length).toBe(0);
  });

  it('citation runtime url path', () => {
    const runtime = new CitationRuntime('http://localhost:3000');
    expect(runtime.buildRouteForCitation('citations', '1')).toBe(
      'http://localhost:3000/citations/1'
    );
  });

  it('should call execute through static createCitation', () => {
    const state = EditorState.create({ schema: effectiveSchema(schema) });
    const dom = document.createElement('div');
    document.body.appendChild(dom);
    const view = new EditorView({ mount: dom }, { state });
    expect(
      CitationPlugin.createCitation(state, () => undefined, view)
    ).toBeDefined();
    expect(citation.referenceId).toBe('8900098');
  });
});

describe('CitationMarkSpec', () => {
  it('should serialize and parse entries through the mark spec', () => {
    const effSchema = effectiveSchema(schema);
    const markType = effSchema.marks[CITATION_MARK];
    const entry = { id: 'e1', referenceId: 'ref-1' };
    const mark = markType.create({ entries: [entry] });

    const json = mark.toJSON() as { attrs: { entries: unknown[] } };
    expect(json.attrs.entries).toEqual([entry]);

    const restored = markType.create(json.attrs);
    expect(restored.attrs.entries).toEqual([entry]);
  });
});
