
/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {Extension} from '@tiptap/core';
import type {Command, RawCommands} from '@tiptap/core';
import {Plugin, PluginKey} from '@tiptap/pm/state';
import type {EditorState, Transaction} from '@tiptap/pm/state';
import type {EditorView} from '@tiptap/pm/view';
import {UpperCaseCommand} from './UpperCaseCommand';
import {LowerCaseCommand} from './LowerCaseCommand';
import {SentanceCaseCommand} from './SentenceCaseCommand';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    changeCase: {
      /** Converts the selected text to upper case. */
      toUpperCase: () => ReturnType;
      /** Converts the selected text to lower case. */
      toLowerCase: () => ReturnType;
      /** Converts the selected text to sentence case. */
      toSentenceCase: () => ReturnType;
    };
  }
}

/**
 * Invokes a `UICommand`'s synchronous `execute` from a Tiptap command.
 * @param command - The legacy UICommand to run.
 * @param state - The editor state.
 * @param dispatch - Optional transaction dispatch.
 * @param view - The editor view.
 * @returns Whether the command executed.
 */
function runUICommand(
  command: UpperCaseCommand | LowerCaseCommand | SentanceCaseCommand,
  state: EditorState,
  dispatch: ((tr: Transaction) => void) | undefined,
  view: EditorView
): boolean {
  return command.execute(
    state,
    dispatch,
    view
  );
}

/**
 * Tiptap extension for changing the case of selected text.
 *
 * Exposes `toUpperCase`, `toLowerCase` and `toSentenceCase` commands and
 * This is the Tiptap-native form of the legacy `ChangeCasePlugin`
 * `new ChangeCasePlugin()` produces a Tiptap `Extension` — consumers
 * pass it through `LicitProps.plugins` unchanged.
 *
 * @public
 */
export class ChangeCasePlugin extends Extension {
  /**
   * The inner ProseMirror plugin registered by `addProseMirrorPlugins`.
   * Exposed for tests and for call sites that still need the PM-level
   * `props`/`spec` surface.
   */
  readonly pm: Plugin;

  constructor() {
    super({name: 'changeCase'});
    this.pm = this.createPMPlugin();
    this.config.addProseMirrorPlugins = () => [this.pm];
    this.config.addCommands = () =>
      ({
        toUpperCase:
          (): Command =>
          ({state, dispatch, editor}): boolean =>
            runUICommand(
              new UpperCaseCommand(),
              state,
              dispatch,
              editor.view
            ),
        toLowerCase:
          (): Command =>
          ({state, dispatch, editor}): boolean =>
            runUICommand(
              new LowerCaseCommand(),
              state,
              dispatch,
              editor.view
            ),
        toSentenceCase:
          (): Command =>
          ({state, dispatch, editor}): boolean =>
            runUICommand(
              new SentanceCaseCommand(),
              state,
              dispatch,
              editor.view
            ),

      }) as Partial<RawCommands>;
  }

  /**
   * Legacy accessor — the bound `props` of the inner ProseMirror plugin.
   */
  get props(): Plugin['props'] {
    return this.pm.props;
  }

  /**
   * Legacy accessor — the `spec` of the inner ProseMirror plugin.
   */
  get spec(): Plugin['spec'] {
    return this.pm.spec;
  }

  /**
   * Legacy accessor — resolves this plugin's state from an editor state.
   * @param state - The editor state.
   * @returns The plugin state.
   */
  getState(state: EditorState): unknown {
    return this.pm.getState(state);
  }

  private createPMPlugin(): Plugin {
    return new Plugin({
      key: new PluginKey('ChangeCasePlugin'),
    });
  }
}
