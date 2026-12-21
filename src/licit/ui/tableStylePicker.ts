/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import type { Transaction } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';

import { getUiHost } from '../uiHost';
import type { TableStyleMenuEntry, UiHandle } from '../uiHost';
import {
  canEditCustomStyles,
  getCustomStylesFromState,
  getDefaultStyleName,
  isDefaultStyleName,
  getCustomStyleByName,
  getCustomStyle,
} from '../../plugins/custom-styles/customStyle';
import { getDetailsBullet } from '../../plugins/custom-styles/CustomStyleNodeSpec';
import type { HTMLStyles, Style } from '../../plugins/custom-styles/StyleRuntime';
import { DEFAULT_STYLE } from '../../plugins/custom-styles/Constants';
import {
  applyTableStyle,
  TABLE_STYLE_NAME_ATTRIBUTE,
} from '../extensions/tableEx/tableStyle';

type OpenTableStylePickerOptions = {
  anchor: HTMLElement;
  getTablePos: () => number | null;
  onClose?: () => void;
  onSelect?: () => void;
  view: EditorView;
};

function normalizeTableStyles(styles: Style[]): Style[] {
  const availableStyles = (styles || []).filter((style) => style?.styleName);
  const normalStyle = availableStyles.find((style) =>
    isDefaultStyleName(style.styleName)
  );
  const otherStyles = availableStyles.filter(
    (style) => !isDefaultStyleName(style.styleName)
  );

  return [normalStyle || DEFAULT_STYLE, ...otherStyles];
}

// [FS] IRAD-1394 2021-05-25
// To show Numbering in dropdown menu sample text
function sampleLevel(styles: HTMLStyles): string {
  let level = '';
  if (styles && (styles.hasNumbering || styles.isList)) {
    const levelCount = Number(styles.styleLevel);
    if (!Number.isFinite(levelCount) || levelCount <= 0) {
      return '';
    }
    const buildLevel = (value: string, trailingDot = false): string => {
      const levelStyle = new Array(levelCount).fill(value).join('.');
      return `${styles.prefixValue || ''}${levelStyle}${trailingDot && levelCount === 1 ? '.' : ''}`;
    };
    switch (styles.numberingStyle) {
      case 'decimal':
      case 'decimal-period':
        return buildLevel('1', true);
      case 'decimal-parenthesis':
        return buildLevel('1)');
      case 'decimal-bracket':
        return buildLevel('(1)');
      case 'upper-alpha-period':
        return buildLevel('A', true);
      case 'upper-alpha-parenthesis':
        return buildLevel('A)');
      case 'upper-alpha-bracket':
        return buildLevel('(A)');
      case 'lower-alpha-parenthesis':
        return buildLevel('a)');
      case 'lower-alpha-bracket':
        return buildLevel('(a)');
      default:
        break;
    }
    const sampleCounter =
      styles.numberingStyle === 'lower-alpha'
        ? 'a'
        : styles.numberingStyle === 'lower-roman'
          ? 'i'
          : '1';
    level = new Array(levelCount).fill(sampleCounter).join('.');
    level = `${styles.prefixValue || ''}${level}${levelCount === 1 ? '.' : ''}`;
  }

  if (styles?.hasBullet) {
    level = '';
  }

  return level;
}

/**
 * Builds the host-facing preview entry for one table style — the data the
 * removed DOM picker needed to render each row.
 * @param style - The custom style to describe.
 * @returns The menu entry for the host surface.
 */
function toMenuEntry(
  style: Style,
  state: EditorView['state']
): TableStyleMenuEntry {
  const styles: HTMLStyles = style?.styles;
  const styleProps = getCustomStyleByName(style.styleName, state);
  let previewStyle: Record<string, unknown> | undefined;
  if (styleProps?.styles) {
    previewStyle = getCustomStyle(styleProps.styles);
  }
  const bulletDetails = styles?.bulletLevel
    ? getDetailsBullet(styles.bulletLevel)
    : null;
  return {
    styleName: style.styleName,
    level: sampleLevel(styles),
    boldNumbering: !!styles?.boldNumbering,
    bulletSymbol: styles?.hasBullet ? (bulletDetails?.symbol ?? '') : undefined,
    bulletColor: styles?.hasBullet ? (bulletDetails?.color ?? '') : undefined,
    boldPartial: !!styles?.boldPartial,
    boldSentence: !!styles?.boldSentence,
    previewStyle,
  };
}

/**
 * Opens the host-supplied table-style picker for the table at
 * `getTablePos()`. The style list (with preview metadata) is resolved
 * headlessly; the host renders it and resolves the chosen `styleName`,
 * which is then applied to the table.
 * @param options - Anchor, table lookup, callbacks, and editor view.
 * @returns A handle for closing the surface, or `null` when the request was
 *          not routed to a host (no table / no host UI).
 */
export function openTableStylePicker({
  anchor,
  getTablePos,
  onClose,
  onSelect,
  view,
}: OpenTableStylePickerOptions): UiHandle | null {
  const tablePos = getTablePos();
  const table = tablePos === null ? null : view.state.doc.nodeAt(tablePos);
  if (table?.type.spec.tableRole !== 'table') {
    return null;
  }

  const ui = getUiHost(view.state);
  if (!ui?.promptTableStyle) {
    return null;
  }

  let closed = false;
  const handle: UiHandle = {
    close: () => {
      closed = true;
    },
  };

  const availableStyles = normalizeTableStyles(
    getCustomStylesFromState(view.state)
  );
  void ui
    .promptTableStyle({
      anchor,
      styles: availableStyles.map((style) => toMenuEntry(style, view.state)),
      selectedStyleName:
        table.attrs[TABLE_STYLE_NAME_ATTRIBUTE] || getDefaultStyleName(),
      canEditStyle: canEditCustomStyles(view.state),
    })
    .then((selected) => {
      onClose?.();
      if (typeof selected !== 'string' || closed) {
        return;
      }
      const currentTablePos = getTablePos();
      const currentTable =
        currentTablePos === null
          ? null
          : view.state.doc.nodeAt(currentTablePos);
      if (currentTable?.type.spec.tableRole !== 'table') {
        return;
      }
      view.dispatch(
        applyTableStyle(
          view.state,
          view.state.tr,
          currentTablePos,
          selected
        ) as Transaction
      );
      onSelect?.();
    })
    .catch((err: unknown) => {
      console.warn(err);
      onClose?.();
    });

  return handle;
}
