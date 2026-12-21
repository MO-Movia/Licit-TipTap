/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { Node as TiptapNode, getSchema } from '@tiptap/core';
import {
  MARK_LINK,
  MARK_NO_BREAK,
  MARK_CODE,
  MARK_COMBINED_STYLE,
  MARK_FONT_SIZE,
  MARK_FONT_TYPE,
  MARK_SUPER,
  MARK_SUB,
  MARK_TEXT_COLOR,
  MARK_TEXT_HIGHLIGHT,
  MARK_TEXT_SELECTION,
} from '../commands';
import { LICIT_MARK_EXTENSIONS } from './editorMarks';
import { MARK_LETTER_SPACING } from './specs/LetterSpacingMarkSpec';
import { createCombinedStyleSpec } from '../plugins/combined-style';

const DocStub = TiptapNode.create({
  name: 'doc',
  topNode: true,
  content: 'block+',
});
const TextStub = TiptapNode.create({ name: 'text', group: 'inline' });
const ParagraphStub = TiptapNode.create({
  name: 'paragraph',
  group: 'block',
  content: 'inline*',
});

describe('LICIT_MARK_EXTENSIONS', () => {
  it('contains the licit mark extensions in legacy addToEnd order', () => {
    expect(LICIT_MARK_EXTENSIONS.map((ext) => ext.name)).toEqual([
      MARK_LINK,
      MARK_NO_BREAK,
      MARK_CODE,
      MARK_COMBINED_STYLE,
      MARK_FONT_SIZE,
      MARK_FONT_TYPE,
      MARK_SUPER,
      MARK_SUB,
      MARK_TEXT_COLOR,
      MARK_TEXT_HIGHLIGHT,
      MARK_TEXT_SELECTION,
      MARK_LETTER_SPACING,
    ]);
  });

  it('produces schema mark specs for every licit mark', () => {
    const schema = getSchema([
      DocStub,
      TextStub,
      ParagraphStub,
      ...LICIT_MARK_EXTENSIONS,
    ]);

    for (const ext of LICIT_MARK_EXTENSIONS) {
      expect(schema.marks[ext.name]).toBeDefined();
    }

    expect(schema.marks[MARK_LINK].spec.inclusive).toBe(false);
    expect(schema.marks[MARK_COMBINED_STYLE].spec.excludes).toBe('');
    expect(schema.marks[MARK_TEXT_SELECTION].spec.group).toBe('inline');
  });

  it('should not register the removed legacy mark specs', () => {
    const registeredNames = LICIT_MARK_EXTENSIONS.map((ext) => ext.name);
    for (const legacy of [
      'strong',
      'em',
      'underline',
      'strike',
      'override',
      'spacer',
      'mark-hanging-indent',
    ]) {
      expect(registeredNames).not.toContain(legacy);
    }
  });

  it('registers a combinedStyle mark extension equivalent to createCombinedStyleSpec', () => {
    const ext = LICIT_MARK_EXTENSIONS.find(
      (e) => e.name === MARK_COMBINED_STYLE
    );
    expect(ext).toBeDefined();
    const spec = createCombinedStyleSpec(MARK_COMBINED_STYLE);
    const attrs = ext?.config.addAttributes?.call(ext.config) ?? {};
    for (const key of ['bold', 'italic', 'underline', 'strike']) {
      expect(attrs[key]?.default).toEqual(spec.attrs?.[key].default);
    }
    expect(ext?.config.excludes).toBe(spec.excludes);
    expect(ext?.config.inclusive).toBe(spec.inclusive);
  });
});
