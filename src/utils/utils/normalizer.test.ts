/**
 * @license MIT
 * @copyright Copyright 2025 Modus Operandi Inc. All Rights Reserved.
 */

import { Node } from '@tiptap/pm/model';
import type { LicitDocument } from '../models/licit-document';
import { blankDocument, blankNode } from './licit-gen-json';
import { normalizeDoc, toSimpleJson } from './normalizer';
import * as licitModule from '../../licit';
import type { LicitProps } from '../../licit';

import type { MockInstance } from 'vitest';
describe('Doc Normalizer Utils', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  beforeAll(() => {
    Object.defineProperty(global, 'structuredClone', {
      value: (value: unknown): unknown =>
        JSON.parse(JSON.stringify(value)) as unknown,
      writable: true,
    });
  });
  it('should reject when editor does not respond before timeout', async () => {
    const inputDoc: LicitDocument = {
      ...blankDocument(),
      content: [
        {
          ...blankNode('paragraph'),
        },
      ],
    };
    // Editor never becomes ready → the timeout guard must fire.
    mockCreateLicitEditor(() => undefined);
    await expect(normalizeDoc(inputDoc, [], 0)).rejects.toThrow(
      'Timeout. Licit Editor did not respond.'
    );
  });
  it('should normalize as JSON', () => {
    const inputDoc: LicitDocument = {
      ...blankDocument(),
      content: [
        {
          ...blankNode('paragraph'),
        },
      ],
    };
    // Stringify and parse to reduce to json.
    const doc = toSimpleJson(inputDoc as unknown as Node);

    expect(doc).toEqual(inputDoc);
    expect(doc).not.toBe(inputDoc);
  });

  const mockCreateLicitEditor = (
    invoke: (props: LicitProps) => void
  ): MockInstance => {
    const destroy = vi.fn();
    return vi
      .spyOn(licitModule, 'createLicitEditor')
      .mockImplementation((_host: HTMLElement, props: LicitProps) => {
        invoke(props);
        return {
          destroy,
          editor: undefined,
          handle: undefined,
          update: vi.fn(),
        };
      });
  };

  it('should resolve with the normalized document when editor becomes ready', async () => {
    const inputDoc: LicitDocument = {
      ...blankDocument(),
      content: [
        {
          ...blankNode('paragraph'),
        },
      ],
    };

    const spy = mockCreateLicitEditor((props) => {
      props.onReady?.({
        editorView: {
          state: {
            doc: inputDoc as unknown as Node,
          },
        },
      } as Parameters<NonNullable<LicitProps['onReady']>>[0]);
    });

    await expect(normalizeDoc(inputDoc, [], 1000)).resolves.toEqual(inputDoc);
    expect(spy).toHaveBeenCalled();
  });

  it('should reject when onReady is called without an editorView', async () => {
    const inputDoc: LicitDocument = {
      ...blankDocument(),
      content: [
        {
          ...blankNode('paragraph'),
        },
      ],
    };

    mockCreateLicitEditor((props) => {
      props.onReady?.({} as Parameters<NonNullable<LicitProps['onReady']>>[0]);
    });

    await expect(normalizeDoc(inputDoc, [], 1000)).rejects.toThrow(SyntaxError);
  });

  it('should use the default plugins and timeout values when omitted', async () => {
    const inputDoc: LicitDocument = {
      ...blankDocument(),
      content: [
        {
          ...blankNode('paragraph'),
        },
      ],
    };

    mockCreateLicitEditor((props) => {
      props.onReady?.({
        editorView: {
          state: {
            doc: inputDoc as unknown as Node,
          },
        },
      } as Parameters<NonNullable<LicitProps['onReady']>>[0]);
    });

    await expect(normalizeDoc(inputDoc)).resolves.toEqual(inputDoc);
  });

  it('should request strict content checking so invalid JSON cannot blank the document', async () => {
    const inputDoc: LicitDocument = {
      ...blankDocument(),
      content: [
        {
          ...blankNode('paragraph'),
        },
      ],
    };

    let captured: LicitProps | undefined;
    mockCreateLicitEditor((props) => {
      captured = props;
      props.onReady?.({
        editorView: {
          state: {
            doc: inputDoc as unknown as Node,
          },
        },
      } as Parameters<NonNullable<LicitProps['onReady']>>[0]);
    });

    await normalizeDoc(inputDoc);
    expect(captured?.strictContent).toBe(true);
  });

  it('should reject when the editor throws on invalid content', async () => {
    const inputDoc: LicitDocument = {
      ...blankDocument(),
      content: [
        {
          ...blankNode('paragraph'),
        },
      ],
    };

    mockCreateLicitEditor(() => {
      throw new Error('[tiptap error]: Invalid JSON content');
    });

    await expect(normalizeDoc(inputDoc)).rejects.toThrow(
      'Invalid JSON content'
    );
  });
});
