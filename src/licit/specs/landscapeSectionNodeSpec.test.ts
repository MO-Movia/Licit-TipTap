/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import type { Node, DOMOutputSpec } from '@tiptap/pm/model';
import LandscapeSectionNode, {
  LandscapeSectionNodeSpec,
} from './landscapeSectionNodeSpec';

const parseRules =
  LandscapeSectionNode.config.parseHTML?.call(LandscapeSectionNode.config) ??
  [];
const renderHTML = (node: Node): DOMOutputSpec =>
  LandscapeSectionNode.config.renderHTML?.call(LandscapeSectionNode.config, {
    node,
    HTMLAttributes: {},
  }) as DOMOutputSpec;

describe('LandscapeSectionNode', () => {
  it('is a defining, isolating block node named landscape_section', () => {
    expect(LandscapeSectionNode.name).toBe('landscape_section');
    expect(LandscapeSectionNode.config.group).toBe('block');
    expect(LandscapeSectionNode.config.content).toBe('block+');
    expect(LandscapeSectionNode.config.defining).toBe(true);
    expect(LandscapeSectionNode.config.isolating).toBe(true);
  });

  it('parses section.section-landscape elements', () => {
    const rule = parseRules[0];
    expect(rule?.tag).toBe('section.section-landscape');
    const el = document.createElement('section');
    el.setAttribute('class', 'section-landscape');
    expect(rule?.getAttrs?.(el)).toEqual({ class: 'section-landscape' });
  });

  it('serializes to a <section> with node attrs', () => {
    const node = {
      attrs: { class: 'section-landscape' },
    } as unknown as Node;
    expect(renderHTML(node)).toEqual([
      'section',
      { class: 'section-landscape' },
      0,
    ]);
  });

  it('declares the legacy class attribute default', () => {
    const attrs = LandscapeSectionNode.config.addAttributes?.call(
      LandscapeSectionNode.config
    );
    expect(attrs?.class?.default).toBe('section-landscape');
  });
});

describe('LandscapeSectionNodeSpec (raw ProseMirror spec)', () => {
  it('keeps the OrderedMap-compatible spec for legacy consumers', () => {
    expect(LandscapeSectionNodeSpec.group).toBe('block');
    expect(LandscapeSectionNodeSpec.content).toBe('block+');
    expect(LandscapeSectionNodeSpec.defining).toBe(true);
    expect(LandscapeSectionNodeSpec.isolating).toBe(true);
    expect(LandscapeSectionNodeSpec.parseDOM?.[0].tag).toBe(
      'section.section-landscape'
    );
    const node = {
      attrs: { class: 'section-landscape' },
    } as unknown as Node;
    expect(LandscapeSectionNodeSpec.toDOM?.(node)).toEqual(renderHTML(node));
  });
});
