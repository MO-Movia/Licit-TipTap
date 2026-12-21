/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { getDefaultMenuItems } from './FloatingMenuDefaults';
import type { DefaultMenuHandlers } from './FloatingMenuDefaults';
import { FloatingMenuItem, FloatingMenuContext } from './model';

import type { Mock } from 'vitest';
describe('getDefaultMenuItems', () => {
  let handlers: Record<string, Mock>;

  beforeEach(() => {
    handlers = {
      enableCitationAndComment: vi.fn(() => true),
      enableTagAndInfoicon: vi.fn(() => true),
      enableCopy: vi.fn(() => true),
      enablePaste: vi.fn(() => true),
      enablePasteAsReference: vi.fn(() => true),

      addComment: vi.fn(),
      addTag: vi.fn(),
      createCitation: vi.fn(),
      createInfoIcon: vi.fn(),
      copyRich: vi.fn(),
      paste: vi.fn(),
      pasteAsReference: vi.fn(),
      createSlice: vi.fn(),
      showReferences: vi.fn(),
    };
  });

  it('returns all default menu items in correct order', () => {
    const items = getDefaultMenuItems(
      handlers as unknown as DefaultMenuHandlers
    );

    const labels = items.map((i) => i.label);

    expect(labels).toEqual([
      'Add Comment',
      'Add Tag',
      'Create Citation',
      'Create Infoicon',
      'Copy (Ctrl + C)',
      'Paste (Ctrl + V)',
      'Paste As Reference (Ctrl + Alt + V)',
      'Create Referent',
      'Insert Reference',
    ]);
  });

  it('returns valid FloatingMenuItem objects', () => {
    const items = getDefaultMenuItems(
      handlers as unknown as DefaultMenuHandlers
    );

    items.forEach((item: FloatingMenuItem) => {
      expect(item.id).toBeDefined();
      expect(item.label).toBeDefined();
      expect(typeof item.onClick).toBe('function');
    });
  });

  it('wires enable predicates correctly', () => {
    const items = getDefaultMenuItems(
      handlers as unknown as DefaultMenuHandlers
    );

    const citation = items.find((i) => i.id === 'citation');
    const copy = items.find((i) => i.id === 'copy');
    const pasteRef = items.find((i) => i.id === 'paste-ref');

    citation.isEnabled?.({} as FloatingMenuContext);
    copy.isEnabled?.({} as FloatingMenuContext);
    pasteRef.isEnabled?.({} as FloatingMenuContext);

    expect(handlers.enableCitationAndComment).toHaveBeenCalled();
    expect(handlers.enableCopy).toHaveBeenCalled();
    expect(handlers.enablePasteAsReference).toHaveBeenCalled();
  });

  it('wires click handlers correctly', () => {
    const items = getDefaultMenuItems(
      handlers as unknown as DefaultMenuHandlers
    );

    items.find((i) => i.id === 'comment').onClick({} as FloatingMenuContext);
    items.find((i) => i.id === 'tag').onClick({} as FloatingMenuContext);
    items.find((i) => i.id === 'citation').onClick({} as FloatingMenuContext);
    items.find((i) => i.id === 'info').onClick({} as FloatingMenuContext);
    items.find((i) => i.id === 'copy').onClick({} as FloatingMenuContext);
    items.find((i) => i.id === 'paste').onClick({} as FloatingMenuContext);
    items.find((i) => i.id === 'paste-ref').onClick({} as FloatingMenuContext);
    items.find((i) => i.id === 'slice').onClick({} as FloatingMenuContext);
    items.find((i) => i.id === 'insert-ref').onClick({} as FloatingMenuContext);

    expect(handlers.addComment).toHaveBeenCalled();
    expect(handlers.addTag).toHaveBeenCalled();
    expect(handlers.createCitation).toHaveBeenCalled();
    expect(handlers.createInfoIcon).toHaveBeenCalled();
    expect(handlers.copyRich).toHaveBeenCalled();
    expect(handlers.paste).toHaveBeenCalled();
    expect(handlers.pasteAsReference).toHaveBeenCalled();
    expect(handlers.createSlice).toHaveBeenCalled();
    expect(handlers.showReferences).toHaveBeenCalled();
  });

  it('does not require enable predicates for items that do not define them', () => {
    const items = getDefaultMenuItems(
      handlers as unknown as DefaultMenuHandlers
    );

    const slice = items.find((i) => i.id === 'slice');
    const insertRef = items.find((i) => i.id === 'insert-ref');

    expect(slice.isEnabled).toBeUndefined();
    expect(insertRef.isEnabled).toBeUndefined();
  });
});
