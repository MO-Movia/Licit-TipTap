/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

/**
 * ID generator function — produces a unique string ID for object
 * identity. The default implementation uses `crypto.randomUUID()`.
 */
export type IdGenerator = () => string;

/**
 * Default ID generator using the Web Crypto API (available in browsers
 * and Node 19+).
 *
 * @returns A UUID string.
 */
export function defaultIdGenerator(): string {
  return crypto.randomUUID();
}
