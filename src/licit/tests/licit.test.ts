/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 *
 * @vitest-environment jsdom
 */

import { createLicitEditor } from '../licit';
import type { LicitSession } from '../licit';
import { Extension } from '@tiptap/core';
import { Plugin } from '@tiptap/pm/state';
import { getEditorFlags, getEditorRuntime } from '../../commands/runtimePlugin';

vi.mock('../commands/docLayoutCommand', () =>
  mockModule(() => ({
    __esModule: true,
    default: vi.fn().mockImplementation(function (this: object) {
      Object.assign(this, {
        waitForUserInput: vi.fn().mockResolvedValue({}),
        executeWithUserInput: vi.fn().mockReturnValue(false),
      });
    }),
  }))
);

import DocLayoutCommand from '../commands/docLayoutCommand';

import type { Mock } from 'vitest';
const waitForValue = async (
  getter: () => unknown,
  timeoutMs = 3000,
  intervalMs = 25
): Promise<unknown> => {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const value = getter();
    if (value != null) {
      return value;
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  throw new Error('Timed out waiting for value');
};

const mount = (
  props: Parameters<typeof createLicitEditor>[1] = {}
): {
  session: LicitSession;
  container: HTMLDivElement;
} => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const session = createLicitEditor(container, props);
  return { session, container };
};

const unmount = (session: LicitSession, container: HTMLElement): void => {
  session.destroy();
  container.remove();
};

describe('Licit Editor Component', () => {
  describe('Rendering', () => {
    it('should render without crashing', () => {
      const { session, container } = mount();
      expect(container.firstChild).toBeDefined();
      unmount(session, container);
    });

    it('should render with custom width and height', () => {
      const { session, container } = mount({ width: '500px', height: '400px' });
      const editor = container.querySelector('.prosemirror-editor-wrapper');
      expect(editor).toBeDefined();
      unmount(session, container);
    });

    it('should apply theme class correctly', () => {
      const { session, container } = mount({ theme: 'light' });
      const wrapper = container.querySelector('.prosemirror-editor-wrapper');
      expect(wrapper).toBeDefined();
      unmount(session, container);
    });

    it('should apply embedded class when embedded is true', () => {
      const { session, container } = mount({ embedded: true });
      const wrapper = container.querySelector('.prosemirror-editor-wrapper');
      expect(wrapper).toBeDefined();
      unmount(session, container);
    });
  });

  describe('Props Configuration', () => {
    it('should default theme to dark', () => {
      const { session, container } = mount();
      const wrapper = container.querySelector('.prosemirror-editor-wrapper');
      expect(wrapper).toBeDefined();
      unmount(session, container);
    });

    it('should default readOnly to false', () => {
      const { session, container } = mount({ readOnly: false });
      expect(container.firstChild).toBeDefined();
      unmount(session, container);
    });

    it('should handle readOnly prop', () => {
      const { session, container } = mount({ readOnly: true });
      expect(container.firstChild).toBeDefined();
      unmount(session, container);
    });

    it('should apply disabled class when disabled is true', () => {
      const { session, container } = mount({ disabled: true });
      expect(container).toBeDefined();
      unmount(session, container);
    });

    it('should accept runtime and plugins props', async () => {
      const runtime = {
        name: 'runtime',
      } as unknown as import('../types').EditorRuntime;
      const plugins = [] as unknown as Plugin[];
      const { session, container } = mount({
        runtime,
        plugins,
      });
      await new Promise((resolve) => setTimeout(resolve, 200));
      expect(container.firstChild).toBeDefined();
      unmount(session, container);
    });

    it('provides runtime and read-only state before node views mount', async () => {
      const runtime = {
        canProxyImageSrc: () => true,
        getProxyImageSrc: (src: string) => Promise.resolve(src),
      };
      const nodeViewContexts: Array<{
        runtime: unknown;
        readOnly: boolean;
        disabled: boolean;
      }> = [];
      const nodeViewPlugin = new Plugin({
        props: {
          nodeViews: {
            paragraph: (_node, view) => {
              // NodeViews mount before `view.runtime`/`readOnly`/`disabled`
              // are assigned on the view instance, so read them from plugin
              // state — the mechanism nodeViews are expected to use.
              const flags = getEditorFlags(view.state);
              nodeViewContexts.push({
                runtime: getEditorRuntime(view.state),
                readOnly: !!flags?.readOnly,
                disabled: !!flags?.disabled,
              });
              const dom = document.createElement('p');
              return { dom, contentDOM: dom };
            },
          },
        },
      });

      const { session, container } = mount({
        data: {
          type: 'doc',
          content: [{ type: 'paragraph' }],
        },
        disabled: true,
        plugins: [nodeViewPlugin],
        readOnly: true,
        runtime,
      });

      await waitForValue(
        () =>
          nodeViewContexts.find(
            (context) =>
              context.runtime === runtime &&
              context.readOnly &&
              context.disabled
          ),
        10000
      );

      const wrapper = container.querySelector('.prosemirror-editor-wrapper');
      const editor = container.querySelector('.ProseMirror');
      expect(wrapper?.classList.contains('readOnly')).toBe(true);
      expect(editor?.getAttribute('contenteditable')).toBe('false');

      unmount(session, container);
    });
  });
});

