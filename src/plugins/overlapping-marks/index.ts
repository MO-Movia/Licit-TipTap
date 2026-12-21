/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

export {
  createMergeableMark,
  applyMergeableMark,
  removeMergeableMarkEntry,
  updateMergeableMarkEntry,
  findMergeableMarks,
} from './MergeableMark';
export type { MergeableMarkCommands } from './MergeableMark';
export {
  createOverlappingMarkPlugin,
  getOverlappingMarkPluginKey,
} from './OverlappingMarkPlugin';
export type {
  Entry,
  MergeableMarkOptions,
  OverlappingMarkPluginState,
} from './types';
