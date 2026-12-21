/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import type { EditorState } from '@tiptap/pm/state';
import type { CustomStyleCommand } from './CustomStyleCommand';
import type { Style } from './StyleRuntime';
import { StylesMenuModel } from './stylesMenuModel';

function fakeCommand(name: string, style?: Style): CustomStyleCommand {
  return {
    _customStyle: style,
    _customStyleName: name,
    execute: vi.fn(() => true),
  } as unknown as CustomStyleCommand;
}

describe('StylesMenuModel ordering', () => {
  it('keeps styles in their natural order instead of hoisting the active style', () => {
    const model = new StylesMenuModel({
      dispatch: vi.fn(),
      editorState: {} as EditorState,
      staticCommand: [
        {
          clearstyle: fakeCommand('Clear styles'),
          reset: fakeCommand('Reset style'),
          editall: fakeCommand('Edit all'),
        },
      ],
      commandGroups: [
        {
          'Alpha style': fakeCommand('Alpha style'),
          'Beta style': fakeCommand('Beta style'),
          'Gamma style': fakeCommand('Gamma style'),
        },
      ],
    });

    const items = model.buildMenuItems();
    expect(items.map((item) => item.id)).toEqual([
      'clearstyle',
      'reset',
      'Alpha style',
      'Beta style',
      'Gamma style',
      'editall',
    ]);
  });

  it('marks clear styles and reset numbering as pinned to the top of the scrollable list', () => {
    const model = new StylesMenuModel({
      dispatch: vi.fn(),
      editorState: {} as EditorState,
      staticCommand: [
        {
          clearstyle: fakeCommand('Clear styles'),
          reset: fakeCommand('Reset style'),
        },
      ],
      commandGroups: [{ Alpha: fakeCommand('Alpha') }],
    });

    const pinned = model.buildMenuItems().filter((item) => item.pinned);
    expect(pinned.map((item) => item.id)).toEqual(['clearstyle', 'reset']);
  });

  it('adds formatted preview metadata to custom style rows', () => {
    const chapter: Style = {
      styleName: 'Chapter',
      styles: {
        color: '#123456',
        em: true,
        fontName: 'Times New Roman',
        fontSize: '14',
        hasNumbering: true,
        numberingStyle: 'decimal',
        strong: true,
        styleLevel: 2,
        textHighlight: '#ffff00',
        underline: true,
      },
    };
    const model = new StylesMenuModel({
      dispatch: vi.fn(),
      editorState: {} as EditorState,
      commandGroups: [{ Chapter: fakeCommand('Chapter', chapter) }],
    });

    const item = model.buildMenuItems().find((entry) => entry.id === 'Chapter');

    expect(item?.previewText).toBe('1.1 AaBbCc');
    expect(item?.previewStyle).toEqual({
      'background-color': '#ffff00',
      color: '#123456',
      'font-family': 'Times New Roman',
      'font-size': '14pt',
      'font-style': 'italic',
      'font-weight': 'bold',
      'text-decoration': 'underline',
    });
  });

  it('uses the configured bullet in the preview text for bullet styles', () => {
    const bulletStyle: Style = {
      styleName: 'Bullet',
      styles: {
        bulletLevel: '25CB',
        hasBullet: true,
        styleLevel: 1,
      },
    };
    const model = new StylesMenuModel({
      dispatch: vi.fn(),
      editorState: {} as EditorState,
      commandGroups: [{ Bullet: fakeCommand('Bullet', bulletStyle) }],
    });

    const item = model.buildMenuItems().find((entry) => entry.id === 'Bullet');

    expect(item?.previewText).toBe('○ AaBbCc');
  });
});
