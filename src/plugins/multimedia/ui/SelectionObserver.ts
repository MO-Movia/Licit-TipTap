/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

type SelectionValue = {
  from: number;
  to: number;
};

type SelectionEntry = {
  target: Element;
  selection: SelectionValue;
};

type Callback = (
  entries: Array<SelectionEntry>,
  observer: SelectionObserver
) => void;

const EMPTY_SELECTION_VALUE = Object.freeze({from: 0, to: 0});

function getSelectionRange(): Range | undefined {
  const selection = getSelection();
  if (!selection) {
    console.warn('selection not found');
    return undefined;
  }

  if (!selection.rangeCount) {
    return undefined;
  }

  return selection.getRangeAt(0);
}

function resolveSelectionValue(el: Element): SelectionValue {
  const range = getSelectionRange();
  if (!range) {
    return EMPTY_SELECTION_VALUE;
  }
  const {startContainer, endContainer, startOffset, endOffset} = range;
  if (
    startContainer === el ||
    endContainer === el ||
    (startContainer && el.contains(startContainer)) ||
    (endContainer && el.contains(endContainer))
  ) {
    return {
      from: startOffset,
      to: endOffset,
    };
  }

  return EMPTY_SELECTION_VALUE;
}

type Observable = {
  target: Element;
  // Element/document the listeners are attached to — may differ from
  // `target` (e.g. `selectionchange` only fires on `document`).
  listenTarget?: EventTarget;
  selection: SelectionValue;
};

export class SelectionObserver {
  _observables: Observable[] = [];
  _callback: Callback;

  constructor(callback: Callback) {
    this._callback = callback;
  }

  disconnect(): void {
    for (const obj of this._observables) {
      const el = obj.listenTarget ?? obj.target;
      el.removeEventListener('click', this._check, false);
      el.removeEventListener('selectionchange', this._check, false);
    };
    this._observables = [];
  }

  /**
   * Starts observing `el` for selection changes.
   * @param el - Element used to resolve the selection value.
   * @param listenTarget - Element/document the DOM listeners are attached
   *   to; defaults to `el`. Pass `el.ownerDocument` so `selectionchange`
   *   (a document-only event) is actually delivered.
   */
  observe(el: Element, listenTarget?: EventTarget): void {
    if (this._observables.some((obs) => obs.target === el)) {
      // Already observed.
      return;
    }

    const listener = listenTarget ?? el;
    const obj = {
      target: el,
      listenTarget: listener,
      selection: resolveSelectionValue(el),
    };

    listener.addEventListener('click', this._check, false);
    listener.addEventListener('selectionchange', this._check, false);
    this._observables.push(obj);
  }

  takeRecords(): Array<SelectionEntry> {
    return this._observables.slice(0);
  }

  _onClick = (): void => {
    const callback = this._callback;
    this._observables = this._observables.map((obj) => {
      const {target, listenTarget} = obj;
      return {
        target,
        listenTarget,
        selection: resolveSelectionValue(target),
      };
    });
    callback?.(this.takeRecords(), this);
  };

  _check = (): void => {
    let changed = false;
    const callback = this._callback;
    this._observables = this._observables.map((obj) => {
      const {target, selection, listenTarget} = obj;
      const $selection = resolveSelectionValue(target);
      if (
        selection.from === $selection.from &&
        selection.to === $selection.to
      ) {
        return obj;
      }
      changed = true;
      return {
        target,
        listenTarget,
        selection: $selection,
      };
    });
    if (changed && callback) {
      callback(this.takeRecords(), this);
    }
  };
}
