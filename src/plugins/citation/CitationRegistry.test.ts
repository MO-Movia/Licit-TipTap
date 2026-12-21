/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import {
  clearCitationRegistry,
  getRegisteredCitation,
  registerCitation,
  unregisterCitation,
} from './CitationRegistry';
import type { Citation } from './Types';

const citation: Citation = {
  referenceId: 'ref-1',
  author: 'Jerry Rodgers',
};

describe('CitationRegistry', () => {
  afterEach(() => {
    clearCitationRegistry();
  });

  it('should register and resolve a citation by entry id', () => {
    registerCitation('e1', citation);
    expect(getRegisteredCitation('e1')).toBe(citation);
  });

  it('should return undefined for unknown ids', () => {
    expect(getRegisteredCitation('missing')).toBeUndefined();
  });

  it('should unregister a citation', () => {
    registerCitation('e1', citation);
    unregisterCitation('e1');
    expect(getRegisteredCitation('e1')).toBeUndefined();
  });

  it('should ignore empty ids or missing citations', () => {
    registerCitation('', citation);
    registerCitation('e2', undefined);
    expect(getRegisteredCitation('')).toBeUndefined();
    expect(getRegisteredCitation('e2')).toBeUndefined();
  });

  it('should clear the registry', () => {
    registerCitation('e1', citation);
    clearCitationRegistry();
    expect(getRegisteredCitation('e1')).toBeUndefined();
  });
});
