/**
 * @license MIT
 * @copyright Copyright 2025 Modus Operandi Inc. All Rights Reserved.
 */

import { UICommand } from './UICommand';
import { EditorState, Transaction } from '@tiptap/pm/state';
import { createEditor, doc, p } from '../test-utils/prosemirrorTestEnv';
import { Node } from '@tiptap/pm/model';
import { Transform } from '@tiptap/pm/transform';
import { EditorView } from '@tiptap/pm/view';

class MockUICommand extends UICommand {
  waitForUserInput(): Promise<unknown> {
    throw new Error('Method not implemented.');
  }
  executeWithUserInput(): boolean {
    throw new Error('Method not implemented.');
  }
  cancel(): void {
    throw new Error('Method not implemented.');
  }
  executeCustom(): Transform {
    throw new Error('Method not implemented.');
  }
  executeCustomStyleForTable(): Transform {
    throw new Error('Method not implemented.');
  }
}
describe('UICommand', () => {
  const editor = createEditor(doc(p('<cursor>')));
  const uiCmd: UICommand = new MockUICommand();
  beforeAll(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {
      return;
    });
  });

  afterAll(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {
      return true;
    });
  });

  it('should respond to UI event', () => {
    const respond = uiCmd.shouldRespondToUIEvent({
      type: UICommand.EventType.CLICK,
    } as MouseEvent);
    expect(respond).toEqual(true);
  });

  it('should ignore non-click UI events', () => {
    const respond = uiCmd.shouldRespondToUIEvent({
      type: UICommand.EventType.MOUSEENTER,
    } as MouseEvent);
    expect(respond).toEqual(false);
  });

  it('should by default be active', () => {
    expect(uiCmd.isActive(null)).toBeTruthy();
  });

  it('should by default not render label', () => {
    expect(uiCmd.renderLabel(null)).toBeFalsy();
  });

  describe('dryRunEditorStateProxyGetter', () => {
    let tr: Transaction;
    let state: { tr: Transaction; other: Transaction };
    let uiCmd: UICommand;

    beforeEach(() => {
      tr = new Transaction({} as unknown as Node);
      vi.spyOn(tr, 'setMeta').mockImplementation(() => tr);
      state = { tr, other: tr };
      uiCmd = new MockUICommand();
    });

    describe('when getting the transaction', () => {
      it('should update transaction metadata', () => {
        const output = uiCmd.dryRunEditorStateProxyGetter(
          state as unknown as EditorState,
          'tr'
        );
        expect(tr.setMeta).toHaveBeenCalled();
        expect(output).toBe(state.tr);
      });
    });

    describe('when getting other data', () => {
      it('should not update transaction metadata', () => {
        const output = uiCmd.dryRunEditorStateProxyGetter(
          state as unknown as EditorState,
          'other'
        );
        expect(tr.setMeta).not.toHaveBeenCalled();
        expect(output).toBe(state.other);
      });
    });

    describe('when `tr` is not a transaction instance', () => {
      it('should return the raw value without setting dryrun metadata', () => {
        const nonTransactionState = {
          tr: 'not-a-transaction',
        } as unknown as EditorState;

        expect(
          uiCmd.dryRunEditorStateProxyGetter(nonTransactionState, 'tr')
        ).toBe('not-a-transaction');
      });
    });
  });

  describe('dryRunEditorStateProxySetter', () => {
    it('should set state property', () => {
      const testVal = 'xVal';
      expect(
        uiCmd.dryRunEditorStateProxySetter(editor.state, 'xTest', testVal)
      ).toBeTruthy();
    });
  });

  describe('execute', () => {
    it('should execute and notify after successful asynchronous execution', async () => {
      const waitForUserInputSpy = vi
        .spyOn(uiCmd, 'waitForUserInput')
        .mockResolvedValue({});
      vi.spyOn(uiCmd, 'executeWithUserInput').mockReturnValue(true);
      const onExecuted = vi.fn();

      const state_ = {} as unknown as EditorState;

      uiCmd.execute(state_, undefined, undefined, undefined, onExecuted);
      await Promise.resolve();

      expect(waitForUserInputSpy).toHaveBeenCalled();
      expect(onExecuted).toHaveBeenCalledTimes(1);
    });

    it('should not notify when asynchronous execution is cancelled', async () => {
      vi.spyOn(uiCmd, 'waitForUserInput').mockResolvedValue(undefined);
      vi.spyOn(uiCmd, 'executeWithUserInput').mockReturnValue(false);
      const onExecuted = vi.fn();

      uiCmd.execute(
        {} as EditorState,
        undefined,
        undefined,
        undefined,
        onExecuted
      );
      await Promise.resolve();

      expect(onExecuted).not.toHaveBeenCalled();
    });
  });

  describe('isEnabled', () => {
    it('should call dryRun and execute with the correct arguments', () => {
      const spy = vi.spyOn(uiCmd, 'execute');
      uiCmd.isEnabled(
        {} as unknown as EditorState,
        {} as unknown as EditorView
      );
      expect(spy).toHaveBeenCalled();
    });
  });

  describe('dryRun', () => {
    it('should fall back to the original state when Proxy is unavailable', () => {
      const originalProxy = window.Proxy;
      const executeSpy = vi.spyOn(uiCmd, 'execute').mockReturnValue(true);

      Object.defineProperty(window, 'Proxy', {
        configurable: true,
        value: undefined,
      });

      expect(uiCmd.dryRun(editor.state)).toBe(true);
      expect(executeSpy).toHaveBeenCalledWith(
        editor.state,
        undefined,
        undefined,
        null
      );

      Object.defineProperty(window, 'Proxy', {
        configurable: true,
        value: originalProxy,
      });
    });

    it('should return false and log error when execute throws', () => {
      const errorSpy = vi
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);
      const cmd = new MockUICommand();
      vi.spyOn(cmd, 'execute').mockImplementation(() => {
        throw new Error('TransformError: Invalid content for node');
      });

      const result = cmd.dryRun(editor.state);

      expect(result).toBe(false);
      expect(errorSpy).toHaveBeenCalled();
      errorSpy.mockRestore();
    });
  });
});
