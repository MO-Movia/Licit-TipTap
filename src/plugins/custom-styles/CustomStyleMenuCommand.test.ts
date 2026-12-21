/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { describe, expect, it, vi } from 'vitest';
import { CustomStyleMenuCommand } from './CustomStyleMenuCommand';
import { CustomstyleDropDownCommand } from './CustomstyleDropDownCommand';
import type { EditorState } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';

vi.mock('./CustomstyleDropDownCommand', () => ({
  CustomstyleDropDownCommand: vi.fn(),
}));

const dropdownMock = vi.mocked(CustomstyleDropDownCommand);

function makeDropdown(overrides: Partial<CustomstyleDropDownCommand> = {}) {
  return {
    disabled: false,
    hasRuntime: true,
    getCustomStyleName: vi.fn(() => 'Normal'),
    openStylesMenu: vi.fn(() => ({ close: vi.fn() })),
    close: vi.fn(),
    update: vi.fn(),
    ...overrides,
  } as unknown as CustomstyleDropDownCommand;
}

/**
 * Wraps `dd` in a constructible mock implementation — the dropdown is
 * invoked with `new`, so an arrow function cannot be used here.
 *
 * @param dd the dropdown instance the mock should construct
 * @returns a constructible implementation returning `dd`
 */
function returning(
  dd: CustomstyleDropDownCommand
): () => CustomstyleDropDownCommand {
  return function dropdownCtor(): CustomstyleDropDownCommand {
    return dd;
  };
}

describe('CustomStyleMenuCommand', () => {
  it('isEnabled mirrors the dropdown disabled state', () => {
    const command = new CustomStyleMenuCommand();
    const state = {} as EditorState;

    dropdownMock.mockImplementation(returning(makeDropdown()));
    expect(command.isEnabled(state)).toBe(true);

    dropdownMock.mockImplementation(returning(makeDropdown({ disabled: true })));
    expect(command.isEnabled(state)).toBe(false);
  });

  it('renderLabel returns the applied custom style name', () => {
    const command = new CustomStyleMenuCommand();
    dropdownMock.mockImplementation(
      returning(makeDropdown({ getCustomStyleName: vi.fn(() => 'Heading 3') }))
    );

    expect(command.renderLabel({} as EditorState)).toBe('Heading 3');
    expect(command.renderLabel(undefined)).toBeNull();
  });

  it('execute opens the styles menu anchored to the event target', () => {
    const command = new CustomStyleMenuCommand();
    const dd = makeDropdown();
    dropdownMock.mockImplementation(returning(dd));
    const anchor = document.createElement('button');
    const event = new MouseEvent('click');
    Object.defineProperty(event, 'currentTarget', { value: anchor });

    expect(command.execute({} as EditorState, undefined, {} as EditorView, event)).toBe(
      true
    );
    expect(dd.openStylesMenu).toHaveBeenCalledWith(anchor);
  });

  it('execute refuses when the dropdown is disabled', () => {
    const command = new CustomStyleMenuCommand();
    const dd = makeDropdown({ disabled: true });
    dropdownMock.mockImplementation(returning(dd));

    expect(command.execute({} as EditorState)).toBe(false);
    expect(dd.openStylesMenu).not.toHaveBeenCalled();
  });

  it('responds to click and mouseup UI events', () => {
    const command = new CustomStyleMenuCommand();
    expect(
      command.shouldRespondToUIEvent(new MouseEvent('click'))
    ).toBe(true);
    expect(
      command.shouldRespondToUIEvent(new MouseEvent('mouseup'))
    ).toBe(true);
    expect(
      command.shouldRespondToUIEvent(new MouseEvent('mouseenter'))
    ).toBe(false);
  });
});
