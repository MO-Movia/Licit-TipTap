/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { ChangeCasePlugin } from './changeCasePlugin';

describe('ChangeCasePlugin', () => {
  const plugin = new ChangeCasePlugin();
  it('should be defined', () => {
    expect(plugin).toBeDefined();
  });

  it('should expose a PM plugin', () => {
    expect(plugin.pm).toBeDefined();
  });
});
