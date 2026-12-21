/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import cx from 'classnames';
import { initMaterialIconsFonts } from '../../../utils/utils/canUseCSSFont';
import { el } from '../../../commands/ui/dom';

const VALID_CHARS = /[a-z_]{1,100000000}/;
const cached: Record<string, HTMLElement> = {};

queueMicrotask(initMaterialIconsFonts);

function superscriptIcon(): HTMLElement {
  return el(
    'span',
    { class: 'superscript-wrap' },
    el('span', { class: 'superscript-base' }, 'x'),
    el('span', { class: 'superscript-top' }, 'y')
  );
}

function subscriptIcon(): HTMLElement {
  return el(
    'span',
    { class: 'subscript-wrap' },
    el('span', { class: 'subscript-base' }, 'x'),
    el('span', { class: 'subscript-bottom' }, 'y')
  );
}

export type IconProps = {
  type: string;
  title?: string;
};

/**
 * Plain-DOM icon element. `Icon.get()` returns a cached-template clone so a
 * single logical icon can be rendered in many places at once.
 */
export class Icon {
  readonly el: HTMLElement;

  /**
   * Get the static Icon.
   * @param type - Icon ligature name (e.g. `'error'`) or a pseudo-type such as
   *   `'superscript'`/`'subscript'`.
   * @param title - Fallback text used when `type` is unknown.
   * @returns A freshly cloned icon element.
   */
  static get(type: string, title?: string): HTMLElement {
    const key = `${type || ''}-${title || ''}`;
    let icon = cached[key];
    if (!icon) {
      icon = new Icon({ title, type }).el;
      cached[key] = icon;
    }
    return icon.cloneNode(true) as HTMLElement;
  }

  constructor(props: IconProps) {
    const { type, title } = props;
    let className = '';
    let children: Node | string;
    if (type == 'superscript') {
      className = cx('molm-ltt-icon', { [type]: true });
      children = superscriptIcon();
    } else if (type == 'subscript') {
      className = cx('molm-ltt-icon', { [type]: true });
      children = subscriptIcon();
    } else if (!type || !VALID_CHARS.test(type)) {
      className = cx('ltt-icon-unknown');
      children = title || type;
    } else {
      className = cx('molm-ltt-icon', { [type]: true });
      children = type;
    }
    this.el = el('span', { class: className }, children);
  }
}
