/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

/**
 * Runtime-generated stylesheet for custom-style numbering.
 *
 * Replaces the static counter/`content` rules that used to live in
 * `ltt-cust-style-numbered.css`. Counter bookkeeping itself is emitted
 * inline per paragraph (`counter-increment`/`counter-reset` from
 * CustomStyleNodeSpec); this module only generates the `::before` content
 * rules that compose the visible label, plus the combinedStyle negation
 * rules.
 *
 * Families:
 * - `C` — custom-style numbering (`p[data-style-level='N']`)
 * - `L` — list-style numbering (`p[list-style-level='N']`)
 * - `F1`/`D1` — standalone figure/table counters used by `tof`/`tot`
 *   level-2 paragraphs (labels `C1.F1` / `C1.D1`)
 */

export const NUMBERING_STYLESHEET_ID = 'licit-cust-style-numbering';

const MAX_LEVEL = 10;
const STYLE_FAMILY = 'C';
const LIST_FAMILY = 'L';
const FIGURE_COUNTER = 'F1';
const TABLE_COUNTER = 'D1';
const PM_SCOPE = '.ProseMirror';

/** Content-string pieces that render `counter(Fi, <counterStyle>)` segments. */
type LabelPattern = 'dot' | 'paren' | 'bracket';

type NumberingVariant = {
  /** value of the `numbering-style` attribute; `''` = default (decimal/dot) */
  style: string;
  counterStyle: string;
  pattern: LabelPattern;
};

const NUMBERING_VARIANTS: NumberingVariant[] = [
  { style: 'lower-alpha', counterStyle: 'lower-alpha', pattern: 'dot' },
  { style: 'lower-roman', counterStyle: 'lower-roman', pattern: 'dot' },
  { style: 'decimal-period', counterStyle: 'decimal', pattern: 'dot' },
  { style: 'decimal', counterStyle: 'decimal', pattern: 'dot' },
  {
    style: 'decimal-parenthesis',
    counterStyle: 'decimal',
    pattern: 'paren',
  },
  { style: 'decimal-bracket', counterStyle: 'decimal', pattern: 'bracket' },
  {
    style: 'upper-alpha-period',
    counterStyle: 'upper-alpha',
    pattern: 'dot',
  },
  {
    style: 'upper-alpha-parenthesis',
    counterStyle: 'upper-alpha',
    pattern: 'paren',
  },
  {
    style: 'upper-alpha-bracket',
    counterStyle: 'upper-alpha',
    pattern: 'bracket',
  },
  {
    style: 'lower-alpha-parenthesis',
    counterStyle: 'lower-alpha',
    pattern: 'paren',
  },
  {
    style: 'lower-alpha-bracket',
    counterStyle: 'lower-alpha',
    pattern: 'bracket',
  },
];

/**
 * Build the `content` value for a label of `level` counters.
 * Patterns mirror the old static rules exactly:
 * - dot:     `attr(prefix) counter(C1)'.'counter(C2)'…' '` (level 1 ends `. `)
 * - paren:   `attr(prefix) counter(C1)').'counter(C2)…') '`
 * - bracket: `attr(prefix) '('counter(C1)').('counter(C2)…') '`
 */
function labelContent(
  family: string,
  level: number,
  counterStyle: string,
  pattern: LabelPattern
): string {
  const parts: string[] = ['attr(prefix)'];
  if (pattern === 'bracket') {
    parts.push(`'(' counter(${family}1, ${counterStyle})`);
    for (let i = 2; i <= level; i++) {
      parts.push(`').(' counter(${family}${i}, ${counterStyle})`);
    }
    parts.push(`') '`);
    return parts.join(' ');
  }

  parts.push(`counter(${family}1, ${counterStyle})`);
  const sep = pattern === 'paren' ? `').'` : `'.'`;
  for (let i = 2; i <= level; i++) {
    parts.push(`${sep} counter(${family}${i}, ${counterStyle})`);
  }
  // Level-1 labels carry a trailing separator ('. ' / ') '); deeper levels
  // end with a plain space.
  if (level === 1) {
    parts.push(pattern === 'paren' ? `') '` : `'. '`);
  } else {
    parts.push(pattern === 'paren' ? `') '` : `' '`);
  }
  return parts.join(' ');
}

