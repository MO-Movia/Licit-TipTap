/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { DOMOutputSpec, Schema } from '@tiptap/pm/model';
import CodeMark from './codeMarkSpec';
import { MARK_CODE } from '../../commands/MarkNames';

describe('CodeMark', () => {
  describe('parseHTML', () => {
    it('should define correct parseHTML rule', () => {
      expect(CodeMark.config.parseHTML?.call(CodeMark.config)).toEqual([
        { tag: 'code' },
      ]);
    });
  });

  describe('renderHTML', () => {
    it('should return the correct DOMOutputSpec when given a Mark', () => {
      const schema = new Schema({
        nodes: { doc: { content: 'text*' }, text: {} },
        marks: {
          code: { parseDOM: [{ tag: 'code' }], toDOM: () => ['code', 0] },
        },
      });

      const mark = schema.marks.code.create();

      const result: DOMOutputSpec = CodeMark.config.renderHTML?.call(
        CodeMark.config,
        {
          mark,
          HTMLAttributes: {},
        }
      ) as DOMOutputSpec;

      expect(result).toEqual(['code', 0]);
    });
  });

  describe('extension config', () => {
    it('is registered under the code mark name', () => {
      expect(CodeMark.name).toBe(MARK_CODE);
      expect(typeof CodeMark.config.parseHTML).toBe('function');
      expect(typeof CodeMark.config.renderHTML).toBe('function');
    });
  });
});
