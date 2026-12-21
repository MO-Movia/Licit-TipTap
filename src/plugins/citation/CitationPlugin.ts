/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Extension, Mark } from '@tiptap/core';
import type { Command, RawCommands } from '@tiptap/core';
import { Plugin, Transaction, EditorState } from '@tiptap/pm/state';
import { EditorView } from '@tiptap/pm/view';
import { Transform } from '@tiptap/pm/transform';
import type { DOMOutputSpec, Mark as PMMark } from '@tiptap/pm/model';
import { CitationFooterView } from './CitationFooterView';
import { CITATION_MARK, CITATION_MARK_CLASS } from './Constants';
import { CitationMarkSpec, citationMarkOptions } from './CitationMarkSpec';
import type { CitationEntry } from './CitationMarkSpec';
import { createOverlappingMarkPlugin } from '../overlapping-marks';
import { createCitationNumberingPlugin } from './CitationNumberingPlugin';
import { AddCitationCommand } from './AddCitationCommand';
import { makeKeyMapWithCommon, createKeyMapPlugin } from '../../core';
import type { CommandGroup } from '../../licit/ui/editorToolbarConfig';
import { uuid } from '../../commands';
import {
  CitationPluginOptions,
  CitationPluginState,
  pluginKey,
} from './Types';
export const KEY_CITATION: {
  description: string;
  windows: string;
  mac: string;
  common?: string;
} = makeKeyMapWithCommon('Citation', 'Mod-' + "'");

// Fix: Update the private plugin classes as a named export rather than the default
export class CitationPlugin extends Plugin<CitationPluginState> {
  addCitationCmd: AddCitationCommand;
  _view?: EditorView = undefined;

  constructor(private readonly opt?: CitationPluginOptions) {
    super({
      key: pluginKey,
      state: {
        init(_config, _state) {
          return {
            ...opt,
            loaded: true,
          };
        },
        apply(_tr, _prev, _, _newState) {
          return {
            ..._prev,
          };
        },
      },
      view: (view) => {
        if (this.getState(view.state)?.showFootercitation) {
          return new CitationFooterView(view, this.addCitationCmd);
        }

        return {};
      },
      props: {
        transformPastedHTML(html: string) {
          const parser = new DOMParser();
          const htmlDoc = parser.parseFromString(html, 'text/html');
          const citNodes = htmlDoc.body.querySelectorAll('citation');

          if (citNodes.length > 0) {
            for (const element of citNodes) {
              element.replaceWith(createCitationMarkElement(element));
            };
          }
          return htmlDoc.body.outerHTML;
        },
      },
    });
    this.addCitationCmd = new AddCitationCommand(opt?.addCitationOpt);
  }

  /**
   * Auxiliary ProseMirror plugins the citation feature needs alongside
   * the state plugin: the citation keymap, per-entry inline decorations,
   * and the end-of-paragraph `[n]` numbering plugin.
   *
   * @returns the auxiliary plugins, in registration order
   */
  auxiliaryPlugins(): Plugin[] {
    return [
      ...(createKeyMapPlugin(
        {
          [(this.opt?.citationKey ?? KEY_CITATION).common]:
            this.addCitationCmd.executeWithUserInput,
        },
        'CitationKeyMap'
      ) as Plugin[]),
      // Per-entry inline decorations + `data-entry-id` + hover class.
      createOverlappingMarkPlugin<CitationEntry>(
        CITATION_MARK,
        citationMarkOptions
      ) as Plugin,
      // End-of-paragraph `[n]` numbering + tooltip/submenu interactions.
      createCitationNumberingPlugin({
        citationBuilder: this.opt?.addCitationOpt?.citationBuilder,
        capcoService: this.opt?.addCitationOpt?.capcoService,
        citableMaterial: this.opt?.addCitationOpt?.citableMaterial,
      }) as Plugin,
    ];
  }

  /**
   * Toolbar button contribution, matching the legacy plugin contract
   * consumed by the toolbar's `initButtonCommands` scan.
   */
  initButtonCommands(): CommandGroup {
    return {
      '[format_quote] Add citation': this.addCitationCmd,
    };
  }

  public static createCitation(
    state: EditorState,
    dispatch: (tr: Transaction) => void,
    view: EditorView
  ): boolean| Transform {
    const plugin = new CitationPlugin();
    return plugin.addCitationCmd.execute(
      state,
      dispatch,
      view
    );
  }
}

/**
 * Tiptap {@link Mark} form of {@link CitationMarkSpec}. Preserves the
 * `citation` mark name, the `entries` attribute, and the
 * `span.citation-mark[data-citation]` parse/serialize behaviour for
 * document compatibility.
 */
export const CitationMark = Mark.create({
  name: CITATION_MARK,
  inclusive: false,
  addAttributes() {
    return {...CitationMarkSpec.attrs};
  },
  parseHTML() {
    return [...(CitationMarkSpec.parseDOM ?? [])];
  },
  renderHTML({mark}: {mark: PMMark}): DOMOutputSpec {
    return CitationMarkSpec.toDOM?.(mark, true) ?? ['span', 0];
  },
});

/**
 * Tiptap extension for citation support (ADR-0001).
 *
 * Composes the existing citation infrastructure rather than replacing
 * it: the `citation` mergeable mark (via {@link CitationMark}), the
 * runtime/footer/paste-transformation {@link CitationPlugin} PM plugin,
 * the `Mod-'` keymap, the overlapping-mark decoration plugin, and the
 * end-of-paragraph citation-numbering plugin.
 */
export const CitationExtension = Extension.create<CitationPluginOptions>({
  name: 'citation',

  addOptions() {
    return {
      showFootercitation: undefined,
      citationKey: undefined,
      addCitationOpt: undefined,
    };
  },

  addExtensions() {
    return [CitationMark];
  },

  addCommands() {
    return {
      /**
       * Opens the add-citation dialog and applies the chosen citation to
       * the selection ({@link AddCitationCommand.executeWithUserInput}).
       */
      addCitation:
        (): Command =>
        ({state, dispatch, view}): boolean => {
          const cmd = new AddCitationCommand(this.options.addCitationOpt);
          return Boolean(
            cmd.executeWithUserInput(state, dispatch, view, undefined)
          );
        },
    } as Partial<RawCommands>;
  },

  addProseMirrorPlugins() {
    const plugin = new CitationPlugin(this.options);
    return [plugin, ...plugin.auxiliaryPlugins()];
  },
});

/**
 * Converts a legacy pasted `<citation>` element into the mark-based
 * `span[data-citation]` form parsed by {@link CitationMarkSpec}. The
 * element's children become the cited (marked) text.
 */
export function createCitationMarkElement(element: Element): HTMLElement {
  const markElement = document.createElement('span');
  markElement.setAttribute('class', CITATION_MARK_CLASS);
  markElement.setAttribute('data-citation', '');

  const entry: CitationEntry = {
    id:
      element.getAttribute('citationobjectrefid') ||
      element.getAttribute('id') ||
      uuid(),
    referenceId: element.getAttribute('referenceid'),
  };
  markElement.setAttribute('data-entries', JSON.stringify([entry]));

  while (element.firstChild) {
    markElement.appendChild(element.firstChild);
  }
  return markElement;
}
