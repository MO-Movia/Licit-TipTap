/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { expect, vi } from 'vitest';
import { mockModule } from './src/test-utils/mockModule';

// Expose the vi.mock factory wrapper as a global: hoisted mock factories
// execute while the test file's imports are still resolving, so they
// cannot rely on imported bindings.
(globalThis as Record<string, unknown>).mockModule = mockModule;

// needed to mock this due to execute during loading
document.execCommand = document.execCommand || (() => false);

// Node >= 22.4 exposes stub `localStorage`/`sessionStorage` globals that are
// `undefined` unless Node is started with `--localstorage-file`. Because those
// keys already exist on `globalThis`, Vitest's `populateGlobal` (see
// `getWindowKeys`) skips copying jsdom's Storage objects, leaving
// `localStorage`/`sessionStorage` undefined in tests. Replace the stubs
// with an in-memory Storage polyfill when they are missing.
const createMemoryStorage = (): Storage => {
  const data = new Map<string, string>();
  return {
    get length(): number {
      return data.size;
    },
    clear(): void {
      data.clear();
    },
    getItem(key: string): string | null {
      const k = String(key);
      return data.has(k) ? (data.get(k) as string) : null;
    },
    key(index: number): string | null {
      const keys = Array.from(data.keys());
      return index >= 0 && index < keys.length ? keys[index] : null;
    },
    removeItem(key: string): void {
      data.delete(String(key));
    },
    setItem(key: string, value: string): void {
      data.set(String(key), String(value));
    },
  };
};

if (
  typeof globalThis.localStorage !== 'object' ||
  globalThis.localStorage === null
) {
  Object.defineProperty(globalThis, 'localStorage', {
    value: createMemoryStorage(),
    writable: true,
    configurable: true,
  });
}
if (
  typeof globalThis.sessionStorage !== 'object' ||
  globalThis.sessionStorage === null
) {
  Object.defineProperty(globalThis, 'sessionStorage', {
    value: createMemoryStorage(),
    writable: true,
    configurable: true,
  });
}

// Under Vitest's jsdom environment `globalThis.window` is the Node global
// with jsdom's properties grafted on — it is NOT a real jsdom `Window`
// instance. Tests do `new MouseEvent('click', {view: window})`, which
// jsdom's WebIDL layer rejects ("member view is not of type Window").
// Patch the UIEvent-family constructors to swap a non-Window `view` for a
// genuine jsdom Window borrowed from a scratch iframe.
const getRealWindow = (): Window | null => {
  const iframe = document.createElement('iframe');
  document.body.appendChild(iframe);
  const win = iframe.contentWindow;
  iframe.remove();
  return win;
};

let cachedRealWindow: Window | null | undefined;
const realWindow = (): Window | null => {
  if (cachedRealWindow === undefined) {
    cachedRealWindow = getRealWindow();
  }
  return cachedRealWindow;
};

const patchEventConstructor = (name: string): void => {
  const Original = (globalThis as Record<string, unknown>)[name];
  if (typeof Original !== 'function') {
    return;
  }
  const WindowCtor = (globalThis as Record<string, unknown>).Window;
  const Patched = function (
    this: unknown,
    type: string,
    init?: Record<string, unknown>
  ): unknown {
    if (init && init.view !== undefined && init.view !== null) {
      const isRealWindow =
        typeof WindowCtor === 'function' &&
        init.view instanceof (WindowCtor as new () => object);
      if (!isRealWindow) {
        init = { ...init, view: realWindow() };
      }
    }
    return Reflect.construct(Original as new (...args: unknown[]) => object, [
      type,
      init,
    ]);
  };
  Patched.prototype = (Original as { prototype: object }).prototype;
  Object.defineProperty(globalThis, name, {
    value: Patched,
    writable: true,
    configurable: true,
  });
};

[
  'UIEvent',
  'MouseEvent',
  'PointerEvent',
  'WheelEvent',
  'KeyboardEvent',
  'FocusEvent',
  'TouchEvent',
  'CompositionEvent',
  'InputEvent',
].forEach(patchEventConstructor);

// Tests pass a non-constructor to expect.any() (e.g.
// `expect.any(new Transform(...))`). Vitest's Any matcher formats
// `Any<name>` via
// Function.prototype.toString.call(sample) and crashes when the sample is an
// instance rather than a function — and Vitest serializes expected args even
// for assertions that would otherwise pass. Guard `fnNameFor` so a
// non-function sample reports its constructor name instead of throwing.
const anyMatcherProto = Object.getPrototypeOf(
  expect.any(function sampleCtor() {})
) as { fnNameFor?: (func: unknown) => string };
const originalFnNameFor = anyMatcherProto.fnNameFor;
if (originalFnNameFor) {
  anyMatcherProto.fnNameFor = function (this: unknown, func: unknown): string {
    if (typeof func !== 'function') {
      const ctor = (func as { constructor?: { name?: string } } | null)
        ?.constructor;
      return ctor?.name ?? String(func);
    }
    return originalFnNameFor.call(this, func);
  };
}

// jsdom does not expose structuredClone (added in jsdom 20 / Node 17+).
// Production code uses it for deep-cloning plain JSON document content,
// so a JSON round-trip is a faithful polyfill for the test environment.
if (typeof globalThis.structuredClone !== 'function') {
  globalThis.structuredClone = (value: unknown) =>
    JSON.parse(JSON.stringify(value));
}

// jsdom does not expose the CSS interface; the import pipeline's inline-style
// handling calls CSS.supports() to validate color values.
globalThis.CSS = {
  supports: () => true,
} as unknown as typeof CSS;