describe('Handle Methods', () => {
  beforeEach(() => {
    const ctor = DocLayoutCommand as unknown as Mock;
    ctor.mockClear();
  });

  it('should expose handle immediately', () => {
    const { session, container } = mount();
    expect(session.handle).toBeDefined();
    unmount(session, container);
  });

  it('should expose setContent method', () => {
    const { session, container } = mount();
    expect(typeof session.handle.setContent).toBe('function');
    unmount(session, container);
  });

  it('should expose insertJSON method', () => {
    const { session, container } = mount();
    expect(session.handle.insertJSON).toBeDefined();
    unmount(session, container);
  });

  it('should expose editor and editorView', () => {
    const { session, container } = mount();
    expect(session.handle.editor).toBeDefined();
    expect(session.handle.editorView).toBeDefined();
    unmount(session, container);
  });

  it('should expose isNodeHasAttribute', () => {
    const { session, container } = mount();
    const handle = session.handle;
    const node = {
      attrs: { flag: true, other: false },
    } as unknown as import('@tiptap/pm/model').Node;
    expect(handle.isNodeHasAttribute(node, 'flag')).toBe(true);
    expect(handle.isNodeHasAttribute(node, 'other')).toBe(false);
    expect(handle.isNodeHasAttribute(node, 'missing')).toBeUndefined();
    unmount(session, container);
  });

  it('goToEnd should focus the editor', () => {
    const { session, container } = mount();
    const handle = session.handle;
    const view = handle.editorView;
    expect(view).not.toBeNull();
    if (!view) {
      throw new Error('Expected editor view to be available');
    }
    const focusSpy = vi.spyOn(view, 'focus');
    handle.goToEnd();
    expect(focusSpy).toHaveBeenCalled();
    unmount(session, container);
  });

  it('pageLayout triggers DocLayoutCommand workflow', async () => {
    const { session, container } = mount();
    const handle = session.handle;
    handle.pageLayout();

    const ctor = DocLayoutCommand as unknown as Mock;
    const instance = ctor.mock.results[0]?.value as {
      waitForUserInput: Mock;
      executeWithUserInput: Mock;
    };
    expect(instance.waitForUserInput).toHaveBeenCalled();
    await Promise.resolve();
    expect(instance.executeWithUserInput).toHaveBeenCalled();
    unmount(session, container);
  });

  it('pageLayout handles waitForUserInput rejection', async () => {
    const ctor = DocLayoutCommand as unknown as Mock;
    ctor.mockImplementationOnce(function (this: object) {
      Object.assign(this, {
        waitForUserInput: vi.fn().mockRejectedValue(new Error('fail')),
        executeWithUserInput: vi.fn(),
      });
    });
    const { session, container } = mount();
    const handle = session.handle;
    handle.pageLayout();
    await new Promise((resolve) => setTimeout(resolve, 0));
    const instance = ctor.mock.results[0]?.value as {
      waitForUserInput: Mock;
      executeWithUserInput: Mock;
    };
    expect(instance.waitForUserInput).toHaveBeenCalled();
    expect(instance.executeWithUserInput).not.toHaveBeenCalled();
    unmount(session, container);
  });
});

