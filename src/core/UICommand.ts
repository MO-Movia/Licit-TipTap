/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {Editor} from '@tiptap/core';
import {EditorState, Selection, Transaction} from '@tiptap/pm/state';
import {Transform} from '@tiptap/pm/transform';
import {EditorView} from '@tiptap/pm/view';

export type IsActiveCall = (state: EditorState) => boolean;

export type FindNodeTypeInSelectionCall = (
  selection: Selection
) => Record<string, unknown>;

export const EventType = {
  CLICK: 'mouseup',
  MOUSEENTER: 'mouseenter',
};

export abstract class UICommand {
  static readonly EventType = EventType;
   
  static theme: string; //NOSONAR

  protected _editor: Editor | null = null;
  // Getter for the editor instance
  get editor(): Editor | null {
    return this._editor;
  }

  // Setter for the editor instance
  set editor(editor: Editor) {
    this._editor = editor;
  }

  shouldRespondToUIEvent = (e: Event | MouseEvent): boolean => {
    // 'mouseup' is the legacy React button trigger; 'click' is what the
    // Angular toolbar emits.
    return (
      e.type === UICommand.EventType.CLICK || e.type === 'click'
    );
  };

  renderLabel(_state?: EditorState) {
    return null;
  }

  isActive(_state?: EditorState): boolean {
    return true;
  }

  isEnabled = (
    state: EditorState,
    view?: EditorView,
    _label?: string
  ): boolean | Transform => {
    return this.dryRun(state, view);
  };

  dryRun = (state: EditorState, view?: EditorView): boolean | Transform => {
    const fnProxy = globalThis.window?.['Proxy'];

    const dryRunState = fnProxy
      ? new fnProxy(state, {
          get: this.dryRunEditorStateProxyGetter,
          set: this.dryRunEditorStateProxySetter,
        })
      : state;

    try {
      return this.execute(dryRunState, undefined, view, null);
    } catch (error) {
      // A dry-run is a speculative "can this command run?" check invoked
      // during CommandButton.render().  If the document is in an invalid
      // state (e.g. an inline node where a block is expected), the
      // speculative transaction will throw a TransformError.  Disabling
      // the button is the correct response — crashing the React tree is not.
      console.error(error);
      return false;
    }
  };

  dryRunEditorStateProxyGetter = (state: EditorState, propKey: string): unknown => {
    const val = state[propKey];
    if (propKey === 'tr' && val instanceof Transaction) {
      return val.setMeta('dryrun', true);
    }
    return val;
  };

  dryRunEditorStateProxySetter = (
    state: EditorState,
    propKey: string,
    propValue: unknown
  ): boolean => {
    state[propKey] = propValue;
    // Indicate success
    return true;
  };

  execute = (
    state: EditorState,
    dispatch?: (tr: Transform) => void,
    view?: EditorView,
    event?: unknown,
    onExecuted?: () => void
  ): Transform | boolean => {
    this.waitForUserInput(state, dispatch, view, event)
      .then((inputs) => {
        if (this.executeWithUserInput(state, dispatch, view, inputs)) {
          onExecuted?.();
        }
      })
      .catch((error) => {
        console.error(error);
      });
    return false;
  };

  abstract waitForUserInput(
    state: EditorState,
    dispatch?: (tr: Transform) => void,
    view?: EditorView,
    event?: unknown
  ): Promise<unknown>;

  abstract executeWithUserInput(
    state: EditorState,
    dispatch?: (tr: Transform) => void,
    view?: EditorView,
    inputs?: unknown
  ): boolean;

  abstract cancel(): void;

  abstract executeCustom(
    state: EditorState,
    tr: Transform,
    from: number,
    to: number
  ): Transform;

  abstract executeCustomStyleForTable(
    state: EditorState,
    tr: Transform,
    from: number,
    to: number
  ): Transform;
}

/**
 * Resolve the DOM element a prompt or menu should anchor to from the loose
 * `event` argument a {@link UICommand.execute} receives. The Angular toolbar
 * and context menus pass the anchor `HTMLElement` itself, while event-driven
 * callers pass a DOM `Event` whose `currentTarget` is the anchor.
 *
 * @param event - The raw `event` argument handed to the command.
 * @returns The anchor element, or `null` when none can be resolved.
 */
export function resolvePromptAnchor(event: unknown): HTMLElement | null {
  if (event instanceof HTMLElement) {
    return event;
  }
  const currentTarget = (
    event as { currentTarget?: unknown } | null | undefined
  )?.currentTarget;
  if (currentTarget instanceof HTMLElement) {
    return currentTarget;
  }
  return null;
}