function counterFontDeclarations(extra?: string): string {
  return [
    'font-weight: var(--ltt-counter-bold);',
    'font-size: var(--ltt-content-font-size);',
    extra ?? '',
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * Negation rules: when a paragraph's resolved style applies a decoration,
 * a `combinedStyle` span that explicitly sets the same flag (or clears it)
 * must not double-apply the style's decoration. The span's own inline
 * declarations still win for the explicit-on case; these rules keep the
 * behavior equivalent to rx-licit's STYLES_CSS_NEGATION_RULES for spans
 * that do not carry inline styles, and `sup`/`sub` mark equivalents.
 */
export const STYLE_NEGATION_RULES = `
${PM_SCOPE} p[data-style-bold="true"] span[data-combinedStyle][data-bold="true"] { font-weight: normal; }
${PM_SCOPE} p[data-style-bold="true"] span[data-combinedStyle][data-bold="false"] { font-weight: normal; }
${PM_SCOPE} p[data-style-italic="true"] span[data-combinedStyle][data-italic="true"] { font-style: normal; }
${PM_SCOPE} p[data-style-italic="true"] span[data-combinedStyle][data-italic="false"] { font-style: normal; }
${PM_SCOPE} p[data-style-underline="true"] span[data-combinedStyle][data-underline="true"] { text-decoration: none; }
${PM_SCOPE} p[data-style-underline="true"] span[data-combinedStyle][data-underline="false"] { text-decoration: none; }
${PM_SCOPE} p[data-style-strike="true"] span[data-combinedStyle][data-strike="true"] { text-decoration: none; }
${PM_SCOPE} p[data-style-strike="true"] span[data-combinedStyle][data-strike="false"] { text-decoration: none; }
${PM_SCOPE} p[data-style-super="true"] sup { vertical-align: initial; }
${PM_SCOPE} p[data-style-super="true"] sub { vertical-align: sub; }
${PM_SCOPE} p[data-style-sub="true"] sub { vertical-align: initial; }
${PM_SCOPE} p[data-style-sub="true"] sup { vertical-align: super; }
`;

function buildCounterResetRule(): string {
  const cCounters: string[] = [];
  const lCounters: string[] = [];
  for (let i = 1; i <= MAX_LEVEL; i++) {
    cCounters.push(`${STYLE_FAMILY}${i}`);
    lCounters.push(`${LIST_FAMILY}${i}`);
  }
  // All counters must live in a SINGLE `counter-reset` declaration —
  // repeated declarations in the same rule are not additive; only the
  // last one wins, so the old four-declaration form silently dropped
  // every counter but the figure counter.
  return `html {
  counter-reset: ${[...cCounters, ...lCounters, TABLE_COUNTER, FIGURE_COUNTER].join(' ')};
  --ltt-counter-bold: 100;
}`;
}

function buildListFamilyRules(): string[] {
  const rules: string[] = [];
  for (let level = 1; level <= MAX_LEVEL; level++) {
    rules.push(
      `${PM_SCOPE} p[list-style-level='${level}']::before {
  content: ${labelContent(LIST_FAMILY, level, 'decimal', 'dot')};
  ${counterFontDeclarations()}
}`
    );
  }
  return rules;
}

function buildStyleFamilyRules(): string[] {
  const rules: string[] = [];
  for (let level = 1; level <= MAX_LEVEL; level++) {
    // Base rule (paragraphs without an explicit hide-style-level flag).
    rules.push(
      `${PM_SCOPE} p[data-style-level='${level}']::before {
  content: ${labelContent(STYLE_FAMILY, level, 'decimal', 'dot')};
  ${counterFontDeclarations()}
}`
    );
    // Hidden-level variant: label still composes but stays display:none.
    rules.push(
      `${PM_SCOPE} p[data-style-level='${level}'][hide-style-level='true']::before {
  content: ${labelContent(STYLE_FAMILY, level, 'decimal', 'dot')};
  font-weight: var(--ltt-counter-bold);
  display: none;
}`
    );
    // Visible-level default variant.
    rules.push(
      `${PM_SCOPE} p[data-style-level='${level}'][hide-style-level='false']::before {
  content: ${labelContent(STYLE_FAMILY, level, 'decimal', 'dot')};
  ${counterFontDeclarations()}
}`
    );
    // Per-format variants.
    for (const variant of NUMBERING_VARIANTS) {
      rules.push(
        `${PM_SCOPE} p[data-style-level='${level}'][hide-style-level='false'][numbering-style='${variant.style}']::before {
  content: ${labelContent(STYLE_FAMILY, level, variant.counterStyle, variant.pattern)};
}`
      );
    }
  }
  return rules;
}

/**
 * Reset rules: a numbered paragraph carrying `reset='true'` (the "Restart
 * Numbering" menu action toggles the paragraph `reset` attr) re-seeds its
 * family's counters — `counter-set: <fam>1 … <fam>N 1` — and resets the
 * deeper levels. This replicates the legacy `[reset='true']` rules from
 * ltt-cust-style-numbered.css; the paragraph's own inline
 * `counter-increment`/`counter-reset` declarations still apply on top,
 * exactly as the base rules did under the old static stylesheet.
 */
function buildResetCounterRules(): string[] {
  const rules: string[] = [];
  const families = [
    { attr: 'list-style-level', family: LIST_FAMILY },
    { attr: 'data-style-level', family: STYLE_FAMILY },
  ];
  for (const { attr, family } of families) {
    for (let level = 1; level <= MAX_LEVEL; level++) {
      const sets: string[] = [];
      for (let i = 1; i <= level; i++) {
        sets.push(`${family}${i} 1`);
      }
      const resets: string[] = [];
      for (let i = level + 1; i <= MAX_LEVEL; i++) {
        resets.push(`${family}${i}`);
      }
      const declarations = [`counter-set: ${sets.join(' ')};`];
      if (resets.length > 0) {
        declarations.push(`counter-reset: ${resets.join(' ')};`);
      }
      rules.push(
        `${PM_SCOPE} p[${attr}='${level}'][reset='true'] {
  ${declarations.join('\n  ')}
}`
      );
    }
  }
  return rules;
}

function buildStandaloneCounterRules(): string[] {
  // `tof`/`tot` level-2 paragraphs label themselves `C1.F1` / `C1.D1`.
  return [
    `${PM_SCOPE} p[data-style-level='2'][tof='true']::before,
${PM_SCOPE} p[data-style-level='2'][hide-style-level='false'][tof='true'][numbering-style]::before {
  content: attr(prefix) counter(${STYLE_FAMILY}1, decimal) '.' counter(${FIGURE_COUNTER}, decimal) ' ';
  ${counterFontDeclarations()}
}`,
    `${PM_SCOPE} p[data-style-level='2'][tot='true']::before,
${PM_SCOPE} p[data-style-level='2'][hide-style-level='false'][tot='true'][numbering-style]::before {
  content: attr(prefix) counter(${STYLE_FAMILY}1, decimal) '.' counter(${TABLE_COUNTER}, decimal) ' ';
  ${counterFontDeclarations()}
}`,
    `${PM_SCOPE} p[hideNumbering='true'] {
  margin-left: 0 !important;
}`,
    `${PM_SCOPE} p[hideNumbering='true']::before {
  content: none !important;
}`,
  ];
}

/** Builds the complete runtime stylesheet text (idempotent, static). */
export function buildNumberingStyleSheet(): string {
  return [
    buildCounterResetRule(),
    ...buildListFamilyRules(),
    ...buildStyleFamilyRules(),
    ...buildResetCounterRules(),
    ...buildStandaloneCounterRules(),
    STYLE_NEGATION_RULES,
  ].join('\n\n');
}

/**
 * Injects the generated numbering stylesheet into the document `<head>`
 * exactly once. Safe to call on every editor init.
 * @param doc - the owner document (defaults to global `document`).
 * @returns the injected (or pre-existing) `<style>` element, or `null`
 *   when no DOM is available (e.g. SSR).
 */
export function ensureNumberingStyleSheet(
  doc?: Document
): HTMLStyleElement | null {
  const ownerDocument =
    doc ?? (typeof document !== 'undefined' ? document : undefined);
  if (!ownerDocument) {
    return null;
  }

  const existing = ownerDocument.getElementById(NUMBERING_STYLESHEET_ID);
  if (existing) {
    return existing as HTMLStyleElement;
  }

  const styleEl = ownerDocument.createElement('style');
  styleEl.id = NUMBERING_STYLESHEET_ID;
  styleEl.textContent = buildNumberingStyleSheet();
  ownerDocument.head.appendChild(styleEl);
  return styleEl;
}
