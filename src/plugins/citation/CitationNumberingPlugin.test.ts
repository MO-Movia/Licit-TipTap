/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { EditorState, Plugin } from '@tiptap/pm/state';
import { DecorationSet, EditorView } from '@tiptap/pm/view';
import { Schema } from '@tiptap/pm/model';
import { schema as baseSchema } from 'prosemirror-test-builder';
import {
  buildCitationNumberDecorations,
  buildCitationNumbersWidget,
  citationNumberingPluginKey,
  collectCitationEntryIds,
  createCitationNumberingPlugin,
  getCitationEntryRanges,
} from './CitationNumberingPlugin';
import {
  CitationMarkSpec,
  CitationEntry,
  citationMarkOptions,
} from './CitationMarkSpec';
import { CITATION_MARK, CITATION_NUMBER_CLASS } from './Constants';
import {
  createOverlappingMarkPlugin,
  findMergeableMarks,
  getOverlappingMarkPluginKey,
} from '../overlapping-marks';
import { registerCitation } from './CitationRegistry';

const mockOpenCitationSubMenu = vi.fn((_req?: unknown) => ({
  close: vi.fn(),
}));
const mockPromptCitation = vi.fn((_req?: unknown) =>
  Promise.resolve(undefined)
);

vi.mock('../../licit/uiHost', () =>
  mockModule(() => ({
    getUiHost: () => ({
      openCitationSubMenu: mockOpenCitationSubMenu,
      promptCitation: mockPromptCitation,
    }),
  }))
);

const testSchema = new Schema({
  nodes: baseSchema.spec.nodes,
  marks: baseSchema.spec.marks.addToEnd(CITATION_MARK, CitationMarkSpec),
});

function markOf(entries: CitationEntry[]) {
  return testSchema.marks[CITATION_MARK].create({ entries });
}

function buildDoc() {
  return testSchema.node('doc', null, [
    testSchema.node('paragraph', null, [
      testSchema.text('start '),
      testSchema.text('cited one', [markOf([{ id: 'e1', referenceId: 'r1' }])]),
    ]),
    testSchema.node('paragraph', null, [
      testSchema.text('more '),
      testSchema.text('cited two', [
        markOf([
          { id: 'e1', referenceId: 'r1' },
          { id: 'e2', referenceId: 'r2' },
        ]),
      ]),
      testSchema.text(' tail'),
    ]),
    testSchema.node('paragraph', null, [testSchema.text('uncited')]),
  ]);
}

function createState(plugins?: Plugin[]) {
  return EditorState.create({
    schema: testSchema,
    doc: buildDoc(),
    plugins: plugins ?? [createCitationNumberingPlugin()],
  });
}