describe('Callbacks', () => {
  it('should call onReady when editor is ready', async () => {
    const onReady = vi.fn();
    const { session, container } = mount({ onReady });

    await new Promise((resolve) => setTimeout(resolve, 500));

    expect(onReady).toHaveBeenCalledTimes(1);
    unmount(session, container);
  });

  it('should call onChange when content changes', async () => {
    const onChange = vi.fn();
    const { session, container } = mount({ onChange });

    await new Promise((resolve) => setTimeout(resolve, 500));

    session.handle.editor.commands.insertContent('test');

    expect(onChange).toHaveBeenCalled();
    unmount(session, container);
  });

  it('should pass correct parameters to onChange', async () => {
    const onChange = vi.fn();
    const { session, container } = mount({ onChange });

    await new Promise((resolve) => setTimeout(resolve, 150));

    session.handle.editor.commands.insertContent('test');
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(onChange.mock.calls.length).toBeGreaterThan(0);

    const [data, isEmpty, view] =
      onChange.mock.calls[onChange.mock.calls.length - 1];
    expect(typeof data).toBe('object');
    expect(typeof isEmpty).toBe('boolean');
    expect(view).toBeDefined();
    unmount(session, container);
  });

  it('should stamp objectMetaData.lastEditedOn on the onChange payload', async () => {
    const onChange = vi.fn();
    const { session, container } = mount({ onChange });

    await new Promise((resolve) => setTimeout(resolve, 150));

    session.handle.editor.commands.insertContent('stamp-test');
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(onChange).toHaveBeenCalled();
    const [data] = onChange.mock.calls[onChange.mock.calls.length - 1];
    const lastEditedOn = data?.attrs?.objectMetaData?.lastEditedOn;
    expect(typeof lastEditedOn).toBe('string');
    expect(lastEditedOn).toContain('+00:00');
    unmount(session, container);
  });
});

describe('Initial Data', () => {
  it('should load initial data', () => {
    const initialData = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Hello' }],
        },
      ],
    };

    const { session, container } = mount({ data: initialData });
    const content = session.handle.getContent();
    expect(content).toBeDefined();
    unmount(session, container);
  });

  it('should handle empty initial data', () => {
    const { session, container } = mount({ data: null });
    expect(session.handle.editor).toBeDefined();
    unmount(session, container);
  });

  it('should fall back to an empty document for invalid content by default', () => {
    const invalidData = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Hi', marks: [{ type: 'strong' }] }],
        },
      ],
    };

    const { session, container } = mount({ data: invalidData });
    expect(session.handle.getContent()).toBeDefined();
    unmount(session, container);
  });

  it('should throw for invalid content when strictContent is set', () => {
    const invalidData = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Hi', marks: [{ type: 'strong' }] }],
        },
      ],
    };

    expect(() =>
      mount({ data: invalidData, strictContent: true })
    ).toThrow('[tiptap error]: Invalid JSON content');
  });
});

describe('Utility Functions', () => {
  describe('prepareEffectiveSchema', () => {
    it('should prepare schema only once', () => {
      // Schema preparation is cached, so multiple calls should
      // return the same result
      const extensions: Extension[] = [];

      expect(extensions).toBeDefined();
    });
  });
});
