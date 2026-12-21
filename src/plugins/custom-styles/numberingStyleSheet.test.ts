/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {
  buildNumberingStyleSheet,
  ensureNumberingStyleSheet,
  NUMBERING_STYLESHEET_ID,
} from './numberingStyleSheet';

describe('buildNumberingStyleSheet - counter reset rule', () => {
  const css = buildNumberingStyleSheet();

  it('declares all counters in a single counter-reset declaration', () => {
    const htmlRule = css.match(/html \{[^}]*\}/)?.[0] ?? '';
    // Multiple `counter-reset` declarations in one rule are not additive —
    // only the last wins — so the rule must hold exactly one declaration
    // covering every counter.
    expect(htmlRule.match(/counter-reset:/g)?.length).toBe(1);
    expect(htmlRule).toContain('C1');
    expect(htmlRule).toContain('C10');
    expect(htmlRule).toContain('L1');
    expect(htmlRule).toContain('L10');
    expect(htmlRule).toContain('D1');
    expect(htmlRule).toContain('F1');
  });
});

describe('buildNumberingStyleSheet - reset rules', () => {
  const css = buildNumberingStyleSheet();

  it('emits counter-set rules for the list (L) family', () => {
    expect(css).toContain(
      ".ProseMirror p[list-style-level='1'][reset='true'] {\n  counter-set: L1 1;"
    );
    expect(css).toContain(
      ".ProseMirror p[list-style-level='3'][reset='true'] {\n  counter-set: L1 1 L2 1 L3 1;\n  counter-reset: L4 L5 L6 L7 L8 L9 L10;"
    );
  });

  it('emits counter-set rules for the custom-style (C) family', () => {
    expect(css).toContain(
      ".ProseMirror p[data-style-level='1'][reset='true'] {\n  counter-set: C1 1;\n  counter-reset: C2 C3 C4 C5 C6 C7 C8 C9 C10;"
    );
    expect(css).toContain(
      ".ProseMirror p[data-style-level='5'][reset='true'] {\n  counter-set: C1 1 C2 1 C3 1 C4 1 C5 1;\n  counter-reset: C6 C7 C8 C9 C10;"
    );
  });

  it('omits counter-reset for the deepest level', () => {
    expect(css).toContain(
      ".ProseMirror p[list-style-level='10'][reset='true'] {\n  counter-set: L1 1 L2 1 L3 1 L4 1 L5 1 L6 1 L7 1 L8 1 L9 1 L10 1;\n}"
    );
    expect(css).toContain(
      ".ProseMirror p[data-style-level='10'][reset='true'] {\n  counter-set: C1 1 C2 1 C3 1 C4 1 C5 1 C6 1 C7 1 C8 1 C9 1 C10 1;\n}"
    );
  });

  it('does not emit reset rules for non-reset paragraphs', () => {
    expect(css).not.toContain("p[data-style-level='1'][reset='false']");
    expect(css).not.toContain("p[list-style-level='1'][reset='false']");
  });
});

describe('ensureNumberingStyleSheet', () => {
  it('injects a single style element with the generated rules', () => {
    const el = ensureNumberingStyleSheet(document);
    expect(el).not.toBeNull();
    expect(el.id).toBe(NUMBERING_STYLESHEET_ID);
    expect(el.textContent).toContain("[reset='true']");
    // Idempotent: a second call reuses the element.
    expect(ensureNumberingStyleSheet(document)).toBe(el);
    expect(
      document.head.querySelectorAll(`#${NUMBERING_STYLESHEET_ID}`).length
    ).toBe(1);
  });
});