describe('CitationNumberingPlugin', () => {
  it('should collect unique citation entry ids from a textblock', () => {
    const doc = buildDoc();
    const paraWithTwo = doc.child(1);
    expect(collectCitationEntryIds(paraWithTwo)).toEqual(['e1', 'e2']);
    expect(collectCitationEntryIds(doc.child(2))).toEqual([]);
  });

  it('should build the numbers widget DOM', () => {
    const numbering = new Map([
      ['e1', 1],
      ['e2', 2],
    ]);
    const el = buildCitationNumbersWidget(['e1', 'e2'], numbering);
    const nums = el.querySelectorAll(`.${CITATION_NUMBER_CLASS}`);
    expect(nums.length).toBe(2);
    expect(nums[0].textContent).toBe('[1]');
    expect(nums[1].textContent).toBe('[2]');
    expect(nums[0].getAttribute('data-entry-id')).toBe('e1');
  });

  it('should number entries by first occurrence in doc order', () => {
    const doc = buildDoc();
    const { numbering, decorations } = buildCitationNumberDecorations(doc);
    expect(numbering.get('e1')).toBe(1);
    expect(numbering.get('e2')).toBe(2);
    // one widget per textblock containing entries (2 paragraphs)
    expect(decorations.find().length).toBe(2);
  });

  it('should init plugin state with numbering decorations', () => {
    const state = createState();
    const pluginState = citationNumberingPluginKey.getState(state);
    expect(pluginState?.numbering.get('e1')).toBe(1);
    expect(pluginState?.decorations.find().length).toBe(2);
  });

  it('should index entries by id for hover/click lookups', () => {
    const state = createState();
    const pluginState = citationNumberingPluginKey.getState(state);
    // The entries index is built once per docChanged — findEntry no
    // longer has to rescan the document on every hover/click.
    expect(pluginState?.entries.get('e1')).toMatchObject({
      id: 'e1',
      referenceId: 'r1',
    });
    expect(pluginState?.entries.get('e2')).toMatchObject({
      id: 'e2',
      referenceId: 'r2',
    });
    expect(pluginState?.entries.has('missing')).toBe(false);
  });

  it('should refresh the entries index when the doc changes', () => {
    let state = createState();
    const citedTo = findMergeableMarks<CitationEntry>(
      state.doc,
      CITATION_MARK
    )[0];
    state = state.apply(state.tr.delete(citedTo.from, citedTo.to));
    const pluginState = citationNumberingPluginKey.getState(state);
    // e1 still exists in the second paragraph.
    expect(pluginState?.entries.has('e1')).toBe(true);
    expect(pluginState?.entries.has('e2')).toBe(true);
  });

  it('should rebuild decorations when the doc changes', () => {
    let state = createState();
    // Remove all text in the first paragraph's marked range.
    const citedTo = findMergeableMarks<CitationEntry>(
      state.doc,
      CITATION_MARK
    )[0];
    state = state.apply(state.tr.delete(citedTo.from, citedTo.to));
    const pluginState = citationNumberingPluginKey.getState(state);
    // e1 still exists in the second paragraph; only one widget remains.
    expect(pluginState?.decorations.find().length).toBe(1);
    expect(pluginState?.numbering.get('e1')).toBe(1);
    expect(pluginState?.numbering.get('e2')).toBe(2);
  });

  it('should keep decorations for non-doc transactions', () => {
    let state = createState();
    const before = citationNumberingPluginKey.getState(state);
    state = state.apply(state.tr.setMeta('noop', true));
    expect(citationNumberingPluginKey.getState(state)).toBe(before);
  });

  it('should report the ranges carrying an entry id', () => {
    const doc = buildDoc();
    const ranges = getCitationEntryRanges(doc, 'e1');
    expect(ranges.length).toBe(2);
    expect(ranges[0].from).toBeLessThan(ranges[1].from);
    expect(getCitationEntryRanges(doc, 'missing')).toEqual([]);
  });

  it('should provide decorations through the props hook', () => {
    const plugin = createCitationNumberingPlugin();
    const state = createState([plugin]);
    const decos = (
      plugin.spec.props?.decorations as (s: EditorState) => DecorationSet
    )?.call?.(plugin, state);
    expect(decos?.find().length).toBe(2);
  });

  describe('DOM interactions', () => {
    function createView() {
      const plugin = createCitationNumberingPlugin();
      const overlapping = createOverlappingMarkPlugin<CitationEntry>(
        CITATION_MARK,
        citationMarkOptions
      );
      const state = createState([plugin, overlapping] as Plugin[]);
      const dom = document.createElement('div');
      document.body.appendChild(dom);
      return new EditorView({ mount: dom }, { state });
    }

    it('should set hover meta and tooltip on mouseover, and clear on mouseout', () => {
      const view = createView();
      const pluginKey = getOverlappingMarkPluginKey(CITATION_MARK);
      const numEl = view.dom.querySelector<HTMLElement>(
        `.${CITATION_NUMBER_CLASS}`
      );
      expect(numEl).toBeTruthy();

      numEl.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      expect(pluginKey.getState(view.state)?.hoveredEntryId).toBe('e1');
      expect(
        document.querySelector('.molcit-citationnote-tooltip')
      ).toBeTruthy();

      numEl.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
      expect(pluginKey.getState(view.state)?.hoveredEntryId).toBeNull();
      expect(document.querySelector('.molcit-citationnote-tooltip')).toBeNull();
      view.destroy();
    });

    it('should render registered citation text in the tooltip', () => {
      registerCitation('e1', {
        referenceId: 'r1',
        author: 'Jerry Rodgers',
      });
      const view = createView();
      const numEl = view.dom.querySelector<HTMLElement>(
        `.${CITATION_NUMBER_CLASS}`
      );
      numEl.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      expect(
        document.querySelector('.molcit-citation-tooltip-content')?.textContent
      ).toContain('Jerry Rodgers');
      view.destroy();
    });

    it('should open the sub menu on click and remove the entry on onRemove', () => {
      const view = createView();
      const numEl = view.dom.querySelector<HTMLElement>(
        `.${CITATION_NUMBER_CLASS}`
      );
      numEl.dispatchEvent(new MouseEvent('click', { bubbles: true }));

      expect(mockOpenCitationSubMenu).toHaveBeenCalled();
      const props = mockOpenCitationSubMenu.mock.calls.at(-1)?.[0] as {
        onRemove: () => void;
      };
      props.onRemove();
      expect(
        findMergeableMarks<CitationEntry>(view.state.doc, CITATION_MARK)
          .flatMap((m) => m.entries)
          .some((e) => e.id === 'e1')
      ).toBe(false);
      // e2 entry remains.
      expect(
        findMergeableMarks<CitationEntry>(view.state.doc, CITATION_MARK)
          .flatMap((m) => m.entries)
          .some((e) => e.id === 'e2')
      ).toBe(true);
      view.destroy();
    });

    it('should open the edit dialog and update referenceId on resolve', async () => {
      const view = createView();
      const numEl = view.dom.querySelector<HTMLElement>(
        `.${CITATION_NUMBER_CLASS}`
      );
      numEl.dispatchEvent(new MouseEvent('click', { bubbles: true }));

      const menuProps = mockOpenCitationSubMenu.mock.calls.at(-1)?.[0] as {
        onEdit: () => void;
      };
      mockPromptCitation.mockResolvedValue({ referenceId: 'r2' });
      menuProps.onEdit();

      const promptReq = mockPromptCitation.mock.calls.at(-1)?.[0] as {
        mode?: string;
        referenceId?: string;
      };
      expect(promptReq.mode).toBe('modify');
      expect(promptReq.referenceId).toBe('r1');
      await vi.waitFor(() => {
        const entries = findMergeableMarks<CitationEntry>(
          view.state.doc,
          CITATION_MARK
        ).flatMap((m) => m.entries);
        expect(entries.find((e) => e.id === 'e1')?.referenceId).toBe('r2');
      });
      view.destroy();
    });

    it('should ignore DOM events without entry ids', () => {
      const view = createView();
      const plain = view.dom.querySelector('p');
      plain.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      plain.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
      plain.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      expect(mockOpenCitationSubMenu).not.toHaveBeenCalled();
      expect(mockPromptCitation).not.toHaveBeenCalled();
      view.destroy();
    });

    it('should clean up on destroy', () => {
      const view = createView();
      const numEl = view.dom.querySelector<HTMLElement>(
        `.${CITATION_NUMBER_CLASS}`
      );
      numEl.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      view.destroy();
      expect(document.querySelector('.molcit-citationnote-tooltip')).toBeNull();
    });
  });
});
