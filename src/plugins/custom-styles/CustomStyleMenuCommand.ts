/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { resolvePromptAnchor, UICommand } from '../../core';
import { CustomstyleDropDownCommand } from './CustomstyleDropDownCommand';
import type { EditorState, Transaction } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import type { Transform } from '@tiptap/pm/transform';

/**
 * Toolbar-facing `UICommand` adapter for the custom-styles selector. The
 * legacy toolbar rendered `CustomstyleDropDownCommand` as a component; this
 * wrapper exposes it through the command contract so the button can live in
 * `initButtonCommands()` like every other command. `renderLabel` surfaces
 * the applied style name on the button (the legacy CustomMenuButton label).
 */
export class CustomStyleMenuCommand extends UICommand {
  private dropdown(
    state: EditorState,
    view?: EditorView,
    dispatch?: (tr: Transform) => void
  ): CustomstyleDropDownCommand {
    return new CustomstyleDropDownCommand({
      editorState: state,
      editorView: view,
      dispatch: dispatch ?? (() => undefined),
    });
  }

  isEnabled = (state: EditorState, view?: EditorView): boolean => {
    return !this.dropdown(state, view).disabled;
  };

  renderLabel = (state?: EditorState): string | null => {
    if (!state) {
      return null;
    }
    return this.dropdown(state).getCustomStyleName() ?? null;
  };

  execute = (
    state: EditorState,
    dispatch?: (tr: Transaction) => void,
    view?: EditorView,
    event?: unknown
  ): boolean => {
    const dd = this.dropdown(state, view, dispatch);
    if (dd.disabled) {
      return false;
    }
    const anchor = resolvePromptAnchor(event);
    dd.openStylesMenu(anchor);
    return true;
  };

  shouldRespondToUIEvent = (e: Event | MouseEvent): boolean => {
    return e.type === 'click' || e.type === 'mouseup';
  };

  isActive(): boolean {
    return false;
  }

  waitForUserInput = (): Promise<undefined> => Promise.resolve(undefined);

  executeWithUserInput = (): boolean => false;

  cancel(): void {
    return null;
  }

  executeCustom(_state: EditorState, tr: Transform): Transform {
    return tr;
  }

  executeCustomStyleForTable(
    _state: EditorState,
    tr: Transform,
    _from: number,
    _to: number
  ): Transform {
    return tr;
  }
}
