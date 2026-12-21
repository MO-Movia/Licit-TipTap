/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {
  addStyleToList,
  getCustomStyle,
  getCustomStyleByName,
  invalidateStyleCache,
  isCustomStyleExists,
  isPreviousLevelExists,
  normalizeCustomStyles,
  registerStyleCacheInvalidator,
  removeCustomStyleFromList,
  renameCustomStyleInList,
  syncCustomStyleRenderState,
  upsertCustomStyle,
} from './customStyle';
import type { Style } from './StyleRuntime';

function primeStyles(styles: Style[], hideNumbering = false): void {
  syncCustomStyleRenderState({
    styles,
    canEditStyles: false,
    hideNumbering,
  });
}

describe('customstyle state helpers', () => {
  it('checks whether a previous level exists in a supplied style list', () => {
    const styles = [{ styleName: 'Level2', styles: { styleLevel: 2 } }];
    expect(isPreviousLevelExists(2, styles)).toBeTruthy();
    expect(isPreviousLevelExists(1, styles)).toBeFalsy();
  });

  it('treats previous level zero as valid', () => {
    expect(isPreviousLevelExists(0, [])).toBeTruthy();
  });

  it('uses synchronized render state for stateless rendering fallbacks', () => {
    primeStyles([{ styleName: 'MyStyle', styles: { strong: true } }]);
    expect(getCustomStyleByName('MyStyle').styles).toEqual({ strong: true });
  });

  it('looks up styles case-insensitively from explicit sources', () => {
    const styles = [{ styleName: 'MyStyle', styles: { strong: true } }];
    expect(getCustomStyleByName('myStyle', styles).styleName).toBe('MyStyle');
    expect(isCustomStyleExists('MYSTYLE', styles)).toBe(true);
  });

  it('does not fallback unknown style names to Normal defaults', () => {
    primeStyles([
      {
        styleName: 'Normal',
        styles: { paragraphSpacingAfter: '3' },
      },
    ]);

    const style = getCustomStyleByName('CellHeading');
    expect(style.styleName).toBe('CellHeading');
    expect(style.styles).toEqual({});
  });

  it('returns the default style for reserved default names', () => {
    primeStyles([]);
    expect(getCustomStyleByName('None').styleName).toBe('None');
  });

  it('normalizes invalid entries out of configured style lists', () => {
    expect(
      normalizeCustomStyles([
        { styleName: 'Valid' },
        { styleName: '' },
        undefined as unknown as Style,
      ])
    ).toEqual([{ styleName: 'Valid' }]);
  });

  it('upserts styles without mutating the input list', () => {
    const original = [
      { styleName: 'Normal', styles: { strong: false } },
    ];
    const next = upsertCustomStyle(original, {
      styleName: 'Normal',
      styles: { strong: true },
    });

    expect(original[0].styles).toEqual({ strong: false });
    expect(next[0].styles).toEqual({ strong: true });
  });

  it('supports the addStyleToList compatibility helper with explicit sources', () => {
    const next = addStyleToList(
      { styleName: 'New', styles: { em: true } },
      [{ styleName: 'Existing' }]
    );
    expect(next.map((style) => style.styleName)).toEqual(['Existing', 'New']);
  });

  it('removes styles by case-insensitive name', () => {
    expect(
      removeCustomStyleFromList(
        [{ styleName: 'One' }, { styleName: 'Two' }],
        'one'
      )
    ).toEqual([{ styleName: 'Two' }]);
  });

  it('renames styles by case-insensitive name', () => {
    expect(
      renameCustomStyleInList([{ styleName: 'One' }], 'one', 'Renamed')
    ).toEqual([{ styleName: 'Renamed' }]);
  });

  it('maps paragraph margin properties in getCustomStyle', () => {
    const test = getCustomStyle({
      marginTop: '0pt',
      marginBottom: '0pt',
      marginLeft: '1pt',
      marginRight: '2pt',
    }) as {
      marginTop?: string;
      marginBottom?: string;
      marginLeft?: string;
      marginRight?: string;
    };
    expect(test.marginTop).toBe('0pt');
    expect(test.marginBottom).toBe('0pt');
    expect(test.marginLeft).toBe('1pt');
    expect(test.marginRight).toBe('2pt');
  });

  it('invokes cache invalidators when synchronized state changes', () => {
    const fn = vi.fn();
    const unsubscribe = registerStyleCacheInvalidator(fn);
    primeStyles([{ styleName: 'Normal', styles: {} }]);
    expect(fn).toHaveBeenCalled();
    unsubscribe();
  });

  it('invokes invalidateStyleCache directly', () => {
    const fn = vi.fn();
    const unsubscribe = registerStyleCacheInvalidator(fn);
    invalidateStyleCache();
    expect(fn).toHaveBeenCalledTimes(1);
    unsubscribe();
  });
});
