/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Icon } from './Icon';

describe('Icon', () => {
  it('renders a superscript icon with the composed glyph children', () => {
    const icon = new Icon({ type: 'superscript', title: 'Superscript' }).el;

    expect(icon.className).toContain('molm-ltt-icon');
    expect(icon.className).toContain('superscript');
    expect(icon.querySelector('.superscript-base')?.textContent).toBe('x');
    expect(icon.querySelector('.superscript-top')?.textContent).toBe('y');
  });

  it('renders a subscript icon with the composed glyph children', () => {
    const icon = new Icon({ type: 'subscript', title: 'Subscript' }).el;

    expect(icon.className).toContain('molm-ltt-icon');
    expect(icon.className).toContain('subscript');
    expect(icon.querySelector('.subscript-base')?.textContent).toBe('x');
    expect(icon.querySelector('.subscript-bottom')?.textContent).toBe('y');
  });

  it('uses the title as fallback content for an empty type', () => {
    const icon = new Icon({ type: '', title: 'Fallback label' }).el;

    expect(icon.className).toBe('ltt-icon-unknown');
    expect(icon.textContent).toBe('Fallback label');
  });

  it('uses the type as fallback content when no title is supplied', () => {
    const icon = new Icon({ type: 'INVALID-TYPE' }).el;

    expect(icon.className).toBe('ltt-icon-unknown');
    expect(icon.textContent).toBe('INVALID-TYPE');
  });

  it('renders a valid material icon ligature', () => {
    const icon = new Icon({ type: 'image', title: 'Image' }).el;

    expect(icon.className).toContain('molm-ltt-icon');
    expect(icon.className).toContain('image');
    expect(icon.textContent).toBe('image');
  });

  it('returns independent clones for cached static icons', () => {
    const first = Icon.get('image', 'Image');
    const second = Icon.get('image', 'Image');

    expect(first).not.toBe(second);
    expect(first.outerHTML).toBe(second.outerHTML);
    expect(Icon.get('', 'Unknown').textContent).toBe('Unknown');
    expect(Icon.get('image').textContent).toBe('image');
  });
});
